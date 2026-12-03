import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import type { ConversacionResumenChat } from '../models/chat';
import { authService } from './auth-service';
import { chatService } from './chat-service';
import { notificacionesCambiosService } from './notificaciones-cambios-service';

/**
 * Contador global de mensajes no leídos del chat (US-CHAT-05).
 *
 * <p>Es la misma señal que usa la burbuja del widget y se recalcula cuando cambia
 * el centro de notificaciones: un mensaje nuevo incrementa ambos contadores y,
 * al abrir la conversación, los dos vuelven a cero.</p>
 */
@Injectable({ providedIn: 'root' })
export class chatNoLeidosService {
  private readonly api = inject(chatService);
  private readonly auth = inject(authService);
  private readonly cambios = inject(notificacionesCambiosService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly totalInterno = signal(0);

  readonly total = this.totalInterno.asReadonly();
  readonly hayNoLeidos = computed(() => this.total() > 0);

  constructor() {
    effect(() => {
      const autenticado = this.auth.autenticado();
      // Cada aviso del centro de notificaciones (incluidos los mensajes nuevos
      // recibidos por STOMP) dispara un recálculo del contador del chat.
      this.cambios.version();
      if (autenticado) this.recargar();
    });
  }

  /** Recalcula el total con la misma fuente que usa la vista del chat. */
  recargar(): void {
    this.api
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => this.desdeLista(lista),
        // El contador es auxiliar: un fallo de red no debe romper la navegación.
        error: () => undefined,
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
    this.recargar();
  }
}
