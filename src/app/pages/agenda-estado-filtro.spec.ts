import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { EstadoTurno, TurnoAgendaDTO } from '../models/turno';
import { AgendaTurnosComponent } from '../components/agenda-turnos/agenda-turnos.component';
import { MisTurnos } from './mis-turnos/mis-turnos';
import { TurnosAsignadosSucursal } from './turnos-asignados-sucursal/turnos-asignados-sucursal';
import { TurnosSucursal } from './turnos-sucursal/turnos-sucursal';
import { vi } from 'vitest';

type Contexto = 'cliente' | 'empleado' | 'sucursal';

const CONTEXTOS: readonly Contexto[] = ['cliente', 'empleado', 'sucursal'];

interface ConfiguracionContexto {
  readonly componente: Type<unknown>;
  readonly estadoInicial: EstadoTurno;
  readonly diaUrl: string;
  readonly diasUrl: string;
  readonly conSucursal: boolean;
}

const CONFIG: Record<Contexto, ConfiguracionContexto> = {
  cliente: {
    componente: MisTurnos,
    estadoInicial: 'PENDIENTE',
    diaUrl: '/turnos/propios/agenda-dia',
    diasUrl: '/turnos/propios/agenda-dias',
    conSucursal: false,
  },
  empleado: {
    componente: TurnosAsignadosSucursal,
    estadoInicial: 'CONFIRMADO',
    diaUrl: '/turnos/de-sucursal/7/propios/agenda-dia',
    diasUrl: '/turnos/de-sucursal/7/propios/agenda-dias',
    conSucursal: true,
  },
  sucursal: {
    componente: TurnosSucursal,
    estadoInicial: 'CONFIRMADO',
    diaUrl: '/turnos/de-sucursal/7/agenda-dia-empleados',
    diasUrl: '/turnos/de-sucursal/7/agenda-dias',
    conSucursal: true,
  },
};

const SUCURSAL = {
  id: 7,
  nombre: 'Sucursal Centro',
  direccion: 'Av. Siempre Viva 123',
  telefono: '11 5555-5555',
  descripcion: null,
  fechaCreacion: '2025-01-01',
  categoria: 'PELUQUERIA',
  horaApertura: '09:00',
  horaCierre: '18:00',
  puntuacion: 4.5,
  cantidadPuntuaciones: 12,
  fotoPerfil: null,
  imagenes: [],
};

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function primerDiaConWeekday(weekday: number): string {
  const hoy = new Date();
  const ultimo = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  for (let dia = 1; dia <= ultimo; dia++) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), dia);
    if (fecha.getDay() === weekday) return iso(fecha);
  }
  throw new Error(`No hay día ${weekday} en el mes`);
}

function turno(id: number, nombre: string, estado: EstadoTurno, fecha: string): TurnoAgendaDTO {
  return {
    id,
    nombreServicio: nombre,
    duracionMinutos: 45,
    fechaHora: fecha,
    estadoTurno: estado,
    empleadoNombre: 'Ana',
    empleadoApellido: 'Pérez',
    empleadoId: 9,
    clienteNombre: 'Luis',
    clienteApellido: 'Gómez',
  };
}

const EMPLEADO = {
  id: 9,
  nombre: 'Ana',
  apellido: 'Pérez',
  urlFotoPerfil: null,
};

function cuerpoAgenda(contexto: Contexto, turnos: readonly TurnoAgendaDTO[]): object {
  return contexto === 'sucursal'
    ? { empleados: [EMPLEADO], turnos: [...turnos] }
    : [...turnos];
}

function una(
  backend: HttpTestingController,
  sufijo: string,
  estado?: EstadoTurno,
): TestRequest {
  const encontradas = backend.match(
    (request: HttpRequest<unknown>) =>
      request.url.endsWith(sufijo) &&
      (estado === undefined || request.params.get('estadoTurno') === estado),
  );
  expect(encontradas).toHaveLength(1);
  return encontradas[0];
}

interface OpcionesPreparar {
  readonly dias?: readonly string[];
  readonly turnos?: readonly TurnoAgendaDTO[];
  readonly diasApertura?: readonly string[];
  readonly cerrados?: readonly string[];
}

async function preparar(contexto: Contexto, opciones: OpcionesPreparar = {}) {
  const cfg = CONFIG[contexto];
  await TestBed.configureTestingModule({
    imports: [cfg.componente],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: convertToParamMap({ sucursalId: '7' }),
            queryParamMap: convertToParamMap({}),
          },
        },
      },
    ],
  }).compileComponents();

  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(cfg.componente);
  fixture.detectChanges();
  const html = fixture.nativeElement as HTMLElement;

  const agendaInicial = una(backend, cfg.diaUrl, cfg.estadoInicial);
  const diasIniciales = una(backend, cfg.diasUrl, cfg.estadoInicial);
  const sucursal = cfg.conSucursal ? una(backend, '/sucursales/7') : null;
  const cierres = cfg.conSucursal ? una(backend, '/sucursales/7/cierres-excepcionales') : null;

  sucursal?.flush({ ...SUCURSAL, diasApertura: [...(opciones.diasApertura ?? [])] });
  cierres?.flush({ fechas: [...(opciones.cerrados ?? [])] });
  diasIniciales.flush([...(opciones.dias ?? [])]);
  agendaInicial.flush(cuerpoAgenda(contexto, opciones.turnos ?? []));
  fixture.detectChanges();

  return { backend, fixture, html, cfg };
}

