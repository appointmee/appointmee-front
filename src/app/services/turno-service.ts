import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import {
  AgendaSucursalDiaDTO,
  DisponibilidadDTO,
  EstadoTurno,
  FiltroEmpleadosAgenda,
  TurnoAgendaDTO,
  TurnoClienteDetalleDTO,
  TurnoCrearDTO,
  TurnoEmpleadorDetalleDTO,
  TurnoMiniDTO,
  PaginaTurnosDTO,
} from '../models/turno';
import { backendService } from './backend-service';

@Injectable({ providedIn: 'root' })
/**
 * turnoService: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class turnoService {
  private http = inject(HttpClient);
  private api = inject(backendService);

  disponibilidad(empleadoId: number, servicioId: number): Observable<DisponibilidadDTO[]> {
    return this.http.get<DisponibilidadDTO[]>(
      `${this.api.baseUrl}/turnos/disponibilidad/empleado/${empleadoId}/servicio/${servicioId}`,
      { context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true) },
    );
  }

  registrar(turno: TurnoCrearDTO): Observable<string> {
    return this.http.post(`${this.api.baseUrl}/turnos/registrar`, turno, {
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      responseType: 'text',
    });
  }

  propios(): Observable<TurnoMiniDTO[]> {
    return this.http.get<TurnoMiniDTO[]>(`${this.api.baseUrl}/turnos/propios`, {
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
    });
  }

  propiosPaginado(page: number, estadoTurno?: EstadoTurno | null): Observable<PaginaTurnosDTO> {
    const params: Record<string, string> = { page: String(page) };
    if (estadoTurno) params['estadoTurno'] = estadoTurno;
    return this.http.get<PaginaTurnosDTO>(`${this.api.baseUrl}/turnos/propios/paginado`, {
      params,
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
    });
  }

  detallePropio(turnoId: number): Observable<TurnoClienteDetalleDTO> {
    return this.http.get<TurnoClienteDetalleDTO>(
      `${this.api.baseUrl}/turnos/propios/detalles/${turnoId}`,
      { context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true) },
    );
  }

  turnosDeSucursal(sucursalId: number, estadoTurno: EstadoTurno): Observable<TurnoMiniDTO[]> {
    return this.http.get<TurnoMiniDTO[]>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}`,
      {
        params: { estadoTurno },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  turnosDeSucursalPaginados(sucursalId: number, estadoTurno: EstadoTurno, page: number): Observable<PaginaTurnosDTO> {
    return this.http.get<PaginaTurnosDTO>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/paginado`,
      {
        params: { estadoTurno, page: String(page) },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  turnosAsignadosDeSucursal(sucursalId: number, estadoTurno: EstadoTurno): Observable<TurnoMiniDTO[]> {
    return this.http.get<TurnoMiniDTO[]>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/propios`,
      {
        params: { estadoTurno },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  turnosAsignadosDeSucursalPaginados(sucursalId: number, estadoTurno: EstadoTurno, page: number): Observable<PaginaTurnosDTO> {
    return this.http.get<PaginaTurnosDTO>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/propios/paginado`,
      {
        params: { estadoTurno, page: String(page) },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  detalleDeSucursal(turnoId: number): Observable<TurnoEmpleadorDetalleDTO> {
    return this.http.get<TurnoEmpleadorDetalleDTO>(
      `${this.api.baseUrl}/turnos/de-sucursal/detalles/${turnoId}`,
      { context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true) },
    );
  }

  finalizarTurno(turnoId: number): Observable<string> {
    return this.http.patch(`${this.api.baseUrl}/turnos/finalizar/${turnoId}`, null, {
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      responseType: 'text',
    });
  }

  cancelarTurno(turnoId: number): Observable<string> {
    return this.http.delete(`${this.api.baseUrl}/turnos/cancelar/${turnoId}`, {
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      responseType: 'text',
    });
  }

  confirmarPagoEnLocal(turnoId: number): Observable<string> {
    return this.http.post(
      `${this.api.baseUrl}/turnos/${turnoId}/confirmar-pago-local`,
      null,
      {
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
        responseType: 'text',
      },
    );
  }

  agendaPropiaDia(fecha: string, estadoTurno: EstadoTurno): Observable<TurnoAgendaDTO[]> {
    return this.http.get<TurnoAgendaDTO[]>(`${this.api.baseUrl}/turnos/propios/agenda-dia`, {
      params: { fecha, estadoTurno },
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
    });
  }

  agendaPropiaDias(desde: string, hasta: string, estadoTurno: EstadoTurno): Observable<string[]> {
    return this.http.get<string[]>(`${this.api.baseUrl}/turnos/propios/agenda-dias`, {
      params: { desde, hasta, estadoTurno },
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
    });
  }

  agendaAsignadosDia(sucursalId: number, fecha: string, estadoTurno: EstadoTurno): Observable<TurnoAgendaDTO[]> {
    return this.http.get<TurnoAgendaDTO[]>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/propios/agenda-dia`,
      {
        params: { fecha, estadoTurno },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  agendaAsignadosDias(sucursalId: number, desde: string, hasta: string, estadoTurno: EstadoTurno): Observable<string[]> {
    return this.http.get<string[]>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/propios/agenda-dias`,
      {
        params: { desde, hasta, estadoTurno },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  agendaSucursalDia(sucursalId: number, fecha: string, estadoTurno: EstadoTurno): Observable<TurnoAgendaDTO[]> {
    return this.http.get<TurnoAgendaDTO[]>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/agenda-dia`,
      {
        params: { fecha, estadoTurno },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  agendaSucursalDias(
    sucursalId: number,
    desde: string,
    hasta: string,
    estadoTurno: EstadoTurno,
    empleados: FiltroEmpleadosAgenda = 'ACTUALES',
  ): Observable<string[]> {
    return this.http.get<string[]>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/agenda-dias`,
      {
        params: { desde, hasta, estadoTurno, empleados },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }

  agendaSucursalDiaEmpleados(
    sucursalId: number,
    fecha: string,
    estadoTurno: EstadoTurno,
    empleados: FiltroEmpleadosAgenda = 'ACTUALES',
  ): Observable<AgendaSucursalDiaDTO> {
    return this.http.get<AgendaSucursalDiaDTO>(
      `${this.api.baseUrl}/turnos/de-sucursal/${sucursalId}/agenda-dia-empleados`,
      {
        params: { fecha, estadoTurno, empleados },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      },
    );
  }
}
