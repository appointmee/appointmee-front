import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import type { EstadoTurno, TurnoAgendaDTO } from '../../models/turno';
import { TurnosAsignadosSucursal } from './turnos-asignados-sucursal';

function isoEn(mes: Date, dia: number): string {
  return `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function hoyISO(): string {
  return isoEn(new Date(), new Date().getDate());
}

function turnoAgenda(
  id: number,
  hora: string,
  nombre: string,
  estado: EstadoTurno = 'CONFIRMADO',
): TurnoAgendaDTO {
  return {
    id,
    nombreServicio: nombre,
    duracionMinutos: 45,
    fechaHora: `${hoyISO()}T${hora}:00`,
    estadoTurno: estado,
    empleadoNombre: null,
    empleadoApellido: null,
    empleadoId: null,
    clienteNombre: 'Luis',
    clienteApellido: 'Gómez',
  };
}

const TURNOS: readonly TurnoAgendaDTO[] = [
  turnoAgenda(1, '09:00', 'Corte de pelo'),
  turnoAgenda(2, '10:00', 'Color completo'),
];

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
  diasApertura: [],
  puntuacion: 4.5,
  cantidadPuntuaciones: 12,
  fotoPerfil: null,
  imagenes: [],
};

describe('TurnosAsignadosSucursal', () => {
  let fixture: ComponentFixture<TurnosAsignadosSucursal>;
  let backend: HttpTestingController;
  let html: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TurnosAsignadosSucursal],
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

    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TurnosAsignadosSucursal);
    fixture.detectChanges();
    html = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    fixture.destroy();
    backend.verify();
  });

  function primera(url: string, estado: EstadoTurno, params: Record<string, string> = {}) {
    const peticiones = backend.match(
      (request) =>
        request.url.endsWith(url) &&
        request.params.get('estadoTurno') === estado &&
        Object.entries(params).every(([clave, valor]) => request.params.get(clave) === valor),
    );
    expect(peticiones).toHaveLength(1);
    return peticiones[0];
  }

  function flushDias(estado: EstadoTurno, fechas: readonly string[]): void {
    primera('/turnos/de-sucursal/7/propios/agenda-dias', estado).flush([...fechas]);
    fixture.detectChanges();
  }

  function flushAgenda(
    estado: EstadoTurno,
    fecha: string,
    turnos: readonly TurnoAgendaDTO[],
  ): void {
    primera('/turnos/de-sucursal/7/propios/agenda-dia', estado, { fecha }).flush([...turnos]);
    fixture.detectChanges();
  }

  function dia(fecha: string): HTMLButtonElement {
    const boton = html.querySelector<HTMLButtonElement>(
      `button.agenda__dia[data-fecha="${fecha}"]`,
    );
    expect(boton).toBeTruthy();
    return boton!;
  }

  function turnosVisibles(): HTMLButtonElement[] {
    return Array.from(html.querySelectorAll<HTMLButtonElement>('button.agenda__turno'));
  }

  function inicializar(
    opciones: {
      readonly fechas?: readonly string[];
      readonly turnos?: readonly TurnoAgendaDTO[];
      readonly estado?: EstadoTurno;
    } = {},
  ): void {
    const estado = opciones.estado ?? 'CONFIRMADO';
    const fechas = opciones.fechas ?? [hoyISO()];
    const turnos = opciones.turnos ?? TURNOS;

    backend.match((request) => request.url.endsWith('/sucursales/7'))[0].flush(SUCURSAL);
    backend
      .match((request) => request.url.endsWith('/sucursales/7/cierres-excepcionales'))[0]
      .flush({ fechas: [] });
    primera('/turnos/de-sucursal/7/propios/agenda-dias', estado).flush([...fechas]);
    primera('/turnos/de-sucursal/7/propios/agenda-dia', estado, { fecha: hoyISO() }).flush([
      ...turnos,
    ]);
    fixture.detectChanges();
  }

  function seleccionarDia(fecha: string, turnos: readonly TurnoAgendaDTO[], estado: EstadoTurno = 'CONFIRMADO'): void {
    dia(fecha).click();
    fixture.detectChanges();
    flushAgenda(estado, fecha, turnos);
  }

  it('carga la agenda diaria y los días con turnos de la sucursal', () => {
    expect(html.textContent).toContain('Cargando días con turnos');
    expect(html.textContent).toContain('Cargando turnos');
    expect(html.textContent).toContain('Mi agenda');

    inicializar();
    seleccionarDia(hoyISO(), TURNOS);

    expect(html.textContent).toContain('Sucursal Centro');
    expect(html.querySelector<HTMLSelectElement>('#agenda-estado')?.value).toBe('CONFIRMADO');
    expect(turnosVisibles()).toHaveLength(2);
    expect(turnosVisibles()[0].textContent).toContain('Corte de pelo');
    expect(turnosVisibles()[1].textContent).toContain('Color completo');
    expect(html.querySelector('.agenda__mes-label')?.textContent).toBeTruthy();
  });

  it('consulta los días con turno desde doce meses atrás hasta tres meses adelante', () => {
    const req = primera('/turnos/de-sucursal/7/propios/agenda-dias', 'CONFIRMADO');
    const base = new Date();
    const desde = new Date(base.getFullYear(), base.getMonth() - 12, 1);
    const hasta = new Date(base.getFullYear(), base.getMonth() + 4, 0);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(req.request.params.get('desde')).toBe(iso(desde));
    expect(req.request.params.get('hasta')).toBe(iso(hasta));

    backend.match((request) => request.url.endsWith('/sucursales/7'))[0].flush(SUCURSAL);
    backend
      .match((request) => request.url.endsWith('/sucursales/7/cierres-excepcionales'))[0]
      .flush({ fechas: [] });
    req.flush([hoyISO()]);
    primera('/turnos/de-sucursal/7/propios/agenda-dia', 'CONFIRMADO', { fecha: hoyISO() }).flush([
      ...TURNOS,
    ]);
    fixture.detectChanges();
  });

  it('consulta otro día al seleccionar una fecha distinta', () => {
    const mes = new Date();
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    let diaDistinto = 1;
    for (let d = 1; d <= ultimo; d++) {
      const weekday = new Date(mes.getFullYear(), mes.getMonth(), d).getDay();
      if (d !== mes.getDate() && weekday >= 1 && weekday <= 5) {
        diaDistinto = d;
        break;
      }
    }
    const otroDia = isoEn(mes, diaDistinto);
    inicializar({ fechas: [hoyISO(), otroDia] });
    seleccionarDia(hoyISO(), TURNOS);

    const otroTurno = turnoAgenda(9, '11:00', 'Manicura');
    seleccionarDia(otroDia, [otroTurno]);

    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].textContent).toContain('Manicura');
    expect(html.querySelector(`button.agenda__dia[data-fecha="${hoyISO()}"]`)?.className).not.toContain(
      '--activo',
    );
  });

  it('limpia la agenda y recarga los días al cambiar el estado', () => {
    inicializar();
    seleccionarDia(hoyISO(), TURNOS);
    expect(turnosVisibles()).toHaveLength(2);

    const select = html.querySelector<HTMLSelectElement>('#agenda-estado')!;
    select.value = 'PENDIENTE';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(turnosVisibles()).toHaveLength(0);
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');

    const pendiente = turnoAgenda(10, '12:00', 'Arreglo de barba', 'PENDIENTE');
    flushDias('PENDIENTE', [hoyISO()]);
    seleccionarDia(hoyISO(), [pendiente], 'PENDIENTE');

    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].textContent).toContain('Arreglo de barba');
    expect(turnosVisibles()[0].className).toContain('agenda__turno--pendiente');
  });
});
