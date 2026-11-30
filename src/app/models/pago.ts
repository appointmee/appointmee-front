/** Estados del dinero en el proveedor, independientes del estado del turno. */
export type PaymentState =
  | 'CREATED'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'CANCELED'
  | 'REFUNDED'
  | 'CHARGED_BACK';

/** Estados de la liquidación hacia la sucursal acreedora. */
export type SettlementState =
  | 'NOT_DUE'
  | 'HELD_POLICY'
  | 'RELEASE_PENDING'
  | 'RELEASED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

/**
 * Respuesta de GET /pagos/mios, GET /pagos/{id} y de las operaciones de payout.
 *
 * `paymentState` describe el cobro en el proveedor y `settlementState` describe la
 * transferencia a la sucursal. Ninguno de los dos es un `EstadoTurno`: un turno puede
 * estar confirmado mientras el dinero sigue retenido, o rechazado con un reembolso en
 * curso. Mantener ambos campos separados evita mostrar "pago aprobado" como si el
 * dinero ya estuviera liquidado.
 */
export interface PagoDetalleDTO {
  id: number;
  turnoId: number;
  fechaTurno: string | null;
  nombreServicio: string | null;
  sucursalId: number;
  nombreSucursal: string | null;
  monto: number | string;
  moneda: string;
  paymentState: PaymentState;
  settlementState: SettlementState;
  providerPaymentId: string | null;
  externalReference: string | null;
  createdAt: string | null;
  capturedAt: string | null;
}

/** Alias conservado para las pantallas que ya consumían el DTO con este nombre. */
export type PagoDetalle = PagoDetalleDTO;
