import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { EMPTY, Subject, catchError, interval, merge, of, switchMap } from 'rxjs';

import type { ConversacionResumenChat } from '../models/chat';
import { authService } from './auth-service';
import { chatService } from './chat-service';

/**
 * Contador global de mensajes no leídos del chat (US-CHAT-05).
 *
 * La burbuja se actualiza desde las conversaciones, también con el widget cerrado.
 */
@Injectable({ providedIn: 'root' })
export class chatNoLeidosService {
  private readonly api = inject(chatService);
  private readonly auth = inject(authService);
  private readonly actualizar = new Subject<void>();

  private readonly totalInterno = signal(0);

  readonly total = this.totalInterno.asReadonly();
  readonly hayNoLeidos = computed(() => this.total() > 0);

  constructor() {
    effect((onCleanup) => {
      if (!this.auth.autenticado()) {
        this.totalInterno.set(0);
        return;
      }
      const consulta = merge(of(undefined), this.actualizar, interval(30_000)).pipe(
        switchMap(() => this.api.listar().pipe(catchError(() => EMPTY))),
      ).subscribe((lista) => this.desdeLista(lista));
      onCleanup(() => consulta.unsubscribe());
    });
  }

  /** Sincroniza el total con un listado ya cargado, evitando una request extra. */
  desdeLista(lista: readonly ConversacionResumenChat[]): void {
    this.totalInterno.set(
      lista.reduce((total, conversacion) => total + (conversacion.noLeidos ?? 0), 0),
    );
  }

  /** Tras marcar un hilo como leído se recalcula para reflejar el nuevo estado. */
  marcarLeido(): void {
    this.actualizar.next();
  }
}
