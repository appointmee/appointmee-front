import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import type {
  AccesoChatTurno,
  ConversacionDetalleChat,
  ConversacionResumenChat,
  MensajeChat,
} from '../models/chat';
import type { PaginaDTO } from '../models/paginacion';
import { backendService } from './backend-service';

/** Endpoints REST del chat. Los errores se resuelven inline en la vista. */
@Injectable({ providedIn: 'root' })
export class chatService {
  private readonly api = inject(backendService);
  private readonly http = inject(HttpClient);

  listar(pagina = 0): Observable<PaginaDTO<ConversacionResumenChat>> {
    return this.http.get<PaginaDTO<ConversacionResumenChat>>(
      `${this.api.baseUrl}/conversaciones`,
      { params: { pagina: String(pagina) }, context: this.contextoSinAvisoGlobal() },
    );
  }

  contarNoLeidos(): Observable<number> {
    return this.http.get<number>(
      `${this.api.baseUrl}/conversaciones/no-leidos`,
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  obtenerResumen(conversacionId: number): Observable<ConversacionResumenChat> {
    return this.http.get<ConversacionResumenChat>(
      `${this.api.baseUrl}/conversaciones/${conversacionId}/resumen`,
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  obtener(conversacionId: number): Observable<ConversacionDetalleChat> {
    return this.http.get<ConversacionDetalleChat>(
      `${this.api.baseUrl}/conversaciones/${conversacionId}`,
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  /** Sin `afterId` el backend devuelve los últimos mensajes; con él, solo lo nuevo. */
  listarMensajes(conversacionId: number, afterId?: number, size = 100): Observable<MensajeChat[]> {
    const params: Record<string, string> = { size: String(size) };
    if (afterId !== undefined) params['afterId'] = String(afterId);

    return this.http.get<MensajeChat[]>(
      `${this.api.baseUrl}/conversaciones/${conversacionId}/mensajes`,
      { params, context: this.contextoSinAvisoGlobal() },
    );
  }

  /**
   * Crea o reutiliza la conversación del turno. El backend valida la pertenencia y
   * es idempotente: varios clics sobre “Ir al chat” no generan dos chats.
   */
  crear(turnoId: number): Observable<ConversacionDetalleChat> {
    return this.http.post<ConversacionDetalleChat>(
      `${this.api.baseUrl}/conversaciones`,
      { turnoId },
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  /**
   * Acceso al chat desde el detalle de un turno. El backend valida que el usuario
   * sea el cliente solicitante o el empleado asignado y que exista conversación.
   */
  accesoDesdeTurno(turnoId: number): Observable<AccesoChatTurno> {
    return this.http.get<AccesoChatTurno>(
      `${this.api.baseUrl}/conversaciones/turno/${turnoId}/acceso`,
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  marcarLeido(conversacionId: number): Observable<unknown> {
    return this.http.patch(
      `${this.api.baseUrl}/conversaciones/${conversacionId}/leido`,
      {},
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  private contextoSinAvisoGlobal(): HttpContext {
    return new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true);
  }
}
