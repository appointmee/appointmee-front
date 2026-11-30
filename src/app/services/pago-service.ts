import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import type { PagoDetalle } from '../models/pago';
import { backendService } from './backend-service';

@Injectable({ providedIn: 'root' })
export class pagoService {
  private http = inject(HttpClient);
  private api = inject(backendService);

  /**
   * Solicita al backend la creación de la preferencia de pago de Mercado Pago
   * para un turno ya registrado. Devuelve la URL (init_point) a abrir.
   */
  crearPreferencia(turnoId: number): Observable<string> {
    return this.http.post(`${this.api.baseUrl}/pagos/${turnoId}`, null, {
      context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true),
      responseType: 'text',
    });
  }

  /** Pagos visibles para el usuario autenticado (cliente, sucursal o administrador). */
  listarMios(): Observable<PagoDetalle[]> {
    return this.http.get<PagoDetalle[]>(`${this.api.baseUrl}/pagos/mios`, {
      context: this.contextoSinAvisoGlobal(),
    });
  }

  /** Detalle financiero: paymentState y settlementState son independientes. */
  detalle(pagoId: number): Observable<PagoDetalle> {
    return this.http.get<PagoDetalle>(`${this.api.baseUrl}/pagos/${pagoId}`, {
      context: this.contextoSinAvisoGlobal(),
    });
  }

  liquidar(pagoId: number, reason: string): Observable<PagoDetalle> {
    return this.http.post<PagoDetalle>(
      `${this.api.baseUrl}/pagos/${pagoId}/payout`,
      { reason },
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  reembolsar(pagoId: number, amount: number | string, reason: string): Observable<PagoDetalle> {
    return this.http.post<PagoDetalle>(
      `${this.api.baseUrl}/pagos/${pagoId}/refund`,
      { amount, reason },
      { context: this.contextoSinAvisoGlobal() },
    );
  }

  private contextoSinAvisoGlobal(): HttpContext {
    return new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true);
  }
}