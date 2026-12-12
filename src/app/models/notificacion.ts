/** Categor?as funcionales de notificaciones in-app. */
export type TipoNotificacion = 'TURNOS' | 'SOLICITUDES' | 'RESENAS';

/** Recurso concreto al que lleva una notificaci?n al abrirla. */
export type TipoDestinoNotificacion = 'TURNO' | 'SOLICITUD' | 'SOLICITUD_EMPLEADO';

/** DTO de notificaci?n. */
export interface NotificacionDTO {
  readonly id: number;
  readonly tipo: TipoNotificacion;
  readonly titulo: string;
  readonly mensaje: string;
  readonly fecha: string | null;
  readonly leida: boolean;
  readonly destinoTipo?: TipoDestinoNotificacion | null;
  readonly destinoId?: number | null;
  readonly sucursalId?: number | null;
}

export interface PaginaNotificacionesDTO {
  readonly contenido: readonly NotificacionDTO[];
  readonly pagina: number;
  readonly tamano: number;
  readonly totalElementos: number;
  readonly totalPaginas: number;
  readonly noLeidas: number;
}

export interface ContadorNoLeidasDTO {
  readonly noLeidas: number;
}

/** 'TODOS' indica que no se env?a el par?metro de tipo al backend. */
export type FiltroTipoNotificacion = TipoNotificacion | 'TODOS';

/** 'TODAS' indica que no se env?a el par?metro de estado de lectura. */
export type FiltroLecturaNotificacion = 'TODAS' | 'NO_LEIDAS' | 'LEIDAS';
