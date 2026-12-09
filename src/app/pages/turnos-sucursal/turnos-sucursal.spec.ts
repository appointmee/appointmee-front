import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import type {
  EmpleadoAgendaDTO,
  EstadoTurno,
  TurnoAgendaDTO,
  TurnoEmpleadorDetalleDTO,
} from '../../models/turno';
import { TurnosSucursal } from './turnos-sucursal';

function isoEn(mes: Date, dia: number): string {
  return `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

const HOY = isoEn(new Date(), new Date().getDate());

const EMPLEADOS: readonly EmpleadoAgendaDTO[] = [
  { id: 9, nombre: 'Ana', apellido: 'Pérez', urlFotoPerfil: null },
  { id: 10, nombre: 'Beto', apellido: 'Gómez', urlFotoPerfil: null },
];

function turnoAgenda(
  id: number,
  empleadoId: number,
  hora: string,
  nombre: string,
  estado: EstadoTurno = 'CONFIRMADO',
): TurnoAgendaDTO {
  return {
    id,
    nombreServicio: nombre,
    duracionMinutos: 45,
    fechaHora: `${HOY}T${hora}:00`,
    estadoTurno: estado,
    empleadoNombre: 'Ana',
    empleadoApellido: 'Pérez',
    empleadoId,
    clienteNombre: 'Luis',
    clienteApellido: 'Gómez',
  };
}

const TURNOS: readonly TurnoAgendaDTO[] = [
  turnoAgenda(1, 9, '09:00', 'Corte de pelo'),
  turnoAgenda(2, 10, '10:00', 'Color completo'),
];

const SUCURSAL = {
  id: 7,
  nombre: 'Sucursal Centro',
  direccion: 'Av. Siempre Viva 123, Mar del Plata',
  telefono: '11 5555-5555',
  descripcion: null,
  fechaCreacion: '2025-01-01',
  categoria: 'PELUQUERIA',
  horaApertura: '09:00',
  horaCierre: '18:00',
  diasApertura: [],
  puntuacion: 4.5,
  cantidadPuntuaciones: 12,
  fotoPerfil: 'https://example.com/sucursal.jpg',
  imagenes: [],
};

const DETALLE: TurnoEmpleadorDetalleDTO = {
  id: 1,
  fechaReserva: '2026-11-05T10:12:00',
  fechaTurno: `${HOY}T09:00:00`,
  estadoTurno: 'CONFIRMADO',
  cliente: { nombre: 'Luis', apellido: 'Gómez' },
  empleado: {
    id: 9,
    nombre: 'Ana',
    apellido: 'Pérez',
    email: 'ana@example.com',
    urlFotoPerfil: null,
    fotoPerfil: null,
  },
  servicio: { id: 5, nombre: 'Corte de pelo', precio: '12500.00', duracion: 45 },
  resenia: null,
  sucursal: {
    id: 7,
    nombre: 'Sucursal Centro Histórica',
    direccion: 'Av. Histórica 123, Mar del Plata',
    telefono: '11-0000-0000',
    categoria: 'PELUQUERIA',
    fotoPerfil: null,
  },
  empleadoActivo: true,
  empleadoPerteneceASucursal: true,
  sucursalActiva: true,
};

describe('TurnosSucursal', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<TurnosSucursal>>;
  let backend: HttpTestingController;
  let html: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TurnosSucursal],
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
    fixture = TestBed.createComponent(TurnosSucursal);
    fixture.detectChanges();
    html = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    fixture.destroy();
    backend.verify();
  });

  function primeraSinFiltro(url: string) {
    const peticiones = backend.match((request) => request.url.endsWith(url));
    expect(peticiones.length).toBeGreaterThan(0);
    return peticiones[0];
  }

  function primera(url: string, estado: EstadoTurno, params: Record<string, string> = {}) {
    const peticiones = backend.match(
      (request) =>
        request.url.endsWith(url) &&
        request.params.get('estadoTurno') === estado &&
        Object.entries(params).every(([clave, valor]) => request.params.get(clave) === valor),
    );
    expect(peticiones.length).toBeGreaterThan(0);
    return peticiones[0];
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
      readonly cierres?: readonly string[];
      readonly turnos?: readonly TurnoAgendaDTO[];
      readonly empleados?: readonly EmpleadoAgendaDTO[];
      readonly estado?: EstadoTurno;
    } = {},
  ): void {
    const estado = opciones.estado ?? 'CONFIRMADO';
    const fechas = opciones.fechas ?? [HOY];
    const turnos = opciones.turnos ?? TURNOS;
    const empleados = opciones.empleados ?? EMPLEADOS;

    primeraSinFiltro('/sucursales/7').flush(SUCURSAL);
    primeraSinFiltro('/sucursales/7/cierres-excepcionales').flush({
      fechas: [...(opciones.cierres ?? [])],
    });
    primera('/turnos/de-sucursal/7/agenda-dias', estado).flush([...fechas]);
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', estado, { fecha: HOY }).flush({
      empleados: [...empleados],
      turnos: [...turnos],
    });
    fixture.detectChanges();
  }

  function seleccionarDia(
    fecha: string,
    turnos: readonly TurnoAgendaDTO[],
    empleados: readonly EmpleadoAgendaDTO[] = EMPLEADOS,
    estado: EstadoTurno = 'CONFIRMADO',
  ): void {
    dia(fecha).click();
    fixture.detectChanges();
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', estado, { fecha }).flush({
      empleados: [...empleados],
      turnos: [...turnos],
    });
    fixture.detectChanges();
  }

  function cambiarEstado(estado: EstadoTurno, fechas: readonly string[]): void {
    const select = html.querySelector<HTMLSelectElement>('#agenda-estado')!;
    select.value = estado;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    primera('/turnos/de-sucursal/7/agenda-dias', estado).flush([...fechas]);
    fixture.detectChanges();
  }

  function cambiarFiltroEmpleados(
    filtro: 'ACTUALES' | 'PASADOS',
    fechas: readonly string[],
    estado: EstadoTurno = 'CONFIRMADO',
  ): void {
    const select = html.querySelector<HTMLSelectElement>('#agenda-empleados')!;
    expect(select).toBeTruthy();
    select.value = filtro;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    primera('/turnos/de-sucursal/7/agenda-dias', estado, { empleados: filtro }).flush([...fechas]);
    fixture.detectChanges();
  }

  function abrirDetalle(id: number, detalle: object = DETALLE): void {
    const boton = turnosVisibles()[0];
    expect(boton).toBeTruthy();
    boton!.click();
    fixture.detectChanges();
    primeraSinFiltro(`/turnos/de-sucursal/detalles/${id}`).flush(detalle);
    primeraSinFiltro(`/conversaciones/turno/${id}/acceso`).flush({ puedeAcceder: false });
    fixture.detectChanges();
  }

  function dialogo(): HTMLElement {
    return html.querySelector<HTMLElement>('[role="dialog"]')!;
  }

  it('mantiene la foto de la sucursal desenfocada detrás de la agenda', () => {
    inicializar();
    const fondo = html.querySelector<HTMLImageElement>('.historial__fondo-sucursal');
    expect(fondo?.getAttribute('src')).toBe('https://example.com/sucursal.jpg');
    expect(fondo?.getAttribute('aria-hidden')).toBe('true');
    expect(html.querySelector('app-agenda-turnos')).toBeTruthy();

    fondo!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(html.querySelector('.historial__fondo-sucursal')).toBeNull();
  });

  it('consulta la sucursal, los cierres y la agenda diaria con el estado CONFIRMADO', () => {
    const sucursalReq = primeraSinFiltro('/sucursales/7');
    expect(sucursalReq.request.method).toBe('GET');
    const cierresReq = primeraSinFiltro('/sucursales/7/cierres-excepcionales');
    expect(cierresReq).toBeTruthy();
    const agenda = primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', {
      fecha: HOY,
    });
    expect(agenda.request.method).toBe('GET');
    expect(html.textContent).toContain('Cargando turnos');
    sucursalReq.flush(SUCURSAL);
    cierresReq.flush({ fechas: [] });
    primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO').flush([HOY]);
    agenda.flush({ empleados: [...EMPLEADOS], turnos: [...TURNOS] });
    fixture.detectChanges();
  });

  it('consulta los días con turno desde doce meses atrás hasta tres meses adelante', () => {
    const req = primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO');
    const base = new Date();
    const desde = new Date(base.getFullYear(), base.getMonth() - 12, 1);
    const hasta = new Date(base.getFullYear(), base.getMonth() + 4, 0);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(req.request.params.get('desde')).toBe(iso(desde));
    expect(req.request.params.get('hasta')).toBe(iso(hasta));
    req.flush([HOY]);
    primeraSinFiltro('/sucursales/7').flush(SUCURSAL);
    primeraSinFiltro('/sucursales/7/cierres-excepcionales').flush({ fechas: [] });
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', { fecha: HOY }).flush({
      empleados: [...EMPLEADOS],
      turnos: [...TURNOS],
    });
    fixture.detectChanges();
  });

  it('muestra los empleados que trabajan y los turnos por columnas', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);

    const cabezas = Array.from(html.querySelectorAll('.agenda__empleado-head')).map((n) =>
      n.textContent?.trim(),
    );
    expect(cabezas).toEqual(['Ana Pérez', 'Beto Gómez']);
    expect(html.querySelectorAll('.agenda__empleado-col')).toHaveLength(2);
    expect(turnosVisibles()).toHaveLength(2);
    expect(turnosVisibles()[0].textContent).toContain('Corte de pelo');
    expect(turnosVisibles()[0].textContent).toContain('Luis Gómez');
  });

  it('usa el horario de apertura y cierre de la sucursal', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);

    const horas = Array.from(html.querySelectorAll('.agenda__hora--celda')).map((n) =>
      n.textContent?.trim(),
    );
    expect(horas).toContain('09:00');
    expect(horas).toContain('18:00');
  });

  it('oculta los días cerrados excepcionalmente de la agenda', () => {
    inicializar({ cierres: [HOY] });
    expect(html.querySelector(`button.agenda__dia[data-fecha="${HOY}"]`)).toBeNull();
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');
  });

  it('consulta otra fecha al seleccionar un día distinto', () => {
    const mes = new Date();
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const otroDia = mes.getDate() === ultimo ? mes.getDate() - 1 : mes.getDate() + 1;
    const otraFecha = isoEn(mes, otroDia);
    inicializar({ fechas: [HOY, otraFecha] });
    seleccionarDia(HOY, TURNOS);

    seleccionarDia(otraFecha, [turnoAgenda(9, 9, '11:00', 'Manicura')]);

    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].textContent).toContain('Manicura');
  });

  it('limpia la agenda al cambiar el estado', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    expect(turnosVisibles()).toHaveLength(2);

    cambiarEstado('REALIZADO', [HOY]);
    expect(turnosVisibles()).toHaveLength(0);
    expect(html.querySelector<HTMLSelectElement>('#agenda-estado')?.value).toBe('REALIZADO');
  });

  it('muestra los turnos del nuevo estado tras elegir el día', () => {
    inicializar({ estado: 'CONFIRMADO' });
    cambiarEstado('REALIZADO', [HOY]);
    seleccionarDia(
      HOY,
      [turnoAgenda(4, 9, '13:00', 'Arreglo de barba', 'REALIZADO')],
      EMPLEADOS,
      'REALIZADO',
    );

    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].className).toContain('agenda__turno--realizado');
  });

  it('ignora una respuesta tardía de la agenda anterior al cambiar el estado', () => {
    inicializar();
    dia(HOY).click();
    fixture.detectChanges();
    cambiarEstado('CANCELADO', [HOY]);
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', { fecha: HOY }).flush({
      empleados: [...EMPLEADOS],
      turnos: [...TURNOS],
    });
    fixture.detectChanges();

    expect(turnosVisibles()).toHaveLength(0);
  });

  it('consulta por defecto a los empleados actuales', () => {
    const dias = primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO');
    expect(dias.request.params.get('empleados')).toBe('ACTUALES');
    const agenda = primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', {
      fecha: HOY,
    });
    expect(agenda.request.params.get('empleados')).toBe('ACTUALES');

    primeraSinFiltro('/sucursales/7').flush(SUCURSAL);
    primeraSinFiltro('/sucursales/7/cierres-excepcionales').flush({ fechas: [] });
    dias.flush([HOY]);
    agenda.flush({ empleados: [...EMPLEADOS], turnos: [...TURNOS] });
    fixture.detectChanges();

    expect(html.querySelector<HTMLSelectElement>('#agenda-empleados')?.value).toBe('ACTUALES');
  });

  it('limpia la agenda y consulta a los empleados pasados al cambiar el filtro', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    expect(turnosVisibles()).toHaveLength(2);

    cambiarFiltroEmpleados('PASADOS', [HOY]);

    expect(turnosVisibles()).toHaveLength(0);
    expect(html.querySelector<HTMLSelectElement>('#agenda-empleados')?.value).toBe('PASADOS');
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');

    dia(HOY).click();
    fixture.detectChanges();
    const agenda = primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', {
      fecha: HOY,
      empleados: 'PASADOS',
    });
    agenda.flush({
      empleados: [{ id: 12, nombre: 'Ex', apellido: 'Empleado', urlFotoPerfil: null }],
      turnos: [turnoAgenda(7, 12, '09:00', 'Corte histórico')],
    });
    fixture.detectChanges();

    expect(html.querySelectorAll('.agenda__empleado-head')).toHaveLength(1);
    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].textContent).toContain('Corte histórico');
  });

  it('ignora una respuesta tardía al cambiar el filtro de empleados', () => {
    inicializar();
    dia(HOY).click();
    fixture.detectChanges();

    cambiarFiltroEmpleados('PASADOS', [HOY]);
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', {
      fecha: HOY,
      empleados: 'ACTUALES',
    }).flush({ empleados: [...EMPLEADOS], turnos: [...TURNOS] });
    fixture.detectChanges();

    expect(turnosVisibles()).toHaveLength(0);
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');
  });

  it('vuelve a consultar los días al navegar al mes siguiente y limpia la agenda', () => {
    const req = primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO');
    const desde = req.request.params.get('desde')!;
    req.flush([HOY]);
    primeraSinFiltro('/sucursales/7').flush(SUCURSAL);
    primeraSinFiltro('/sucursales/7/cierres-excepcionales').flush({ fechas: [] });
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', { fecha: HOY }).flush({
      empleados: [...EMPLEADOS],
      turnos: [...TURNOS],
    });
    fixture.detectChanges();
    seleccionarDia(HOY, TURNOS);
    expect(turnosVisibles()).toHaveLength(2);

    html.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();

    const nueva = primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO');
    expect(nueva.request.params.get('desde')! > desde).toBe(true);
    expect(turnosVisibles()).toHaveLength(0);
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');
    nueva.flush([]);
    fixture.detectChanges();
  });

  it('avisa cuando no hay turnos para el estado en el mes visible', () => {
    inicializar({ fechas: [] });
    expect(html.textContent).toContain('No hay turnos para el estado seleccionado en este mes.');
  });

  it('muestra el mensaje del backend cuando falla la agenda', () => {
    primeraSinFiltro('/sucursales/7').flush(SUCURSAL);
    primeraSinFiltro('/sucursales/7/cierres-excepcionales').flush({ fechas: [] });
    primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO').flush([HOY]);
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', { fecha: HOY }).flush(
      { message: 'No se pudo cargar la agenda.' },
      { status: 500, statusText: 'Error' },
    );
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo cargar la agenda.',
    );
  });

  it('avisa cuando falla la carga de días y permite reintentarla', () => {
    primeraSinFiltro('/sucursales/7').flush(SUCURSAL);
    primeraSinFiltro('/sucursales/7/cierres-excepcionales').flush({ fechas: [] });
    primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO').flush(
      {},
      { status: 500, statusText: 'Error' },
    );
    primera('/turnos/de-sucursal/7/agenda-dia-empleados', 'CONFIRMADO', { fecha: HOY }).flush({
      empleados: [...EMPLEADOS],
      turnos: [...TURNOS],
    });
    fixture.detectChanges();

    expect(html.textContent).toContain('No se pudieron cargar los días con turnos');
    const reintentar = Array.from(html.querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.includes('Reintentar carga de días'),
    );
    expect(reintentar).toBeTruthy();
    reintentar!.click();
    fixture.detectChanges();
    primera('/turnos/de-sucursal/7/agenda-dias', 'CONFIRMADO').flush([HOY]);
    fixture.detectChanges();
    expect(dia(HOY)).toBeTruthy();
  });

  it('abre el detalle del turno con los datos del empleador', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    expect(dialogo()).toBeTruthy();
    expect(dialogo().textContent).toContain('Corte de pelo');
    expect(dialogo().textContent).toContain('Ana Pérez');
    expect(dialogo().textContent).toContain('Luis Gómez');
    expect(dialogo().textContent).toContain('Confirmado');
  });

  it('muestra la reseña del detalle y permite expandirla', () => {
    const larga = 'Excelente cliente'.repeat(20);
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, {
      ...DETALLE,
      resenia: { puntuacion: 5, comentario: larga, fechaResenia: '2026-11-12T12:00:00' },
    });

    const verMas = Array.from(dialogo().querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.includes('Ver más'),
    );
    expect(verMas).toBeTruthy();
    verMas!.click();
    fixture.detectChanges();
    expect(dialogo().textContent).toContain(larga);
  });

  it('avisa cuando el empleado del turno ya no pertenece a la sucursal', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, { ...DETALLE, empleadoPerteneceASucursal: false });

    expect(dialogo().textContent).toContain('El empleado ya no pertenece a esta sucursal');
  });

  it('avisa cuando el empleado del turno fue dado de baja', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, { ...DETALLE, empleadoActivo: false });

    expect(dialogo().textContent).toContain('El empleado ya no pertenece a esta sucursal');
  });

  it('oculta el enlace de la sucursal cuando está dada de baja', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, { ...DETALLE, sucursalActiva: false });

    expect(dialogo().textContent).toContain('Esta sucursal ya no forma parte de AppointMee');
    expect(dialogo().querySelector('a[href="/sucursal/7"]')).toBeNull();
  });

  it('cierra el detalle y conserva la agenda del día', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    html.querySelector<HTMLButtonElement>('.detalle__cerrar')!.click();
    fixture.detectChanges();
    expect(html.querySelector('[role="dialog"]')).toBeNull();
    expect(turnosVisibles()).toHaveLength(2);
  });

  it('muestra el error del detalle y permite reintentarlo', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    turnosVisibles()[0].click();
    fixture.detectChanges();
    primeraSinFiltro('/conversaciones/turno/1/acceso').flush({ puedeAcceder: false });
    primeraSinFiltro('/turnos/de-sucursal/detalles/1').flush(
      {},
      { status: 500, statusText: 'Error' },
    );
    fixture.detectChanges();

    expect(dialogo().textContent).toContain('No pudimos cargar el detalle');
    const reintentar = Array.from(dialogo().querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.trim() === 'Reintentar',
    );
    expect(reintentar).toBeTruthy();
    reintentar!.click();
    fixture.detectChanges();
    primeraSinFiltro('/turnos/de-sucursal/detalles/1').flush(DETALLE);
    fixture.detectChanges();
    expect(dialogo().textContent).toContain('Corte de pelo');
  });
});

describe('TurnosSucursal con sucursal inválida', () => {
  it('muestra el aviso y no consulta la agenda', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TurnosSucursal],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ sucursalId: 'no-numero' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });
    const backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TurnosSucursal);
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;

    expect(html.textContent).toContain('Sucursal inválida.');
    expect(html.querySelector('app-agenda-turnos')).toBeNull();
    backend.verify();
    fixture.destroy();
  });
});
