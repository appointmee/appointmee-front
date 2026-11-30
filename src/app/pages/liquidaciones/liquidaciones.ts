import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';

import type { PagoDetalle, PaymentState, SettlementState } from '../../models/pago';
import { pagoService } from '../../services/pago-service';
import { DsButtonComponent } from '../../shared/ui/button/button.component';

/**
 * Consulta de liquidaciones: muestra el estado del cobro y el de la transferencia
 * a la sucursal por separado. Un pago aprobado no implica dinero liquidado.
 */
@Component({
  selector: 'app-liquidaciones',
  imports: [DsButtonComponent],
  templateUrl: './liquidaciones.html',
  styleUrl: './liquidaciones.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Liquidaciones implements OnInit {
  private readonly pagoApi = inject(pagoService);

  protected readonly pagos = signal<readonly PagoDetalle[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly reintentando = signal(false);

  protected readonly etiquetasPago: Readonly<Record<PaymentState, string>> = {
    CREATED: 'Cobro iniciado',
    AUTHORIZED: 'Autorizado',
    CAPTURED: 'Cobrado',
    FAILED: 'Rechazado',
    CANCELED: 'Cancelado',
    REFUNDED: 'Reembolsado',
    CHARGED_BACK: 'Contracargo',
  };

  protected readonly etiquetasLiquidacion: Readonly<Record<SettlementState, string>> = {
    NOT_DUE: 'Aún no corresponde',
    HELD_POLICY: 'Retenido',
    RELEASE_PENDING: 'Liberación pendiente',
    RELEASED: 'Liquidado',
    REFUND_PENDING: 'Reembolso pendiente',
    REFUNDED: 'Reembolsado',
  };

  private readonly formatoMoneda = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set(null);
    this.pagoApi
      .listarMios()
      .pipe(
        catchError((error: unknown) => {
          this.error.set(
            error instanceof HttpErrorResponse && error.status === 0
              ? 'Sin conexión. Revisá tu internet y reintentá.'
              : 'No pudimos cargar tus liquidaciones. Probá de nuevo.',
          );
          return of([] as PagoDetalle[]);
        }),
      )
      .subscribe({
        next: (pagos) => {
          this.pagos.set(pagos);
          this.cargando.set(false);
          this.reintentando.set(false);
        },
      });
  }

  reintentar(): void {
    this.reintentando.set(true);
    this.cargar();
  }

  protected montoTexto(pago: PagoDetalle): string {
    const numero = typeof pago.monto === 'number' ? pago.monto : Number(pago.monto);
    return Number.isFinite(numero) ? this.formatoMoneda.format(numero) : 'A consultar';
  }

  protected etiquetaPago(estado: PaymentState): string {
    return this.etiquetasPago[estado] ?? 'Estado desconocido';
  }

  protected etiquetaLiquidacion(estado: SettlementState): string {
    return this.etiquetasLiquidacion[estado] ?? 'Estado desconocido';
  }
}
