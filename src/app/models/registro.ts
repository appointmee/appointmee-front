/**
 * Contrato de datos `RegistroRequest` utilizado por el frontend.
 */
export interface RegistroRequest {
  nombre: string;
  apellido: string;
  email: string;
  password: string;
}

/**
 * Contrato de datos `RegistroModel` utilizado por el frontend.
 */
export interface RegistroModel extends RegistroRequest {
  confirmarEmail: string;
  confirmarPassword: string;
}
