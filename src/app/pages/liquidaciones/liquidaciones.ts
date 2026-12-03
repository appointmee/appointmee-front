import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, of } from 'rxjs';

import type { PagoDetalleDTO, SettlementState } from '../../models/pago';
import { pagoService } from '../../services/pago-service';
import {
  dineroLiquidado,
  etiquetaEstadoLiquidacion,
  etiquetaEstadoPago,
  varianteEstadoLiquidacion,
  varianteEstadoPago,
} from '../../shared/estados-financieros';
import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { DsCardComponent } from '../../shared/ui/card/card.component';
import {
  DsAlertComponent,
  DsBadgeComponent,
  DsEmptyStateComponent,
  DsSkeletonComponent,
} from '../../shared/ui/misc/misc.component';

interface GrupoSucursal {
  readonly id: number;
  readonly nombre: string;
  readonly pagos: readonly PagoDetalleDTO[];
  readonly total: number;
}

/**
 * Panel del empleador: listado de cobros y liquidaciones de sus sucursales. El estado del
 * cobro (`paymentState`) y el de la transferencia a la sucursal (`settlementState`) se
 * muestran en columnas separadas: cobrar no equivale a tener el dinero liquidado.
 */
@Component({
  selector: 'app-liquidaciones',
  imports: [
    DsAlertComponent,
    DsBadgeComponent,
    DsButtonComponent,
    DsCardComponent,
    DsEmptyStateComponent,
    DsSkeletonComponent,
  ],
  templateUrl: './liquidaciones.html',
  styleUrl: './liquidaciones.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Liquidaciones implements OnInit {
  private readonly pagoApi = inject(pagoService);

  protected readonly pagos = signal<readonly PagoDetalleDTO[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly reintentando = signal(false);
  protected readonly anuncio = signal('');

  /** Un pago sólo puede tener una operación en curso; bloquea el doble clic. */
  private readonly enCurso = signal<ReadonlySet<number>>(new Set<number>());
  private readonly erroresPorPago = signal<Readonly<Record<number, string>>>({});

  protected readonly sucursales = computed<readonly GrupoSucursal[]>(() => {
    const grupos = new Map<number, { id: number; nombre: string; pagos: PagoDetalleDTO[] }>();
    for (const pago of this.pagos()) {
      const grupo = grupos.get(pago.sucursalId) ?? {
        id: pago.sucursalId,
        nombre: pago.nombreSucursal ?? 'Sucursal',
        pagos: [],
      };
      grupo.pagos.push(pago);
      grupos.set(pago.sucursalId, grupo);
    }
    return Array.from(grupos.values()).map((grupo) => ({
      id: grupo.id,
      nombre: grupo.nombre,
      pagos: grupo.pagos,
      total: grupo.pagos.reduce((suma, pago) => suma + this.numero(pago.monto), 0),
    }));
  });

  private readonly formatoMoneda = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  });

  ngOnInit(): void {
    this.cargar();
  }

  /** Carga inicial; el guard evita duplicar pedidos por doble clic. */
  cargar(): void {
    if (this.cargando() || this.reintentando()) return;
    this.cargarListado(false);
  }

  /** Reintento manual del listado, conservando el contexto del panel. */
  reintentar(): void {
    if (this.cargando() || this.reintentando()) return;
    this.cargarListado(true);
  }

  private cargarListado(reintento: boolean): void {
    this.cargando.set(true);
    if (reintento) this.reintentando.set(true);
    this.error.set(null);
    this.anuncio.set(reintento ? 'Reintentando la carga de liquidaciones…' : 'Cargando liquidaciones…');

    this.pagoApi
      .listarMios()
      .pipe(
        catchError((error: unknown) => {
          this.error.set(
            error instanceof HttpErrorResponse && error.status === 0
              ? 'Sin conexión. Revisá tu internet y reintentá.'
              : 'No pudimos cargar tus liquidaciones. Probá de nuevo.',
          );
          this.anuncio.set(this.error() ?? '');
          return of([] as PagoDetalleDTO[]);
        }),
      )
      .subscribe({
        next: (pagos) => {
          this.pagos.set(pagos);
          this.cargando.set(false);
          this.reintentando.set(false);
          if (!this.error()) {
            this.anuncio.set(`Se cargaron ${pagos.length} pagos.`);
          }
        },
      });
  }

  /** Reintento manual de la consulta de estado de un pago. */
  protected async consultarEstado(pago: PagoDetalleDTO): Promise<void> {
    if (this.ocupado(pago.id)) return;

    this.marcarOcupado(pago.id, true);
    this.limpiarError(pago.id);
    this.anuncio.set(`Consultando el estado del pago ${pago.id} de ${pago.nombreSucursal ?? 'la sucursal'}…`);

    try {
      const actualizado = await firstValueFrom(this.pagoApi.reintentarEstado(pago.id));
      this.actualizarPago(actualizado);
      this.anuncio.set(
        `Estado actualizado: cobro ${this.etiquetaPago(actualizado.paymentState)}, liquidación ${this.etiquetaLiquidacion(actualizado.settlementState)}.`,
      );
    } catch (error) {
      const mensaje = this.mensajeError(error, 'No pudimos consultar el estado de este pago.');
      this.fijarError(pago.id, mensaje);
      this.anuncio.set(mensaje);
    } finally {
      this.marcarOcupado(pago.id, false);
    }
  }

  /** Liquidación manual: sólo disponible cuando el backend acepta la operación. */
  protected async liquidar(pago: PagoDetalleDTO): Promise<void> {
    if (this.ocupado(pago.id) || !this.puedeLiquidar(pago)) return;

    this.marcarOcupado(pago.id, true);
    this.limpiarError(pago.id);
    this.anuncio.set(`Solicitando la liquidación del pago ${pago.id}…`);

    try {
      const actualizado = await firstValueFrom(
        this.pagoApi.liquidar(pago.id, 'Liquidación solicitada desde el panel de liquidaciones'),
      );
      this.actualizarPago(actualizado);
      this.anuncio.set(
        `Liquidación solicitada. Estado actual: ${this.etiquetaLiquidacion(actualizado.settlementState)}.`,
      );
    } catch (error) {
      const mensaje = this.mensajeError(error, 'No pudimos liquidar este pago. Intentá nuevamente.');
      this.fijarError(pago.id, mensaje);
      this.anuncio.set(mensaje);
    } finally {
      this.marcarOcupado(pago.id, false);
    }
  }

  protected ocupado(pagoId: number): boolean {
    return this.enCurso().has(pagoId);
  }

  protected errorDe(pagoId: number): string | null {
    return this.erroresPorPago()[pagoId] ?? null;
  }

  protected puedeLiquidar(pago: PagoDetalleDTO): boolean {
    return pago.paymentState === 'CAPTURED' && pago.settlementState === 'HELD_POLICY';
  }

  protected montoTexto(pago: PagoDetalleDTO): string {
    return this.formatoMoneda.format(this.numero(pago.monto));
  }

  protected totalTexto(grupo: GrupoSucursal): string {
    return this.formatoMoneda.format(grupo.total);
  }

  protected etiquetaPago(estado: PagoDetalleDTO['paymentState']): string {
    return etiquetaEstadoPago(estado);
  }

  protected etiquetaLiquidacion(estado: SettlementState): string {
    return etiquetaEstadoLiquidacion(estado);
  }

  protected variantePago(estado: PagoDetalleDTO['paymentState']): 'success' | 'danger' | 'info' | 'default' {
    return varianteEstadoPago(estado);
  }

  protected varianteLiquidacion(estado: SettlementState): 'success' | 'danger' | 'info' | 'default' {
    return varianteEstadoLiquidacion(estado);
  }

  protected esLiquidado(pago: PagoDetalleDTO): boolean {
    return dineroLiquidado(pago.settlementState);
  }

  private actualizarPago(actualizado: PagoDetalleDTO): void {
    this.pagos.update((pagos) =>
      pagos.map((pago) => (pago.id === actualizado.id ? actualizado : pago)),
    );
  }

  private marcarOcupado(pagoId: number, ocupado: boolean): void {
    this.enCurso.update((ids) => {
      const siguientes = new Set(ids);
      if (ocupado) siguientes.add(pagoId);
      else siguientes.delete(pagoId);
      return siguientes;
    });
  }

  private fijarError(pagoId: number, mensaje: string): void {
    this.erroresPorPago.update((errores) => ({ ...errores, [pagoId]: mensaje }));
  }

  private limpiarError(pagoId: number): void {
    this.erroresPorPago.update((errores) => {
      const siguientes = { ...errores };
      delete siguientes[pagoId];
      return siguientes;
    });
  }

  private numero(valor: number | string): number {
    const numero = typeof valor === 'number' ? valor : Number(valor);
    return Number.isFinite(numero) ? numero : 0;
  }

  private mensajeError(error: unknown, porDefecto: string): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Sin conexión. Revisá tu internet y reintentá.';
    }
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return 'El pago ya no está en un estado que permita esta operación.';
    }
    return porDefecto;
  }
}
