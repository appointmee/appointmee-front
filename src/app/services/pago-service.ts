import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import type { PagoDetalleDTO } from '../models/pago';
import { backendService } from './backend-service';

@Injectable({ providedIn: 'root' })
export class pagoService {
  private http = inject(HttpClient);
  private api = inject(backendService);

  /**
   * Solicita al backend la creación de la preferencia de pago de Mercado Pago
   * para un turno ya registrado. Devuelve la URL (init_point) a abrir.
   * El redirect lo hace la vista con `window.open`: no se modifica la CSP.
   */
  crearPreferencia(turnoId: number): Observable<string> {
    return this.http.post(`${this.api.baseUrl}/pagos/${turnoId}`, null, {
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      responseType: 'text',
    });
  }

  /** Pagos visibles para el usuario autenticado (cliente, sucursal o administrador). */
  listarMios(): Observable<PagoDetalleDTO[]> {
    return this.http.get<PagoDetalleDTO[]>(`${this.api.baseUrl}/pagos/mios`, {
      context: this.contextoSinAvisoGlobal(),
    });
  }

  /**
   * Consulta del estado financiero: `paymentState` y `settlementState` son
   * independientes del `EstadoTurno` y se leen siempre del backend.
   */
  consultarEstado(pagoId: number): Observable<PagoDetalleDTO> {
    return this.http.get<PagoDetalleDTO>(`${this.api.baseUrl}/pagos/${pagoId}`, {
      context: this.contextoSinAvisoGlobal(),
    });
  }

  /**
   * Reintento manual de la consulta de estado tras un error inline. Usa el mismo
   * endpoint idempotente de lectura y mantiene el contexto (`SIN_MANEJO_GLOBAL_DE_ERRORES`)
   * para que la vista pueda mostrar el error sin redirigir a `/error`.
   */
  reintentarEstado(pagoId: number): Observable<PagoDetalleDTO> {
    return this.consultarEstado(pagoId);
  }

  /**
   * Busca el cobro asociado a un turno. El checkout devuelve el `init_point`, no el ID
   * del pago, así que la vista de resultado correlaciona por `turnoId`.
   */
  estadoPorTurno(turnoId: number): Observable<PagoDetalleDTO | null> {
    return this.listarMios().pipe(
      map((pagos) => pagos.find((pago) => pago.turnoId === turnoId) ?? null),
    );
  }

  /** Alias utilizado por las vistas que piden el detalle financiero de un pago. */
  detalle(pagoId: number): Observable<PagoDetalleDTO> {
    return this.consultarEstado(pagoId);
  }

  liquidar(pagoId: number, reason: string): Observable<PagoDetalleDTO> {
    return this.http.post<PagoDetalleDTO>(
      `${this.api.baseUrl}/pagos/${pagoId}/payout`,
      { reason },
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  reembolsar(pagoId: number, amount: number | string, reason: string): Observable<PagoDetalleDTO> {
    return this.http.post<PagoDetalleDTO>(
      `${this.api.baseUrl}/pagos/${pagoId}/refund`,
      { amount, reason },
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  private contextoSinAvisoGlobal(): HttpContext {
    return new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true);
  }
}
