import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import type { PaginaNotificacionesDTO } from '../../models/notificacion';
import { authService } from '../../services/auth-service';
import { NotificacionAccionService } from '../../services/notificacion-accion.service';
import { chatWidgetService } from '../../services/chat-widget-service';
import { notificacionService } from '../../services/notificacion-service';
import { notificacionesCambiosService } from '../../services/notificaciones-cambios-service';
import { NotificacionesCentro } from './notificaciones-centro';

@Component({ selector: 'app-destino-prueba', template: '' })
class DestinoPrueba {}

const pagina = (
  contenido: PaginaNotificacionesDTO['contenido'],
  noLeidas = contenido.filter((notificacion) => !notificacion.leida).length,
): PaginaNotificacionesDTO => ({
  contenido,
  pagina: 0,
  tamano: 10,
  totalElementos: contenido.length,
  totalPaginas: 1,
  noLeidas,
});

const sinLeer = {
  id: 1,
  tipo: 'TURNOS' as const,
  destinoTipo: 'TURNO' as const,
  destinoId: 1,
  titulo: 'Nuevo turno',
  mensaje: 'Tenés un turno nuevo.',
  fecha: '2026-11-26T09:00:00',
  leida: false,
};

describe('Centro de notificaciones (US-NOT-03)', () => {
  let roles: readonly string[];
  let listar: ReturnType<
    typeof vi.fn<(
      pagina: number,
      tamano: number,
      tipo?: string,
      lectura?: string,
    ) => Observable<PaginaNotificacionesDTO>>
  >;
  let contar: ReturnType<typeof vi.fn<() => Observable<{ noLeidas: number }>>>;
  let marcarUna: ReturnType<typeof vi.fn<(id: number) => Observable<{ noLeidas: number }>>>;
  let marcarTodas: ReturnType<typeof vi.fn<(tipo?: string) => Observable<{ noLeidas: number }>>>;
  let router: Router;
  let chatWidget: chatWidgetService;

  const servicio = {
    listar: (...args: Parameters<typeof listar>) => listar(...args),
    contarNoLeidas: () => contar(),
    marcarLeida: (id: number) => marcarUna(id),
    marcarTodasLeidas: (...args: Parameters<typeof marcarTodas>) => marcarTodas(...args),
  };

  beforeEach(() => {
    roles = ['CLIENTE'];
    listar = vi.fn(() => of(pagina([])));
    contar = vi.fn(() => of({ noLeidas: 2 }));
    marcarUna = vi.fn(() => of({ noLeidas: 0 }));
    marcarTodas = vi.fn(() => of({ noLeidas: 0 }));

    TestBed.configureTestingModule({
      imports: [NotificacionesCentro],
      providers: [
        provideRouter([
          { path: '', component: DestinoPrueba },
          { path: 'notificaciones', component: DestinoPrueba },
          { path: 'mis-turnos', component: DestinoPrueba },
          { path: 'turnos-asignados', component: DestinoPrueba },
          { path: 'admin', component: DestinoPrueba },
          { path: 'pago/resultado', component: DestinoPrueba },
          { path: 'solicitudes', component: DestinoPrueba },
          { path: 'configuracion', component: DestinoPrueba },
        ]),
        { provide: notificacionService, useValue: servicio },
        {
          provide: authService,
          useValue: {
            autenticado: () => true,
            visitante: () => false,
            restaurando: () => false,
            perfil: signal(null),
            tieneAlgunRol: (...solicitados: string[]) =>
              solicitados.some((rol) => roles.includes(rol)),
          },
        },
      ],
    });

    router = TestBed.inject(Router);
    chatWidget = TestBed.inject(chatWidgetService);
  });

  async function renderizar(): Promise<{ fixture: ComponentFixture<NotificacionesCentro>; boton: HTMLButtonElement }> {
    const fixture = TestBed.createComponent(NotificacionesCentro);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return {
      fixture,
      boton: fixture.nativeElement.querySelector('.notificaciones__campana') as HTMLButtonElement,
    };
  }

  function abrirPanel(fixture: ComponentFixture<NotificacionesCentro>): void {
    (fixture.nativeElement.querySelector('.notificaciones__campana') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  it('muestra el contador de no leídas en la campana con nombre accesible', async () => {
    const { boton } = await renderizar();

    expect(boton.getAttribute('aria-label')).toBe('Notificaciones, 2 sin leer');
    expect(boton.querySelector('.notificaciones__contador')?.textContent).toContain('2');
    expect(contar).toHaveBeenCalledOnce();
  });

  it('pide las últimas 10 y permite abrir el listado completo desde el panel vacío', async () => {
    const { fixture } = await renderizar();
    abrirPanel(fixture);

    expect(listar).toHaveBeenCalledWith(0, 10);
    const verTodas = fixture.nativeElement.querySelector('.panel__ver-todas') as HTMLButtonElement;
    expect(verTodas.textContent?.trim()).toBe('Ver todas las notificaciones');
    verTodas.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/notificaciones');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('abre el panel con estados de carga y muestra fecha y estado de cada notificación', async () => {
    const respuesta = new Subject<PaginaNotificacionesDTO>();
    listar.mockReturnValue(respuesta.asObservable());
    const { fixture, boton } = await renderizar();

    abrirPanel(fixture);

    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[aria-busy="true"] .sr-only')?.textContent,
    ).toContain('Cargando');

    respuesta.next(pagina([{
      id: 7,
      tipo: 'TURNOS',
      titulo: 'Turno confirmado',
      mensaje: 'Tu turno quedó confirmado.',
      fecha: '2026-11-26T10:30:00',
      leida: false,
    }], 3));
    fixture.detectChanges();

    const item = fixture.nativeElement.querySelector('.notificacion') as HTMLButtonElement;
    expect(item).not.toBeNull();
    expect(item.textContent).toContain('Turno confirmado');
    expect(item.textContent).toContain('Tu turno quedó confirmado.');
    expect(item.querySelector('time')?.textContent).toContain('2026');
    expect(item.classList.contains('notificacion--no-leida')).toBe(true);
    expect(item.querySelector('ds-badge')).toBeNull();
    expect(item.querySelector('.notificacion__meta span')).toBeNull();
    expect(item.getAttribute('aria-label')).toContain('sin leer');
    expect(boton.querySelector('.notificaciones__contador')?.textContent).toContain('3');
  });

  it('es accesible por teclado: foco al abrir, Escape cierra y devuelve el foco', async () => {
    const { fixture, boton } = await renderizar();
    abrirPanel(fixture);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(boton.getAttribute('aria-haspopup')).toBe('dialog');
    expect(boton.getAttribute('aria-controls')).toBe('notificaciones-panel');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.panel__cerrar'));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(boton);
  });

  it('marca como leída y abre el detalle del turno sin navegar', async () => {
    listar
      .mockReturnValueOnce(of(pagina([sinLeer], 1)))
      .mockReturnValue(of(pagina([{ ...sinLeer, leida: true }], 0)));
    marcarUna.mockReturnValue(of({ noLeidas: 0 }));
    const { fixture, boton } = await renderizar();
    abrirPanel(fixture);
    await router.navigateByUrl('/');

    (fixture.nativeElement.querySelector('.notificacion') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(marcarUna).toHaveBeenCalledWith(1);
    expect(router.url).toBe('/');
    expect(TestBed.inject(NotificacionAccionService).accion()).toEqual({
      tipo: 'TURNO', turnoId: 1, scrollAResenia: false,
    });
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(boton.getAttribute('aria-label')).toContain('no hay notificaciones sin leer');

    abrirPanel(fixture);
    const reabierta = fixture.nativeElement.querySelector('.notificacion') as HTMLButtonElement;
    expect(reabierta.classList.contains('notificacion--no-leida')).toBe(false);
  });

  it.each([
    ['TURNOS', 'TURNO', { tipo: 'TURNO', turnoId: 41, scrollAResenia: false }],
    ['RESENAS', 'TURNO', { tipo: 'TURNO', turnoId: 41, scrollAResenia: true }],
    ['SOLICITUDES', 'SOLICITUD', { tipo: 'SOLICITUD', solicitudId: 41 }],
    ['SOLICITUDES', 'SOLICITUD_EMPLEADO', { tipo: 'INVITACION', solicitudId: 41 }],
  ] as const)('abre el detalle de %s sin navegar', async (tipo, destinoTipo, accion) => {
    listar.mockReturnValue(of(pagina([{
      ...sinLeer, tipo, destinoTipo, destinoId: 41, leida: true,
    }], 0)));
    const { fixture } = await renderizar();
    await router.navigateByUrl('/');
    abrirPanel(fixture);
    (fixture.nativeElement.querySelector('.notificacion') as HTMLButtonElement).click();
    expect(TestBed.inject(NotificacionAccionService).accion()).toEqual(accion);
    expect(router.url).toBe('/');
  });

  it('no navega ni emite una acción si falta el recurso asociado', async () => {
    roles = ['ADMINISTRADOR'];
    listar.mockReturnValue(of(pagina([{
      id: 4,
      tipo: 'TURNOS',
      titulo: 'Recordatorio',
      mensaje: 'Revisá el turno.',
      fecha: null,
      leida: true,
    }], 0)));
    const { fixture } = await renderizar();
    await router.navigateByUrl('/');
    abrirPanel(fixture);
    (fixture.nativeElement.querySelector('.notificacion') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(TestBed.inject(NotificacionAccionService).accion()).toBeNull();
    expect(router.url).toBe('/');
  });

  it('muestra estado vacío con acción para actualizar', async () => {
    const { fixture } = await renderizar();
    abrirPanel(fixture);

    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'No tenés notificaciones',
    );
    expect(fixture.nativeElement.querySelector('.panel__accion')?.textContent).toContain(
      'Actualizar',
    );
  });

  it('muestra error inline, bloquea el doble clic y permite reintentar', async () => {
    const reintento = new Subject<PaginaNotificacionesDTO>();
    listar
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValue(reintento.asObservable());
    const { fixture } = await renderizar();
    abrirPanel(fixture);

    const alerta = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alerta).not.toBeNull();
    expect(alerta.textContent).toContain('No pudimos cargar tus notificaciones');

    const botonReintentar = alerta.querySelector('.panel__accion') as HTMLButtonElement;
    botonReintentar.click();
    botonReintentar.click();
    fixture.detectChanges();

    expect(listar).toHaveBeenCalledTimes(2);
    expect((fixture.nativeElement.querySelector('.panel__accion') as HTMLButtonElement).disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.panel__accion')?.getAttribute('aria-busy')).toBe('true');

    reintento.next(pagina([]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'No tenés notificaciones',
    );
  });

  it('demo 1: marca una notificación como leída con una acción y actualiza el contador', async () => {
    listar
      .mockReturnValueOnce(of(pagina([sinLeer], 1)))
      .mockReturnValue(of(pagina([{ ...sinLeer, leida: true }], 0)));
    marcarUna.mockReturnValue(of({ noLeidas: 0 }));
    const { fixture, boton } = await renderizar();
    abrirPanel(fixture);

    const botonMarcar = fixture.nativeElement.querySelector('.panel__marcar') as HTMLButtonElement;
    expect(botonMarcar).not.toBeNull();
    expect(botonMarcar.querySelector('svg path')?.getAttribute('d')).toBe('M20 6 9 17l-5-5');
    expect(botonMarcar.textContent?.trim()).toBe('');
    botonMarcar.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(marcarUna).toHaveBeenCalledWith(1);
    expect(boton.getAttribute('aria-label')).toContain('no hay notificaciones sin leer');
    expect(
      fixture.nativeElement.querySelector('.notificacion')?.classList.contains('notificacion--no-leida'),
    ).toBe(false);
    expect(fixture.nativeElement.querySelector('.panel__marcar')).toBeNull();
  });

  it('demo 2: marca todas como leídas con una sola acción', async () => {
    listar
      .mockReturnValueOnce(of(pagina([sinLeer, { ...sinLeer, id: 2 }], 2)))
      .mockReturnValue(of(pagina([
        { ...sinLeer, leida: true },
        { ...sinLeer, id: 2, leida: true },
      ], 0)));
    marcarTodas.mockReturnValue(of({ noLeidas: 0 }));
    const { fixture, boton } = await renderizar();
    abrirPanel(fixture);

    const acciones = fixture.nativeElement.querySelector('.panel__acciones') as HTMLElement;
    expect(acciones.parentElement?.lastElementChild).toBe(acciones);

    const botonTodas = fixture.nativeElement.querySelector('.panel__marcar-todas') as HTMLButtonElement;
    botonTodas.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(marcarTodas).toHaveBeenCalledWith();
    expect(boton.getAttribute('aria-label')).toContain('no hay notificaciones sin leer');
    expect(fixture.nativeElement.querySelector('.panel__marcar')).toBeNull();
  });

  it('no muestra los filtros en el panel: viven sólo en /notificaciones', async () => {
    const { fixture } = await renderizar();
    abrirPanel(fixture);

    expect(fixture.nativeElement.querySelector('.panel__filtros')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Tipo de notificación');
    expect(fixture.nativeElement.textContent).not.toContain('Estado de lectura');
  });

  it('recarga el panel cuando otra vista marca una notificación como leída', async () => {
    listar.mockReturnValue(of(pagina([{ ...sinLeer, leida: true }], 0)));
    const { fixture } = await renderizar();
    abrirPanel(fixture);
    expect(listar).toHaveBeenCalledTimes(1);

    TestBed.inject(notificacionesCambiosService).notificarCambio();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(listar).toHaveBeenCalledTimes(2);
    expect(
      fixture.nativeElement.querySelector('.notificacion')?.classList.contains('notificacion--no-leida'),
    ).toBe(false);
  });

  it('actualiza la campana con el panel cerrado cuando llega una notificación nueva', async () => {
    const { fixture, boton } = await renderizar();
    expect(boton.getAttribute('aria-label')).toContain('2 sin leer');

    contar.mockReturnValue(of({ noLeidas: 5 }));
    TestBed.inject(notificacionesCambiosService).notificarCambio();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(boton.getAttribute('aria-label')).toContain('5 sin leer');
    expect(listar).not.toHaveBeenCalled();
  });

  it('muestra el error inline al marcar como leída y permite reintentar', async () => {
    listar.mockReturnValue(of(pagina([sinLeer], 1)));
    marcarUna
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValue(of({ noLeidas: 0 }));
    const { fixture } = await renderizar();
    abrirPanel(fixture);

    (fixture.nativeElement.querySelector('.panel__marcar') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    const alerta = fixture.nativeElement.querySelector('.panel__accion-error') as HTMLElement;
    expect(alerta).not.toBeNull();
    expect(alerta.textContent).toContain('No pudimos marcar la notificación como leída');
    (alerta.querySelector('.panel__accion') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(marcarUna).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('.panel__accion-error')).toBeNull();
  });

  it('avisa cuando el navegador está sin conexión', async () => {
    const original = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    try {
      const { fixture } = await renderizar();
      abrirPanel(fixture);
      expect(fixture.nativeElement.querySelector('.panel__aviso')?.textContent).toContain(
        'Sin conexión',
      );
    } finally {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: original });
    }
  });
});
