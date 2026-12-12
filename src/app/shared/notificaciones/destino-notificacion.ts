import type {
  NotificacionDTO,
  TipoNotificacion,
} from '../../models/notificacion';

const ETIQUETAS_TIPO: Record<TipoNotificacion, string> = {
  TURNOS: 'Turnos',
  SOLICITUDES: 'Solicitudes',
  RESENAS: 'Reseñas',
};

const ICONOS_TIPO: Record<TipoNotificacion, string> = {
  TURNOS: 'M7 2v4M17 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  SOLICITUDES: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h4',
  RESENAS: 'M12 3.5 14.8 9l6 .5-4.6 3.9 1.4 5.8L12 16l-5.6 3.2 1.4-5.8L3.2 9.5 9.2 9 12 3.5Z',
};

const ICONO_DEFECTO = ICONOS_TIPO['TURNOS'];

export const TIPOS_NOTIFICACION: readonly TipoNotificacion[] = [
  'TURNOS',
  'SOLICITUDES',
  'RESENAS',
];

export function etiquetaTipoNotificacion(tipo: TipoNotificacion): string {
  return ETIQUETAS_TIPO[tipo] ?? 'Notificación';
}

export function iconoTipoNotificacion(tipo: TipoNotificacion): string {
  return ICONOS_TIPO[tipo] ?? ICONO_DEFECTO;
}

export function formatearFechaNotificacion(fecha: string | null): string {
  if (!fecha) return 'Fecha no disponible';
  const fechaParseada = new Date(fecha);
  if (Number.isNaN(fechaParseada.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(fechaParseada);
}

export function ariaNotificacion(notificacion: NotificacionDTO): string {
  const estado = notificacion.leida ? 'leída' : 'sin leer';
  return notificacion.titulo + '. ' + notificacion.mensaje + '. ' + estado + '. ' + formatearFechaNotificacion(notificacion.fecha) + '. Abrir notificación.';
}

export type AccionNotificacion =
  | { tipo: 'turno'; turnoId: number; scrollAResenia: boolean }
  | { tipo: 'solicitud'; solicitudId: number }
  | { tipo: 'invitacion'; solicitudId: number }
  | { tipo: 'ninguna' };

/** Determina la acción local al abrir una notificación. Nunca navega. */
export function accionDeNotificacion(notificacion: NotificacionDTO): AccionNotificacion {
  const id = notificacion.destinoId ?? null;
  if (id === null) return { tipo: 'ninguna' };

  if (notificacion.destinoTipo === 'SOLICITUD_EMPLEADO') {
    return { tipo: 'invitacion', solicitudId: id };
  }

  if (notificacion.tipo === 'SOLICITUDES' || notificacion.destinoTipo === 'SOLICITUD') {
    return { tipo: 'solicitud', solicitudId: id };
  }

  if (notificacion.tipo === 'TURNOS' || notificacion.tipo === 'RESENAS' || notificacion.destinoTipo === 'TURNO') {
    return { tipo: 'turno', turnoId: id, scrollAResenia: notificacion.tipo === 'RESENAS' };
  }

  return { tipo: 'ninguna' };
}
