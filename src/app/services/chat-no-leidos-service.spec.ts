import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type { ConversacionResumenChat } from '../models/chat';
import { authService } from './auth-service';
import { chatNoLeidosService } from './chat-no-leidos-service';
import { notificacionesCambiosService } from './notificaciones-cambios-service';

function conversacion(noLeidos: number): ConversacionResumenChat {
  return {
    id: 50,
    sucursalId: 7,
    sucursalNombre: 'Sucursal Centro',
    turnoId: 12,
    fechaCreacion: null,
    ultimoMensaje: null,
    ultimoMensajeFecha: null,
    noLeidos,
    interlocutor: 'Ana Pérez',
    rol: 'CLIENTE',
  };
}

describe('chatNoLeidosService (US-CHAT-05)', () => {
  let backend: HttpTestingController;
  let autenticado: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    autenticado = signal(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: authService, useValue: { autenticado } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('suma los mensajes no leídos de todas las conversaciones', () => {
    const servicio = TestBed.inject(chatNoLeidosService);
    TestBed.flushEffects();

    backend.expectOne((request) => request.url.endsWith('/conversaciones')).flush([
      conversacion(2),
      conversacion(0),
      conversacion(3),
    ]);

    expect(servicio.total()).toBe(5);
    expect(servicio.hayNoLeidos()).toBe(true);
  });

  it('recalcula cuando llega una notificación nueva al centro', () => {
    const servicio = TestBed.inject(chatNoLeidosService);
    const cambios = TestBed.inject(notificacionesCambiosService);
    TestBed.flushEffects();
    backend.expectOne((request) => request.url.endsWith('/conversaciones')).flush([
      conversacion(1),
    ]);
    expect(servicio.total()).toBe(1);

    cambios.notificarCambio();
    TestBed.flushEffects();
    backend.expectOne((request) => request.url.endsWith('/conversaciones')).flush([
      conversacion(4),
    ]);

    expect(servicio.total()).toBe(4);
  });

  it('no consulta el chat cuando no hay sesión', () => {
    autenticado.set(false);
    const servicio = TestBed.inject(chatNoLeidosService);

    expect(servicio.total()).toBe(0);
    backend.expectNone((request) => request.url.endsWith('/conversaciones'));
  });
});
