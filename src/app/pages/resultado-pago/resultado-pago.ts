import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, forkJoin, map, of } from 'rxjs';

import type { PagoDetalleDTO } from '../../models/pago';
import { authService } from '../../services/auth-service';
import { pagoService } from '../../services/pago-service';
import { turnoService } from '../../services/turno-service';
import { TurnoClienteDetalleDTO } from '../../models/turno';
import {
  dineroLiquidado,
  etiquetaEstadoLiquidacion,
  etiquetaEstadoPago,
  varianteEstadoLiquidacion,
  varianteEstadoPago,
} from '../../shared/estados-financieros';
import { DsBadgeComponent } from '../../shared/ui/misc/misc.component';
import { DsButtonComponent } from '../../shared/ui/button/button.component';

type EstadoResultado = 'loading' | 'approved' | 'rejected' | 'pending' | 'error';

@Component({
  selector: 'app-resultado-pago',
  imports: [RouterLink, DsButtonComponent, DsBadgeComponent],
  templateUrl: './resultado-pago.html',
  styleUrl: './resultado-pago.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultadoPago {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(authService);
  private readonly turnosApi = inject(turnoService);
  private readonly pagosApi = inject(pagoService);

  protected readonly turnoId = signal<number | null>(null);
  protected readonly detalle = signal<TurnoClienteDetalleDTO | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reintento = signal(0);

  protected readonly sucursalId = signal<number | null>(null);

  /** Estados financieros del pago, nunca derivados de `estadoTurno`. */
  protected readonly pago = signal<PagoDetalleDTO | null>(null);
  protected readonly cargandoFinanciero = signal(false);
  protected readonly errorFinanciero = signal<string | null>(null);
  protected readonly anuncioFinanciero = signal('');

  protected readonly etiquetaCobro = computed(() => etiquetaEstadoPago(this.pago()?.paymentState));
  protected readonly etiquetaLiquidacion = computed(() =>
    etiquetaEstadoLiquidacion(this.pago()?.settlementState),
  );
  protected readonly varianteCobro = computed(() => varianteEstadoPago(this.pago()?.paymentState));
  protected readonly varianteLiquidacion = computed(() =>
    varianteEstadoLiquidacion(this.pago()?.settlementState),
  );

  /** Un cobro aprobado no autoriza a decir que el dinero ya fue liquidado. */
  protected readonly avisoLiquidacion = computed(() => {
    const pago = this.pago();
    if (!pago) {
      return 'El cobro aprobado no significa que el dinero esté liquidado. Consultá ambos estados por separado.';
    }
    if (dineroLiquidado(pago.settlementState)) {
      return 'Según el backend, el dinero fue transferido a la sucursal. El cobro y la liquidación se consultan por separado.';
    }
    return `El cobro está ${this.etiquetaCobro().toLowerCase()}, pero la liquidación está ${this.etiquetaLiquidacion().toLowerCase()}: el dinero todavía no fue transferido a la sucursal.`;
  });

  protected readonly estado = computed<EstadoResultado>(() => {
    if (this.cargando()) {
      return 'loading';
    }
    if (this.error()) {
      return 'error';
    }
    const detalle = this.detalle();
    if (!detalle) {
      return 'error';
    }
    switch (detalle.estadoTurno) {
      case 'CONFIRMADO':
      case 'REALIZADO':
        return 'approved';
      case 'PAGO_RECHAZADO':
        return 'rejected';
      case 'PENDIENTE':
        return 'pending';
      default:
        return 'pending';
    }
  });

  protected readonly titulo = computed(() => {
    switch (this.estado()) {
      case 'approved':
        return 'Reserva confirmada';
      case 'rejected':
        return 'No se pudo completar la reserva';
      case 'pending':
        return 'Pago pendiente de confirmación';
      case 'error':
        return 'Ocurrió un problema';
      default:
        return 'Procesando resultado';
    }
  });

  protected readonly descripcion = computed(() => {
    switch (this.estado()) {
      case 'approved':
        return 'Tu turno fue reservado correctamente. Ya podés consultarlo en Mis turnos.';
      case 'rejected':
        return 'El pago fue rechazado y la reserva no se confirmó. Podés intentar nuevamente.';
      case 'pending':
        return 'El pago todavía está pendiente de confirmación. Consultá el estado nuevamente en unos minutos.';
      case 'error':
        return (
          this.error() ??
          'Ocurrió un problema al consultar el resultado del pago. Intentá nuevamente.'
        );
      default:
        return 'Estamos verificando el estado real de tu operación.';
    }
  });

  /** Estado del turno, mostrado por separado del estado financiero. */
  protected readonly estadoTurnoTexto = computed(() => {
    const detalle = this.detalle();
    if (!detalle) {
      return 'Sin información';
    }
    switch (detalle.estadoTurno) {
      case 'CONFIRMADO':
        return 'Confirmado';
      case 'REALIZADO':
        return 'Realizado';
      case 'PAGO_RECHAZADO':
        return 'Rechazado';
      case 'PENDIENTE':
        return 'Pendiente';
      case 'CANCELADO':
        return 'Cancelado';
      default:
        return detalle.estadoTurno;
    }
  });

  /** El plazo lo define el backend; el frontend sólo lo muestra. */
  protected readonly avisoVencimiento = computed(() => {
    const minutos = this.detalle()?.minutosVencimientoPago;
    if (typeof minutos !== 'number' || !Number.isFinite(minutos) || minutos <= 0) {
      return null;
    }
    return `¡AVISO! Tenés ${minutos} minutos para acreditar el pago de tu reserva antes de que se rechace.`;
  });

  constructor() {
    this.leerContexto();
    void this.consultarEstado();
  }

  protected async consultarEstado(): Promise<void> {
    const turnoId = this.turnoId();
    if (turnoId === null) {
      this.cargando.set(false);
      this.error.set('No se pudo identificar el turno para consultar el resultado.');
      return;
    }

    if (!this.auth.autenticado()) {
      this.cargando.set(false);
      this.error.set('Necesitás iniciar sesión para consultar el resultado.');
      return;
    }

    this.cargando.set(true);
    this.error.set(null);
    this.cargandoFinanciero.set(true);
    this.errorFinanciero.set(null);
    this.anuncioFinanciero.set('Consultando el estado financiero del pago…');

    try {
      // El estado del turno y el financiero se consultan en paralelo: son fuentes
      // distintas y un fallo en una no debe ocultar la otra.
      const resultado = await firstValueFrom(
        forkJoin({
          detalle: this.turnosApi.detallePropio(turnoId),
          financiero: this.pagosApi.estadoPorTurno(turnoId).pipe(
            map((pago) => ({ pago, error: null as string | null })),
            catchError((error: unknown) =>
              of({ pago: null as PagoDetalleDTO | null, error: this.mensajeErrorFinanciero(error) }),
            ),
          ),
        }),
      );

      this.detalle.set(resultado.detalle);
      if (resultado.financiero.error) {
        this.errorFinanciero.set(resultado.financiero.error);
        this.anuncioFinanciero.set(resultado.financiero.error);
      } else {
        this.aplicarFinanciero(resultado.financiero.pago);
      }
    } catch (error) {
      this.detalle.set(null);
      this.error.set(this.mensajeError(error));
    } finally {
      this.cargando.set(false);
      this.cargandoFinanciero.set(false);
    }
  }

  private aplicarFinanciero(pago: PagoDetalleDTO | null): void {
    this.pago.set(pago);
    if (pago) {
      this.anuncioFinanciero.set(
        `Estado financiero actualizado: cobro ${this.etiquetaCobro()}, liquidación ${this.etiquetaLiquidacion()}.`,
      );
    } else {
      this.anuncioFinanciero.set(
        'Todavía no hay un pago registrado para este turno. El estado financiero se consultará cuando se acredite el cobro.',
      );
    }
  }

  /** Consulta el estado financiero con manejo inline y guard contra doble clic. */
  protected async consultarFinanciero(turnoId: number): Promise<void> {
    if (this.cargandoFinanciero()) {
      return;
    }

    this.cargandoFinanciero.set(true);
    this.errorFinanciero.set(null);
    this.anuncioFinanciero.set('Consultando el estado financiero del pago…');

    try {
      const pago = await firstValueFrom(this.pagosApi.estadoPorTurno(turnoId));
      this.aplicarFinanciero(pago);
    } catch (error) {
      this.pago.set(null);
      this.errorFinanciero.set(this.mensajeErrorFinanciero(error));
      this.anuncioFinanciero.set(this.errorFinanciero() ?? '');
    } finally {
      this.cargandoFinanciero.set(false);
    }
  }

  protected reintentarFinanciero(): void {
    const turnoId = this.turnoId();
    if (turnoId !== null && !this.cargandoFinanciero()) {
      void this.consultarFinanciero(turnoId);
    }
  }

  protected volverASucursal(): void {
    const sucursalId = this.sucursalId();
    if (sucursalId !== null) {
      void this.router.navigate(['/sucursal', sucursalId]);
    } else {
      void this.router.navigate(['/sucursales']);
    }
  }

  private leerContexto(): void {
    const params = this.route.snapshot.queryParamMap;
    const turnoIdParam =
      params.get('turnoId') ?? params.get('external_reference') ?? params.get('externalReference');
    const sucursalParam = params.get('sucursalId');
    this.turnoId.set(this.parseId(turnoIdParam));
    this.sucursalId.set(this.parseId(sucursalParam));

    if (this.turnoId() === null || this.sucursalId() === null) {
      try {
        const raw = sessionStorage.getItem('appointmee.pago');
        if (raw) {
          const contexto = JSON.parse(raw) as {
            turnoId?: number;
            sucursalId?: number | null;
          };
          if (this.turnoId() === null && contexto.turnoId) {
            this.turnoId.set(contexto.turnoId);
          }
          if (this.sucursalId() === null && contexto.sucursalId) {
            this.sucursalId.set(contexto.sucursalId);
          }
        }
      } catch {
        // Ignorar errores de lectura; se usará el fallback.
      }
    }
  }

  private mensajeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Revisá tu conexión a internet y volvé a intentar.';
      }
      if (error.status === 401) {
        return 'Tu sesión expiró. Iniciá sesión nuevamente.';
      }
      if (error.status === 404) {
        return 'No encontramos el turno asociado a esta operación.';
      }
      return 'Ocurrió un problema al consultar el resultado. Intentá nuevamente.';
    }
    return 'Ocurrió un problema al consultar el resultado. Intentá nuevamente.';
  }

  private mensajeErrorFinanciero(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Sin conexión. No pudimos consultar el estado financiero. Reintentá cuando vuelva la conexión.';
    }
    return 'No pudimos consultar el estado financiero del pago. Intentá nuevamente.';
  }

  private parseId(value: string | null): number | null {
    if (!value?.trim()) {
      return null;
    }
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
}