function fechasVisibles(html: HTMLElement): string[] {
  return Array.from(html.querySelectorAll<HTMLButtonElement>('button.agenda__dia')).map(
    (boton) => boton.dataset['fecha'] ?? '',
  );
}

function seleccionarDia(
  html: HTMLElement,
  fixture: ComponentFixture<unknown>,
  fecha: string,
): void {
  const boton = html.querySelector<HTMLButtonElement>(`button.agenda__dia[data-fecha="${fecha}"]`);
  expect(boton).toBeTruthy();
  boton!.click();
  fixture.detectChanges();
}

function cambiarEstado(
  html: HTMLElement,
  fixture: ComponentFixture<unknown>,
  estado: EstadoTurno,
): void {
  const select = html.querySelector<HTMLSelectElement>('#agenda-estado');
  expect(select).toBeTruthy();
  select!.value = estado;
  select!.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

describe('Agenda: días con turno y cambio de filtro de estado', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-12T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(CONTEXTOS)(
    'muestra todos los días con turno del estado y respeta la apertura en %s',
    async (contexto) => {
      const lunes = primerDiaConWeekday(1);
      const martes = primerDiaConWeekday(2);
      const { backend, fixture, html } = await preparar(contexto, {
        dias: [lunes, martes],
        // El backend informa los días en inglés; el componente debe interpretarlos.
        diasApertura: ['TUESDAY'],
      });

      const esperadas = contexto === 'cliente' ? [lunes, martes] : [martes];
      expect(fechasVisibles(html)).toEqual([...esperadas].sort());
      const botones = Array.from(html.querySelectorAll<HTMLButtonElement>('button.agenda__dia'));
      expect(botones.length).toBeGreaterThan(0);
      expect(botones.every((boton) => !boton.disabled)).toBe(true);

      backend.verify();
      fixture.destroy();
    },
  );

  it.each(['empleado', 'sucursal'] as const)(
    'oculta un día con turno cerrado excepcionalmente en %s',
    async (contexto) => {
      const martes = primerDiaConWeekday(2);
      const { backend, fixture, html } = await preparar(contexto, {
        dias: [martes],
        diasApertura: ['TUESDAY'],
        cerrados: [martes],
      });

      expect(fechasVisibles(html)).toEqual([]);

      backend.verify();
      fixture.destroy();
    },
  );

  it.each(CONTEXTOS)(
    'cierra y limpia el desplegable al cambiar el estado, sin horarios viejos en %s',
    async (contexto) => {
      const fecha = primerDiaConWeekday(2);
      const cfg = CONFIG[contexto];
      const anterior = turno(1, 'Corte viejo', cfg.estadoInicial, `${fecha}T09:00:00`);
      const posterior = turno(2, 'Corte nuevo', 'REALIZADO', `${fecha}T10:00:00`);
      const { backend, fixture, html } = await preparar(contexto, {
        dias: [fecha],
        turnos: [anterior],
        diasApertura: ['TUESDAY'],
      });

      seleccionarDia(html, fixture, fecha);
      una(backend, cfg.diaUrl, cfg.estadoInicial).flush(cuerpoAgenda(contexto, [anterior]));
      fixture.detectChanges();
      expect(html.querySelector('.agenda__horarios-wrap')).not.toBeNull();
      expect(html.textContent).toContain('Corte viejo');

      // Segunda consulta todavía en vuelo cuando cambia el filtro.
      seleccionarDia(html, fixture, fecha);
      const respuestaTardia = una(backend, cfg.diaUrl, cfg.estadoInicial);

      cambiarEstado(html, fixture, 'REALIZADO');
      expect(html.querySelector('.agenda__horarios-wrap')).toBeNull();
      expect(html.textContent).not.toContain('Corte viejo');
      expect(fechasVisibles(html)).toEqual([]);

      const diasDelNuevoEstado = una(backend, cfg.diasUrl, 'REALIZADO');
      expect(diasDelNuevoEstado.request.params.get('estadoTurno')).toBe('REALIZADO');

      respuestaTardia.flush(cuerpoAgenda(contexto, [anterior]));
      fixture.detectChanges();
      expect(html.querySelector('.agenda__horarios-wrap')).toBeNull();
      expect(html.textContent).not.toContain('Corte viejo');

      diasDelNuevoEstado.flush([fecha]);
      fixture.detectChanges();
      expect(fechasVisibles(html)).toEqual([fecha]);

      seleccionarDia(html, fixture, fecha);
      const agendaDelNuevoEstado = una(backend, cfg.diaUrl, 'REALIZADO');
      expect(agendaDelNuevoEstado.request.params.get('estadoTurno')).toBe('REALIZADO');
      agendaDelNuevoEstado.flush(cuerpoAgenda(contexto, [posterior]));
      fixture.detectChanges();

      expect(html.querySelector('.agenda__horarios-wrap')).not.toBeNull();
      expect(html.textContent).toContain('Corte nuevo');
      expect(html.textContent).not.toContain('Corte viejo');

      backend.verify();
      fixture.destroy();
    },
  );

  it('cierra el desplegable en el componente compartido al cambiar el estado', async () => {
    await TestBed.configureTestingModule({
      imports: [AgendaTurnosComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(AgendaTurnosComponent);
    const html = fixture.nativeElement as HTMLElement;
    const fecha = primerDiaConWeekday(2);
    fixture.componentRef.setInput('usarDiasConTurno', true);
    fixture.componentRef.setInput('diasConTurno', new Set([fecha]));
    fixture.detectChanges();

    seleccionarDia(html, fixture, fecha);
    expect(html.querySelector('.agenda__horarios-wrap')).not.toBeNull();

    const estados: EstadoTurno[] = [];
    fixture.componentInstance.estadoTurnoChange.subscribe((estado) => estados.push(estado));
    cambiarEstado(html, fixture, 'REALIZADO');

    expect(estados).toEqual(['REALIZADO']);
    expect(html.querySelector('.agenda__horarios-wrap')).toBeNull();
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');

    fixture.destroy();
  });

  it('habilita en sucursal solo las fechas con turnos del estado informado por el backend', async () => {
    const confirmada = primerDiaConWeekday(2);
    const cancelada = primerDiaConWeekday(3);
    const { backend, fixture, html } = await preparar('sucursal', {
      dias: [confirmada],
      diasApertura: ['TUESDAY', 'WEDNESDAY'],
      turnos: [turno(1, 'Corte confirmado', 'CONFIRMADO', `${confirmada}T09:00:00`)],
    });

    expect(fechasVisibles(html)).toEqual([confirmada]);
    expect(fechasVisibles(html)).not.toContain(cancelada);

    cambiarEstado(html, fixture, 'CANCELADO');
    expect(fechasVisibles(html)).toEqual([]);

    const diasCancelados = una(backend, CONFIG.sucursal.diasUrl, 'CANCELADO');
    expect(diasCancelados.request.params.get('estadoTurno')).toBe('CANCELADO');
    diasCancelados.flush([cancelada]);
    fixture.detectChanges();
    expect(fechasVisibles(html)).toEqual([cancelada]);

    backend.verify();
    fixture.destroy();
  });

  it('no habilita ningún día en sucursal si no hay turnos para el estado elegido', async () => {
    const { backend, fixture, html } = await preparar('sucursal', {
      dias: [],
      diasApertura: ['TUESDAY', 'WEDNESDAY'],
    });

    expect(fechasVisibles(html)).toEqual([]);
    expect(html.textContent).toContain('No hay turnos para el estado seleccionado');

    backend.verify();
    fixture.destroy();
  });

  it.each(CONTEXTOS)(
    'informa con el mensaje acordado que no hay turnos para el estado en %s',
    async (contexto) => {
      const mensaje = 'No hay turnos para el estado seleccionado en este mes.';
      const { backend, fixture, html } = await preparar(contexto, { dias: [] });

      expect(html.textContent).toContain(mensaje);
      expect(html.querySelector('.agenda__hint[role="status"]')).not.toBeNull();

      backend.verify();
      fixture.destroy();
    },
  );

  it('actualiza el mensaje al cambiar de un estado con turnos a otro sin turnos', async () => {
    const mensaje = 'No hay turnos para el estado seleccionado en este mes.';
    const fecha = primerDiaConWeekday(2);
    const cfg = CONFIG.cliente;
    const conTurnos = turno(1, 'Corte confirmado', cfg.estadoInicial, `${fecha}T09:00:00`);
    const { backend, fixture, html } = await preparar('cliente', {
      dias: [fecha],
      turnos: [conTurnos],
      diasApertura: ['TUESDAY'],
    });

    expect(html.textContent).not.toContain(mensaje);

    cambiarEstado(html, fixture, 'REALIZADO');
    // La carga del nuevo estado todavía está en curso: no debe mostrarse el vacío.
    expect(html.textContent).not.toContain(mensaje);

    una(backend, cfg.diasUrl, 'REALIZADO').flush([]);
    fixture.detectChanges();
    expect(html.textContent).toContain(mensaje);

    backend.verify();
    fixture.destroy();
  });
});
