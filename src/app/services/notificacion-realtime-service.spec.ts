import { signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Client, type StompConfig } from '@stomp/stompjs';
import { of } from 'rxjs';

import { authService } from './auth-service';
import { destinoNotificaciones, notificacionRealtimeService } from './notificacion-realtime-service';
import { notificacionesCambiosService } from './notificaciones-cambios-service';

const mocks = vi.hoisted(() => ({
  activate: vi.fn(),
  deactivate: vi.fn(),
  subscribe: vi.fn(),
  onConnect: null as null | (() => void),
}));

vi.mock('@stomp/stompjs', () => ({
  Client: vi.fn().mockImplementation(function (config: { onConnect: () => void }) {
    mocks.onConnect = config.onConnect;
    return {
      activate: mocks.activate,
      deactivate: mocks.deactivate,
      subscribe: mocks.subscribe,
      connected: true,
    };
  }),
}));

describe('notificacionRealtimeService (STOMP)', () => {
  const perfil = signal<{ email: string } | null>(null);
  let servicio: notificacionRealtimeService;
  let cambios: notificacionesCambiosService;

  beforeEach(() => {
    // Otras suites usan `vi.resetAllMocks()` y, como Vitest comparte el
    // contexto entre archivos, reinstallamos la implementación del cliente
    // STOMP antes de cada prueba para no depender del orden de ejecución.
    vi.clearAllMocks();
    vi.mocked(Client).mockImplementation(function (this: Client, config?: StompConfig) {
      mocks.onConnect = (config?.onConnect as (() => void) | undefined) ?? null;
      return {
        activate: mocks.activate,
        deactivate: mocks.deactivate,
        subscribe: mocks.subscribe,
        connected: true,
      } as unknown as Client;
    } as (this: Client, config?: StompConfig) => void);
    mocks.onConnect = null;
    perfil.set(null);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HttpClient,
          useValue: { get: vi.fn().mockReturnValue(of({})) },
        },
        {
          provide: authService,
          useValue: { getAccessToken: () => 'token', perfil },
        },
      ],
    });
    servicio = TestBed.inject(notificacionRealtimeService);
    cambios = TestBed.inject(notificacionesCambiosService);
  });

  it('usa el canal privado resuelto por el usuario autenticado', () => {
    expect(destinoNotificaciones(' Gonza@Example.com ')).toBe(
      '/user/queue/notificaciones',
    );
  });

  it('no conecta sin sesión autenticada', () => {
    servicio.conectar();

    expect(Client).not.toHaveBeenCalled();
    expect(servicio.conectado()).toBe(false);
  });

  it('avisa a las vistas cuando llega una notificación por STOMP', () => {
    perfil.set({ email: 'gonza@example.com' });
    const version = cambios.version();

    servicio.conectar();
    mocks.onConnect?.();
    const versionTrasSincronizar = cambios.version();

    expect(mocks.activate).toHaveBeenCalledOnce();
    expect(mocks.subscribe).toHaveBeenCalledWith(
      '/user/queue/notificaciones',
      expect.any(Function),
    );

    const recibir = mocks.subscribe.mock.calls[0][1] as (frame: { body: string }) => void;
    recibir({
      body: JSON.stringify({
        id: 1,
        tipo: 'RESERVA',
        titulo: 'Turno confirmado',
        mensaje: 'Tu turno fue confirmado.',
        fecha: null,
        leida: false,
      }),
    });

    expect(cambios.version()).toBe(versionTrasSincronizar + 1);
    expect(servicio.ultima()?.titulo).toBe('Turno confirmado');
  });

  it('ignora frames malformados sin romper la suscripción', () => {
    perfil.set({ email: 'gonza@example.com' });
    const version = cambios.version();

    servicio.conectar();
    mocks.onConnect?.();
    const versionTrasSincronizar = cambios.version();
    const recibir = mocks.subscribe.mock.calls[0][1] as (frame: { body: string }) => void;
    recibir({ body: 'no-es-json' });

    expect(cambios.version()).toBe(versionTrasSincronizar);
    expect(servicio.ultima()).toBeNull();
  });
});
