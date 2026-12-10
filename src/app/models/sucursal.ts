import type { PaginaDTO } from './paginacion';

/**
 * Modelos sucursal
 */

export interface SucursalMiniDTO {
  readonly id: number;
  readonly nombre: string;
  readonly categoria: string;
  readonly fotoPerfil: string | null;
  readonly puntuacion: number | null;
  readonly cantidadPuntuaciones: number;
  readonly diasApertura?: readonly string[];
  readonly latitud?: number | null;
  readonly longitud?: number | null;
  readonly permitePagoEnLocal?: boolean;
}

/** Respuesta de GET /sucursales/recomendaciones para el Home. */
export interface RecomendacionesSucursalesDTO {
  readonly mejores: readonly SucursalMiniDTO[];
  readonly masDemandadas: readonly SucursalMiniDTO[];
  readonly nuevas: readonly SucursalMiniDTO[];
  readonly vistasRecientes: readonly SucursalMiniDTO[];
  readonly paraVos: readonly SucursalMiniDTO[];
  readonly todas: readonly SucursalMiniDTO[];
}

/** Respuesta de GET /sucursales/listar/paginado. page/number es 0-based. */
export type PaginaSucursalesDTO = PaginaDTO<SucursalMiniDTO>;

/**
 * Respuesta de GET /sucursales/{id} (SucursalResponseDTO del backend).
 * Solo se tipan los campos que consume el detalle: el endpoint también
 * devuelve datos del empleador y de los empleados que no se muestran.
 */
export interface SucursalPayload {
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly descripcion: string | null;
  readonly categoria: string | null;
  readonly horaApertura: string | null;
  readonly horaCierre: string | null;
  readonly diasApertura: readonly string[] | null;
  readonly fotoPerfil: string | null;
}

/**
 * Contrato de datos `SucursalImagenDTO` utilizado por el frontend.
 */
export interface SucursalImagenDTO {
  readonly url: string;
  readonly descripcion?: string | null;
}

/**
 * Contrato de datos `SucursalDetalleDTO` utilizado por el frontend.
 */
export interface SucursalDetalleDTO {
  readonly id: number;
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly descripcion: string | null;
  readonly fechaCreacion: string | null;
  readonly categoria: string | null;
  readonly horaApertura: string | null;
  readonly horaCierre: string | null;
  readonly diasApertura: readonly string[] | null;
  readonly puntuacion: number | null;
  readonly cantidadPuntuaciones: number | null;
  readonly fotoPerfil: string | null;
  readonly imagenes?: readonly (string | SucursalImagenDTO)[] | null;
  /** Pueden ser null en sucursales creadas antes de seleccionar ubicación. */
  readonly latitud?: number | null;
  readonly longitud?: number | null;
  readonly googlePlaceId?: string | null;
  readonly permitePagoEnLocal?: boolean;
}

/**
 * Contrato de datos `SucursalPayload` utilizado por el frontend.
 */
export interface SucursalPayload {
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly descripcion: string | null;
  readonly categoria: string | null;
  readonly horaApertura: string | null;
  readonly horaCierre: string | null;
  readonly diasApertura: readonly string[] | null;
  readonly fotoPerfil: string | null;
}

/**
 * Datos que acepta `POST /sucursales/crear` (SucursalCrearDTO del backend).
 * La foto viaja como `fotoUrl` porque es la URL que devuelve el upload.
 */
export interface SucursalCrearPayload {
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly descripcion: string | null;
  readonly categoriaId: number;
  readonly horaApertura: string | null;
  readonly horaCierre: string | null;
  readonly diasApertura: readonly string[];
  readonly fotoUrl: string;
  readonly fotoPublicId: string | null;
  readonly latitud?: number | null;
  readonly longitud?: number | null;
  readonly googlePlaceId?: string | null;
  readonly permitePagoEnLocal: boolean;
}

/**
 * Datos que acepta `PATCH /sucursales/modificar/{sucursalId}`
 * (SucursalModificarDTO del backend).
 *
 * El backend solo aplica los campos que llegan: `fotoUrl` viaja únicamente
 * cuando se elige una imagen nueva, para que la foto vigente se conserve.
 */
export interface SucursalModificarPayload {
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly descripcion: string | null;
  readonly categoriaId: number;
  readonly horaApertura: string | null;
  readonly horaCierre: string | null;
  readonly diasApertura: readonly string[];
  readonly fotoUrl?: string | null;
  readonly fotoPublicId?: string | null;
  /** Solo se envían cuando se eligió otra ubicación; van siempre los tres juntos. */
  readonly latitud?: number | null;
  readonly longitud?: number | null;
  readonly googlePlaceId?: string | null;
  readonly permitePagoEnLocal?: boolean;
}

/**
 * Estado completo de los cierres excepcionales de una sucursal.
 * Las fechas viajan como `YYYY-MM-DD` (formato `LocalDate` del backend).
 */
export interface SucursalCierresExcepcionalesDTO {
  readonly fechas: readonly string[];
}
