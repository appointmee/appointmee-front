import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { computed, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import type {
  ConversacionDetalleChat,
  ConversacionResumenChat,
  MensajeChat,
} from '../../models/chat';
import { authService } from '../../services/auth-service';
import { chatNoLeidosService } from '../../services/chat-no-leidos-service';
import { chatRealtimeService } from '../../services/chat-realtime-service';
import { chatWidgetService } from '../../services/chat-widget-service';

import { Chat } from './chat';

const CONVERSACIONES: ConversacionResumenChat[] = [
  {
    id: 50,
    sucursalId: 7,
    sucursalNombre: 'Sucursal Centro',
    sucursalFotoPerfil: 'https://res.cloudinary.com/appointmee/sucursal.webp',
    turnoId: 12,
    fechaCreacion: '2026-11-20T09:00:00',
    ultimoMensaje: 'Nos vemos mañana',
    ultimoMensajeFecha: '2026-11-24T18:30:00',
    noLeidos: 2,
    interlocutor: 'Ana Pérez',
    rol: 'CLIENTE',
    servicioNombre: 'Corte de cabello',
    clienteNombre: 'Gonzalo López',
    clienteId: 1,
    profesionalNombre: 'Ana Pérez',
    profesionalId: 2,
  },
  {
    id: 51,
    sucursalId: 9,
    sucursalNombre: 'Sucursal Norte',
    turnoId: 13,
    fechaCreacion: '2026-11-21T09:00:00',
    ultimoMensaje: null,
    ultimoMensajeFecha: null,
    noLeidos: 0,
    interlocutor: 'Luis Gómez',
    rol: 'EMPLEADO',
    servicioNombre: null,
    clienteNombre: 'María Ruiz',
    profesionalNombre: 'Luis Gómez',
  },
];

const DETALLE: ConversacionDetalleChat = {
  id: 50,
  sucursalId: 7,
  sucursalNombre: 'Sucursal Centro',
  turnoId: 12,
  sucursalFotoPerfil: 'https://res.cloudinary.com/appointmee/sucursal.webp',
  fechaCreacion: '2026-11-20T09:00:00',
  participantes: [
    { usuarioId: 1, nombre: 'Gonzalo', apellido: 'López', rol: 'CLIENTE' },
    { usuarioId: 2, nombre: 'Ana', apellido: 'Pérez', rol: 'EMPLEADO' },
  ],
};

function mensaje(
  id: number,
  overrides: Partial<MensajeChat> = {},
): MensajeChat {
  return {
    id,
    conversacionId: 50,
    autorId: 2,
    autorNombre: 'Ana Pérez',
    contenido: `Mensaje ${id}`,
    fechaCreacion: '2026-11-24T18:00:00',
    estadoEntrega: 'ENVIADO',
    clienteMensajeId: `uuid-${id}`,
    ...overrides,
  };
}

const HISTORIAL: MensajeChat[] = [
  mensaje(1),
  mensaje(2, { autorId: 1, autorNombre: 'Gonzalo López', estadoEntrega: 'ENTREGADO' }),
  mensaje(3, { estadoEntrega: 'LEIDO' }),
];

type RealtimeStub = {
  mensajes: WritableSignal<MensajeChat[]>;
  conectado: WritableSignal<boolean>;
  conectar: ReturnType<typeof vi.fn>;
  desconectar: ReturnType<typeof vi.fn>;
  enviar: ReturnType<typeof vi.fn>;
};

describe('Chat (US-CHAT-04)', () => {
  let fixture: ComponentFixture<Chat>;
  let backend: HttpTestingController;
  let html: HTMLElement;
  let realtime: RealtimeStub;
  let perfil: WritableSignal<{ id: number }>;

  beforeEach(async () => {
    perfil = signal({ id: 1 });
    realtime = {
      mensajes: signal<MensajeChat[]>([]),
      conectado: signal(true),
      conectar: vi.fn(),
      desconectar: vi.fn(),
      enviar: vi.fn(() => true),
    };

    await TestBed.configureTestingModule({
      imports: [Chat],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: authService, useValue: { perfil } },
        { provide: chatRealtimeService, useValue: realtime },
        {
          provide: chatNoLeidosService,
          useValue: {
            total: signal(0),
            hayNoLeidos: computed(() => false),
            marcarLeido: vi.fn(),
            recargar: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Chat);
    html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    backend.verify();
    vi.restoreAllMocks();
  });

  function flushLista(lista: ConversacionResumenChat[] = CONVERSACIONES, total = lista.length, pagina = 0): void {
    backend.expectOne((request) =>
      request.url.endsWith('/conversaciones') && request.params.get('pagina') === String(pagina),
    ).flush({ content: lista, totalElements: total, totalPages: Math.ceil(total / 5), number: pagina, size: 5 });
    fixture.detectChanges();
  }

  function abrirPrimeraConversacion(
    historial: MensajeChat[] = HISTORIAL,
    detalle: ConversacionDetalleChat = DETALLE,
  ): void {
    const boton = html.querySelector<HTMLButtonElement>('button.conversacion');
    expect(boton).toBeTruthy();
    boton!.click();
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush(detalle);
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush(historial);
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50/leido'))
      .flush({});
    fixture.detectChanges();
  }

  function escribir(texto: string): void {
    const textarea = html.querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = texto;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function enviar(): void {
    html.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('muestra el local, el servicio, el cliente, el profesional y los no leídos', () => {
    expect(html.querySelector('[aria-busy="true"]')).toBeTruthy();

    flushLista();

    const botones = Array.from(html.querySelectorAll<HTMLButtonElement>('button.conversacion'));
    expect(botones).toHaveLength(2);
    expect(botones[0]!.textContent).toContain('Sucursal Centro · Corte de cabello');
    expect(botones[0]!.textContent).toContain('Cliente: Tú · Profesional: Ana Pérez');
    expect(botones[0]!.textContent).toContain('Nos vemos mañana');
    expect(botones[0]!.querySelector('.conversacion__no-leidos')?.textContent).toContain('2');
    expect(botones[0]!.getAttribute('aria-label')).toContain('2 mensajes no leídos');
    expect(botones[0]!.getAttribute('aria-label')).toContain('Profesional: Ana Pérez');
    expect(botones[0]!.querySelector('.conversacion__foto')?.getAttribute('src')).toBe(CONVERSACIONES[0]!.sucursalFotoPerfil);
    expect(botones[0]!.querySelector('time')?.textContent?.trim()).toBe('24/11/2026');
    expect(botones[1]!.textContent).toContain('Sucursal Norte · Reserva #13');
    expect(botones[1]!.textContent).toContain('Profesional: Luis Gómez');
    expect(botones[1]!.textContent).toContain('Sin mensajes');
    expect(botones[1]!.querySelector('.conversacion__foto')?.getAttribute('src')).toBe('abeja-icono.svg');
    expect(botones[1]!.querySelector('time')?.textContent?.trim()).toBe('21/11/2026');
  });

  it('identifica al profesional por su ID y muestra solo los participantes', () => {
    perfil.set({ id: 2 });
    flushLista();

    const boton = html.querySelector<HTMLButtonElement>('button.conversacion')!;
    expect(boton.textContent).toContain('Cliente: Gonzalo López · Profesional: Tú');
    expect(boton.textContent).not.toContain('Con Ana Pérez');
    expect(boton.getAttribute('aria-label')).toContain('Profesional: Tú');
  });

  it('usa la abeja si falla la carga de la foto del listado', () => {
    flushLista();
    const foto = html.querySelector<HTMLImageElement>('.conversacion__foto')!;
    foto.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(foto.getAttribute('src')).toBe('abeja-icono.svg');
  });

  it('muestra "Consulta general" cuando la conversación no tiene turno', () => {
    flushLista([
      {
        ...CONVERSACIONES[0]!,
        id: 52,
        turnoId: null,
        servicioNombre: null,
        clienteNombre: null,
        profesionalNombre: null,
        sucursalNombre: 'Sucursal Oeste',
      },
    ]);

    const boton = html.querySelector<HTMLButtonElement>('button.conversacion')!;
    expect(boton.textContent).toContain('Sucursal Oeste · Consulta general');
    expect(boton.textContent).not.toContain('Con Ana Pérez');
    expect(boton.textContent).not.toContain('Cliente:');
  });

  it('muestra el estado vacío cuando no hay conversaciones', () => {
    flushLista([]);

    expect(html.textContent).toContain('Todavía no tenés conversaciones');
    expect(html.querySelector('[role="status"]')).toBeTruthy();
  });

  it('explica que la conversación venció cuando el backend responde 403', () => {
    backend.expectOne((request) => request.url.endsWith('/conversaciones')).flush(
      { message: 'boom' },
      { status: 403, statusText: 'Forbidden' },
    );
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'ya no está disponible',
    );
    expect(html.textContent).not.toContain('3 días');
    expect(html.textContent).not.toContain('boom');
  });

  it('muestra el error inline de la lista y reintenta conservando el contexto', () => {
    backend.expectOne((request) => request.url.endsWith('/conversaciones')).flush(
      { message: 'boom' },
      { status: 500, statusText: 'Server Error' },
    );
    fixture.detectChanges();

    const alerta = html.querySelector<HTMLElement>('[role="alert"]')!;
    expect(alerta.textContent).toContain('No pudimos cargar tus conversaciones');
    expect(alerta.textContent).not.toContain('boom');

    const reintentar = alerta.querySelector<HTMLButtonElement>('button')!;
    reintentar.click();
    flushLista();

    expect(html.querySelectorAll('button.conversacion')).toHaveLength(2);
  });

  it('abre una conversación, muestra el historial y la marca como leída', () => {
    flushLista();
    abrirPrimeraConversacion();

    expect(realtime.desconectar).toHaveBeenCalled();
    expect(realtime.conectar).toHaveBeenCalledWith(50, 3);
    expect(html.querySelectorAll('li.mensaje')).toHaveLength(3);
    expect(html.querySelector('.conversacion--activa')).toBeTruthy();
    expect(
      html.querySelector('button.conversacion')?.getAttribute('aria-current'),
    ).toBe('true');
    expect(html.querySelector('#hilo-titulo')?.textContent).toBe('Sucursal Centro');
    expect(html.querySelector('.hilo__titulo p')?.textContent).toBe('Servicio - Corte de cabello');
    expect(Array.from(html.querySelectorAll('.hilo__participantes dd'), (dato) => dato.textContent))
      .toEqual(['Tú', 'Ana Pérez']);
    expect(html.querySelector('.hilo__foto')?.getAttribute('src')).toBe(DETALLE.sucursalFotoPerfil);
  });

  it.each([0, 1, 5, 6, 12])('muestra el total y navega las páginas para %i conversaciones', (total) => {
    const lista = Array.from({ length: total }, (_, i) => ({ ...CONVERSACIONES[0]!, id: i + 1 }));
    const paginas = Math.max(1, Math.ceil(total / 5));
    const anterior = () => html.querySelector<HTMLButtonElement>('.ds-pagination__prev')!;
    const siguiente = () => html.querySelector<HTMLButtonElement>('.ds-pagination__next')!;
    const verificar = (pagina: number) => {
      expect(html.querySelector('.conversaciones__contador')?.textContent?.trim()).toBe(String(total));
      expect(html.querySelector('ds-pagination')?.textContent).toContain(`Página ${pagina + 1} de ${paginas}`);
      expect(html.querySelectorAll('button.conversacion')).toHaveLength(Math.min(5, total - pagina * 5));
      expect(anterior().disabled).toBe(pagina === 0);
      expect(siguiente().disabled).toBe(pagina + 1 === paginas);
    };

    flushLista(lista.slice(0, 5), total);
    verificar(0);
    for (let pagina = 1; pagina < paginas; pagina++) {
      siguiente().click();
      fixture.detectChanges();
      flushLista(lista.slice(pagina * 5, pagina * 5 + 5), total, pagina);
      verificar(pagina);
    }
    for (let pagina = paginas - 2; pagina >= 0; pagina--) {
      anterior().click();
      fixture.detectChanges();
      flushLista(lista.slice(pagina * 5, pagina * 5 + 5), total, pagina);
      verificar(pagina);
    }
  });

  it('identifica al profesional por su ID aunque el rol del resumen sea CLIENTE', () => {
    perfil.set({ id: 2 });
    flushLista();
    abrirPrimeraConversacion();

    expect(Array.from(html.querySelectorAll('.hilo__participantes dd'), (dato) => dato.textContent))
      .toEqual(['Gonzalo López', 'Tú']);
    expect(html.querySelector('.mensaje--propio .mensaje__autor')?.textContent).toBe('Tú');
    expect(html.querySelector('.mensaje:not(.mensaje--propio) .mensaje__autor')?.textContent)
      .toBe('Gonzalo López');
  });

  it('usa la imagen predeterminada cuando falla la foto de la sucursal', () => {
    flushLista();
    abrirPrimeraConversacion();

    const foto = html.querySelector<HTMLImageElement>('.hilo__foto')!;
    foto.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(foto.getAttribute('src')).toBe('abeja-icono.svg');
  });

  it('solo sigue los mensajes nuevos si el lector está cerca del final del historial', () => {
    flushLista();
    abrirPrimeraConversacion();

    const historial = html.querySelector<HTMLElement>('.hilo__historial')!;
    expect(historial.parentElement?.querySelector(':scope > header')).toBeTruthy();
    expect(historial.parentElement?.querySelector(':scope > form')).toBeTruthy();
    Object.defineProperties(historial, {
      clientHeight: { value: 100 },
      scrollHeight: { get: () => historial.querySelectorAll('.mensaje').length * 100 },
    });

    historial.scrollTop = 20;
    historial.dispatchEvent(new Event('scroll'));
    realtime.mensajes.set([mensaje(4)]);
    fixture.detectChanges();
    expect(historial.querySelectorAll('.mensaje')).toHaveLength(4);
    expect(historial.scrollTop).toBe(20);

    historial.scrollTop = 290;
    historial.dispatchEvent(new Event('scroll'));
    realtime.mensajes.set([mensaje(5)]);
    fixture.detectChanges();
    expect(historial.querySelectorAll('.mensaje')).toHaveLength(5);
    expect(historial.scrollTop).toBe(500);
  });

  it('muestra fecha, autor y estado de entrega con texto, no solo con color', () => {
    flushLista();
    abrirPrimeraConversacion();

    const mensajes = Array.from(html.querySelectorAll<HTMLElement>('li.mensaje'));
    expect(mensajes[0]!.textContent).toContain('Ana Pérez');
    expect(mensajes[0]!.textContent).toContain('Enviado');
    expect(mensajes[1]!.textContent).toContain('Entregado');
    expect(mensajes[1]!.querySelector('.mensaje__autor')?.textContent).toBe('Tú');
    expect(mensajes[2]!.textContent).toContain('Leído');
    const fecha = mensajes[0]!.querySelector('.mensaje__meta time');
    expect(fecha?.textContent?.trim()).toBe('24/11/2026 18:00');
    expect(fecha?.getAttribute('datetime')).toBe(
      '2026-11-24T18:00:00',
    );
  });

  it('valida el campo vacío, muestra el error y mueve el foco al textarea', () => {
    flushLista();
    abrirPrimeraConversacion();

    enviar();

    const error = html.querySelector<HTMLElement>('#chat-mensaje-error');
    expect(error?.textContent).toContain('Escribí un mensaje');
    expect(html.querySelector('textarea')?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(html.querySelector('textarea'));
    expect(realtime.enviar).not.toHaveBeenCalled();
  });

  it('envía con Enter, respeta Shift + Enter y evita envíos durante la composición o repetición', () => {
    flushLista();
    abrirPrimeraConversacion();
    escribir('Hola\n¿Cómo estás?');

    const textarea = html.querySelector('textarea')!;
    for (const opciones of [{ shiftKey: true }, { isComposing: true }, { repeat: true }]) {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...opciones }));
    }
    expect(realtime.enviar).not.toHaveBeenCalled();

    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    textarea.dispatchEvent(enter);
    fixture.detectChanges();
    expect(enter.defaultPrevented).toBe(true);
    expect(realtime.enviar).toHaveBeenCalledExactlyOnceWith('Hola\n¿Cómo estás?');

    const shiftEnter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, shiftKey: true });
    textarea.dispatchEvent(shiftEnter);
    expect(shiftEnter.defaultPrevented).toBe(false);
  });

  it('deshabilita el botón y rechaza Enter mientras STOMP no está conectado', () => {
    flushLista();
    abrirPrimeraConversacion();
    realtime.conectado.set(false);
    escribir('Hola');

    expect(html.querySelector<HTMLButtonElement>('.hilo__enviar')?.disabled).toBe(true);
    html.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    fixture.detectChanges();
    expect(realtime.enviar).not.toHaveBeenCalled();
    expect(html.textContent).toContain('Todavía no estamos conectados');
  });

  it('bloquea envíos duplicados y los habilita cuando llega el eco del backend', () => {
    flushLista();
    abrirPrimeraConversacion();

    escribir('¿Seguimos mañana?');
    enviar();
    expect(realtime.enviar).toHaveBeenCalledTimes(1);
    expect(realtime.enviar).toHaveBeenCalledWith('¿Seguimos mañana?');

    escribir('¿Seguimos mañana?');
    enviar();
    expect(realtime.enviar).toHaveBeenCalledTimes(1);

    realtime.mensajes.set([...HISTORIAL, mensaje(4, { contenido: '¿Seguimos mañana?' })]);
    fixture.detectChanges();

    escribir('Gracias');
    enviar();
    expect(realtime.enviar).toHaveBeenCalledTimes(2);
  });

  it('muestra un error inline si la publicación falla', () => {
    realtime.enviar.mockReturnValue(false);
    flushLista();
    abrirPrimeraConversacion();

    escribir('Hola');
    enviar();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain('No se pudo enviar');
  });

  it('no envía sin conexión y avisa inline', () => {
    const original = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    try {
      flushLista();
      abrirPrimeraConversacion();

      escribir('Hola');
      enviar();

      expect(realtime.enviar).not.toHaveBeenCalled();
      expect(html.textContent).toContain('Sin conexión');
    } finally {
      if (original) Object.defineProperty(navigator, 'onLine', original);
      else delete (navigator as { onLine?: boolean }).onLine;
    }
  });

  it('muestra error de historial con reintento que recupera detalle e historial', () => {
    flushLista();
    const boton = html.querySelector<HTMLButtonElement>('button.conversacion')!;
    boton.click();
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush(DETALLE);
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(html.textContent).toContain('No pudimos cargar el historial');

    const reintentar = Array.from(html.querySelectorAll<HTMLButtonElement>('button')).find(
      (elemento) => elemento.textContent?.trim() === 'Reintentar',
    )!;
    reintentar.click();

    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush(DETALLE);
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush(HISTORIAL);
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50/leido'))
      .flush({});
    fixture.detectChanges();

    expect(html.querySelectorAll('li.mensaje')).toHaveLength(3);
    expect(realtime.conectar).toHaveBeenCalledWith(50, 3);
    expect(html.textContent).not.toContain('No pudimos cargar el historial');
  });

  it('muestra el error de detalle con reintento y bloquea el doble clic', () => {
    flushLista();
    html.querySelector<HTMLButtonElement>('button.conversacion')!.click();
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush(HISTORIAL);
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50/leido'))
      .flush({});
    fixture.detectChanges();

    const alerta = Array.from(html.querySelectorAll<HTMLElement>('[role="alert"]')).find(
      (elemento) => elemento.textContent?.includes('No pudimos cargar el detalle'),
    )!;
    expect(alerta).toBeTruthy();

    const reintentar = alerta.querySelector<HTMLButtonElement>('button')!;
    reintentar.click();
    reintentar.click();
    fixture.detectChanges();

    expect(html.textContent).not.toContain('No pudimos cargar el detalle');

    // `expectOne` falla si el doble clic generó un segundo par de pedidos.
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush(DETALLE);
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush(HISTORIAL);
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50/leido'))
      .flush({});
    fixture.detectChanges();

    expect(html.textContent).not.toContain('No pudimos cargar el detalle');
  });

  it('mueve el foco al hilo al abrir y lo devuelve al listado al cerrar', () => {
    flushLista();
    const boton = html.querySelector<HTMLButtonElement>('button.conversacion')!;
    boton.focus();
    boton.click();
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush(DETALLE);
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush(HISTORIAL);
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50/leido'))
      .flush({});
    fixture.detectChanges();

    const hilo = html.querySelector<HTMLElement>('section.hilo')!;
    expect(hilo.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(hilo);

    const volver = html.querySelector<HTMLButtonElement>('.hilo__volver')!;
    expect(volver.getAttribute('aria-label')).toBe('Volver al listado de conversaciones');
    volver.focus();
    volver.click();
    fixture.detectChanges();

    expect(realtime.desconectar).toHaveBeenCalledTimes(2);
    expect(html.querySelector('#hilo-titulo')?.textContent).toContain('Elegí una conversación');
    expect(html.querySelectorAll('button.conversacion')).toHaveLength(2);
    expect(document.activeElement).toBe(boton);
  });

  it.each([true, false])('abre la conversación pedida con el ID dentro de la página: %s', (visible) => {
    TestBed.inject(chatWidgetService).abrirConversacion(50);
    if (visible) {
      flushLista();
    } else {
      flushLista([CONVERSACIONES[1]!], 6);
      backend.expectOne((request) => request.url.endsWith('/conversaciones/50/resumen'))
        .flush(CONVERSACIONES[0]);
    }

    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50') && request.method === 'GET')
      .flush(DETALLE);
    backend
      .expectOne((request) => request.url.includes('/conversaciones/50/mensajes'))
      .flush(HISTORIAL);
    backend
      .expectOne((request) => request.url.endsWith('/conversaciones/50/leido'))
      .flush({});
    fixture.detectChanges();

    expect(html.querySelector('#hilo-titulo')?.textContent).toContain('Sucursal Centro');
    expect(TestBed.inject(chatWidgetService).conversacionId()).toBeNull();
  });
});
