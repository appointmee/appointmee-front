/**
 * Contrato de datos `RestablecerPasswordModel` utilizado por el frontend.
 */
export interface RestablecerPasswordModel {
  password: string;
  confirmarPassword: string;
}

/**
 * Contrato de datos `EstadoRecuperacion` utilizado por el frontend.
 */
export interface EstadoRecuperacion {
  valido: boolean;
  expiresInSeconds: number;
}
