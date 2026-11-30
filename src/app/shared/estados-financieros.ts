import type { PaymentState, SettlementState } from '../models/pago';

/**
 * Etiquetas de los estados financieros. Se comparten entre el resultado del pago del
 * cliente y el panel de liquidaciones del empleador para que ambos digan exactamente
 * lo mismo: `paymentState` habla del cobro y `settlementState` habla del dinero
 * transferido a la sucursal.
 */
export const ETIQUETAS_ESTADO_PAGO: Readonly<Record<PaymentState, string>> = {
  CREATED: 'Cobro iniciado',
  AUTHORIZED: 'Autorizado',
  CAPTURED: 'Cobrado',
  FAILED: 'Rechazado',
  CANCELED: 'Cancelado',
  REFUNDED: 'Reembolsado',
  CHARGED_BACK: 'Contracargo',
};

export const ETIQUETAS_ESTADO_LIQUIDACION: Readonly<Record<SettlementState, string>> = {
  NOT_DUE: 'Aún no corresponde',
  HELD_POLICY: 'Retenido',
  RELEASE_PENDING: 'Liberación pendiente',
  RELEASED: 'Liquidado',
  REFUND_PENDING: 'Reembolso pendiente',
  REFUNDED: 'Reembolsado',
};

/** Variante del sistema de diseño para cada estado del cobro. */
export function varianteEstadoPago(
  estado: PaymentState | null | undefined,
): 'success' | 'danger' | 'info' | 'default' {
  if (estado === 'CAPTURED' || estado === 'AUTHORIZED') return 'success';
  if (estado === 'FAILED' || estado === 'CANCELED' || estado === 'CHARGED_BACK') return 'danger';
  if (estado === 'CREATED') return 'info';
  return 'default';
}

/** Variante del sistema de diseño para cada estado de la liquidación. */
export function varianteEstadoLiquidacion(
  estado: SettlementState | null | undefined,
): 'success' | 'danger' | 'info' | 'default' {
  if (estado === 'RELEASED') return 'success';
  if (estado === 'REFUND_PENDING' || estado === 'REFUNDED') return 'danger';
  if (estado === 'HELD_POLICY' || estado === 'RELEASE_PENDING') return 'info';
  return 'default';
}

export function etiquetaEstadoPago(estado: PaymentState | null | undefined): string {
  return estado ? (ETIQUETAS_ESTADO_PAGO[estado] ?? 'Estado desconocido') : 'Sin información';
}

export function etiquetaEstadoLiquidacion(estado: SettlementState | null | undefined): string {
  return estado
    ? (ETIQUETAS_ESTADO_LIQUIDACION[estado] ?? 'Estado desconocido')
    : 'Sin información';
}

/**
 * Sólo `RELEASED` significa que el dinero llegó a la sucursal. `CAPTURED` describe el
 * cobro en el proveedor y no debe usarse nunca como sinónimo de liquidación.
 */
export function dineroLiquidado(estado: SettlementState | null | undefined): boolean {
  return estado === 'RELEASED';
}
