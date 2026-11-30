import type { PaymentState, SettlementState } from '../models/pago';
import {
  dineroLiquidado,
  etiquetaEstadoLiquidacion,
  etiquetaEstadoPago,
  varianteEstadoLiquidacion,
  varianteEstadoPago,
} from './estados-financieros';

describe('estados financieros (US-PAGO-C08)', () => {
  const estadosPago: readonly PaymentState[] = [
    'CREATED',
    'AUTHORIZED',
    'CAPTURED',
    'FAILED',
    'CANCELED',
    'REFUNDED',
    'CHARGED_BACK',
  ];
  const estadosLiquidacion: readonly SettlementState[] = [
    'NOT_DUE',
    'HELD_POLICY',
    'RELEASE_PENDING',
    'RELEASED',
    'REFUND_PENDING',
    'REFUNDED',
  ];

  it('etiqueta todos los estados del cobro en español', () => {
    const etiquetas = estadosPago.map((estado) => etiquetaEstadoPago(estado));

    expect(etiquetas).toEqual([
      'Cobro iniciado',
      'Autorizado',
      'Cobrado',
      'Rechazado',
      'Cancelado',
      'Reembolsado',
      'Contracargo',
    ]);
  });

  it('etiqueta todos los estados de la liquidación en español', () => {
    const etiquetas = estadosLiquidacion.map((estado) => etiquetaEstadoLiquidacion(estado));

    expect(etiquetas).toEqual([
      'Aún no corresponde',
      'Retenido',
      'Liberación pendiente',
      'Liquidado',
      'Reembolso pendiente',
      'Reembolsado',
    ]);
  });

  it('no confunde un cobro capturado con dinero liquidado', () => {
    expect(etiquetaEstadoPago('CAPTURED')).toBe('Cobrado');
    expect(etiquetaEstadoLiquidacion('HELD_POLICY')).toBe('Retenido');
    expect(dineroLiquidado('HELD_POLICY')).toBe(false);
    expect(dineroLiquidado('CAPTURED' as unknown as SettlementState)).toBe(false);
  });

  it('sólo considera liquidado el estado RELEASED', () => {
    for (const estado of estadosLiquidacion) {
      expect(dineroLiquidado(estado)).toBe(estado === 'RELEASED');
    }
  });

  it('usa variante de éxito sólo para estados favorables del cobro', () => {
    expect(varianteEstadoPago('CAPTURED')).toBe('success');
    expect(varianteEstadoPago('AUTHORIZED')).toBe('success');
    expect(varianteEstadoPago('CREATED')).toBe('info');
    expect(varianteEstadoPago('FAILED')).toBe('danger');
    expect(varianteEstadoPago('CHARGED_BACK')).toBe('danger');
    expect(varianteEstadoPago('REFUNDED')).toBe('default');
  });

  it('usa variante de éxito sólo para la liquidación efectivizada', () => {
    expect(varianteEstadoLiquidacion('RELEASED')).toBe('success');
    expect(varianteEstadoLiquidacion('HELD_POLICY')).toBe('info');
    expect(varianteEstadoLiquidacion('RELEASE_PENDING')).toBe('info');
    expect(varianteEstadoLiquidacion('REFUNDED')).toBe('danger');
    expect(varianteEstadoLiquidacion('NOT_DUE')).toBe('default');
  });

  it('muestra un fallback seguro ante estados ausentes o desconocidos', () => {
    expect(etiquetaEstadoPago(null)).toBe('Sin información');
    expect(etiquetaEstadoLiquidacion(undefined)).toBe('Sin información');
    expect(etiquetaEstadoPago('OTRO' as PaymentState)).toBe('Estado desconocido');
    expect(etiquetaEstadoLiquidacion('OTRO' as SettlementState)).toBe('Estado desconocido');
    expect(varianteEstadoPago(null)).toBe('default');
    expect(varianteEstadoLiquidacion(undefined)).toBe('default');
  });
});
