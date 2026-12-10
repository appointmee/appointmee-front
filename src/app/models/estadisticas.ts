/**
 * Tipo `EstadoTurnoGrafico` utilizado para tipar datos del frontend.
 */
export type EstadoTurnoGrafico =
  | 'PENDIENTE'
  | 'CONFIRMADO'
  | 'REALIZADO'
  | 'CANCELADO'
  | 'PAGO_RECHAZADO';

/**
 * Tipo `RolGrafico` utilizado para tipar datos del frontend.
 */
export type RolGrafico = 'CLIENTE' | 'EMPLEADOR' | 'EMPLEADO';
/**
 * Tipo `AgrupacionGrafico` utilizado para tipar datos del frontend.
 */
export type AgrupacionGrafico = 'DIA' | 'SEMANA' | 'MES';

/**
 * Contrato de datos `TurnosPeriodoGrafico` utilizado por el frontend.
 */
export interface TurnosPeriodoGrafico {
  periodo: string;
  estados: Record<EstadoTurnoGrafico, number>;
}

/**
 * Contrato de datos `EmpleadorEstadisticas` utilizado por el frontend.
 */
export interface EmpleadorEstadisticas {
  desde: string;
  hasta: string;
  agrupacion: AgrupacionGrafico;
  turnosPorPeriodo: TurnosPeriodoGrafico[];
  demandaPorServicio: { servicioId: number; servicio: string; cantidad: number }[];
  cancelaciones: {
    cantidad: number;
    turnosConcluidos: number;
    tasa: number;
    porPeriodo: {
      periodo: string;
      cancelados: number;
      turnosConcluidos: number;
      tasa: number;
    }[];
  };
  ocupacion: { disponible: boolean; motivo: string };
  ingresos: { disponible: boolean; motivo: string };
  ausencias: { disponible: boolean; motivo: string };
}

/**
 * Contrato de datos `AdminEstadisticas` utilizado por el frontend.
 */
export interface AdminEstadisticas {
  desde: string;
  hasta: string;
  agrupacion: AgrupacionGrafico;
  turnosPorPeriodo: TurnosPeriodoGrafico[];
  usuarios: {
    nuevosPorPeriodo: { periodo: string; altasPorRol: Partial<Record<RolGrafico, number>> }[];
    activosActualesPorRol: Partial<Record<RolGrafico, number>>;
  };
  sucursales: {
    nuevasPorPeriodo: { periodo: string; nuevas: number }[];
    activasActualmente: number;
    inactivasActualmente: number;
  };
}
