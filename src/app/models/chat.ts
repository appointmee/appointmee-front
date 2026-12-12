/**
 * Tipo `EstadoEntregaChat` utilizado para tipar datos del frontend.
 */
export type EstadoEntregaChat = 'ENVIADO' | 'ENTREGADO' | 'LEIDO';

/** El rol se deriva del turno: quien lo solicitó es cliente, quien lo atiende es empleado. */
export type RolEnConversacion = 'CLIENTE' | 'EMPLEADO';

/**
 * Contrato de datos `ParticipanteChat` utilizado por el frontend.
 */
export interface ParticipanteChat {
  usuarioId: number;
  nombre: string;
  apellido: string;
  rol: RolEnConversacion;
}

/** DTO que devuelve el listado de conversaciones del usuario autenticado. */
export interface ConversacionResumenChat {
  id: number;
  sucursalId: number;
  sucursalNombre: string;
  sucursalFotoPerfil?: string | null;
  turnoId: number | null;
  fechaCreacion: string | null;
  ultimoMensaje: string | null;
  ultimoMensajeFecha: string | null;
  noLeidos: number;
  /** Ya calculado por el backend: el otro participante, según el rol de quien consulta. */
  interlocutor: string;
  rol: RolEnConversacion;
  /** Datos del turno asociado; pueden faltar si la conversación no tiene turno. */
  servicioNombre?: string | null;
  clienteNombre?: string | null;
  clienteId?: number | null;
  profesionalNombre?: string | null;
  profesionalId?: number | null;
}

/**
 * Contrato de datos `ConversacionDetalleChat` utilizado por el frontend.
 */
export interface ConversacionDetalleChat {
  id: number;
  sucursalId: number;
  sucursalNombre: string;
  sucursalFotoPerfil?: string | null;
  turnoId: number | null;
  fechaCreacion: string | null;
  participantes: ParticipanteChat[];
  servicioNombre?: string | null;
  clienteNombre?: string | null;
  profesionalNombre?: string | null;
}

/**
 * Acceso al chat desde el detalle de un turno (US-CHAT-05).
 * El backend decide la pertenencia: un usuario sin relación no recibe el id.
 */
export interface AccesoChatTurno {
  conversacionId: number | null;
  puedeAcceder: boolean;
  tieneConversacion: boolean;
  mensajesNoLeidos: number;
  interlocutor: string | null;
  rol: RolEnConversacion | null;
}

/**
 * Contrato de datos `MensajeChat` utilizado por el frontend.
 */
export interface MensajeChat {
  id: number;
  conversacionId: number;
  autorId: number;
  autorNombre: string;
  contenido: string;
  fechaCreacion: string | null;
  estadoEntrega: EstadoEntregaChat;
  clienteMensajeId: string;
}
