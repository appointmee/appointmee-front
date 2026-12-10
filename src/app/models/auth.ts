

// Modelos para la autenticacion

/**
 * Contrato de datos `Tokens` utilizado por el frontend.
 */
export interface Tokens {
  accessToken?: string;
  token: string;
  refreshToken: string;
  expiresIn: number;
}

/**
 * Contrato de datos `UsuarioSesion` utilizado por el frontend.
 */
export interface UsuarioSesion {
  id: number;
  roles: readonly string[];
  fotoPerfil: string | null;
  email: string | null;
}

/**
 * Contrato de datos `PerfilResponse` utilizado por el frontend.
 */
export interface PerfilResponse {
  id: number;
  roles: readonly string[];
  fotoPerfil: string | null;
}

/**
 * Contrato de datos `LoginModel` utilizado por el frontend.
 */
export interface LoginModel {
  email: string;
  password: string;
}

/**
 * Contrato de datos `VerificacionEmailModel` utilizado por el frontend.
 */
export interface VerificacionEmailModel {
  email: string;
  codigo: string;
}

/**
 * Contrato de datos `MensajeResponse` utilizado por el frontend.
 */
export interface MensajeResponse {
  message: string;
}

/**
 * Contrato de datos `VerificacionPendiente` utilizado por el frontend.
 */
export interface VerificacionPendiente {
  email: string;
  intentos: number;
  reenviarDesde: number;
  codigoVenceEn: number;
  verificationToken: string;
  expiresAt: number;
  enviado: boolean;
}

/**
 * Contrato de datos `VerificacionEmailResponse` utilizado por el frontend.
 */
export interface VerificacionEmailResponse {
  message: string;
  token: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  usuario: PerfilResponse;
}

/**
 * Contrato de datos `EstadoVerificacion` utilizado por el frontend.
 */
export interface EstadoVerificacion {
  verificada: boolean;
  enviado: boolean;
  enviadoAhora: boolean;
  retryAfterSeconds: number;
  attemptsRemaining: number;
  expiresInSeconds: number;
}
