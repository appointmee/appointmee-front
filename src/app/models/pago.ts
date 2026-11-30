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

/** Respuesta de GET /pagos/mios y GET /pagos/{id}. */
export interface PagoDetalle {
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
