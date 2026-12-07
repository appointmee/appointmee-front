import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import type { EstadoTurno, TurnoAgendaDTO, TurnoClienteDetalleDTO } from '../../models/turno';
import { MisTurnos } from './mis-turnos';

function isoEn(mes: Date, dia: number): string {
  return `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

const HOY = isoEn(new Date(), new Date().getDate());

function turnoAgenda(
  id: number,
  hora: string,
  nombre: string,
  estado: EstadoTurno = 'PENDIENTE',
  duracionMinutos = 45,
): TurnoAgendaDTO {
  return {
    id,
    nombreServicio: nombre,
    duracionMinutos,
    fechaHora: `${HOY}T${hora}:00`,
    estadoTurno: estado,
    empleadoNombre: 'Ana',
    empleadoApellido: 'Pérez',
    empleadoId: 9,
    clienteNombre: 'Luis',
    clienteApellido: 'Gómez',
  };
}

const TURNOS: readonly TurnoAgendaDTO[] = [
  turnoAgenda(1, '09:00', 'Corte de pelo'),
  turnoAgenda(2, '10:30', 'Color completo', 'CONFIRMADO'),
  turnoAgenda(3, '12:00', 'Arreglo de barba', 'REALIZADO'),
];

const DETALLE: TurnoClienteDetalleDTO = {
  fechaReserva: '2026-11-05T10:12:00',
  fechaHora: `${HOY}T09:00:00`,
  estadoTurno: 'PENDIENTE',
  empleado: { nombre: 'Ana', apellido: 'Pérez' },
  servicio: { id: 5, nombre: 'Corte de pelo', precio: '12500.00', duracion: 45 },
  cliente: { nombre: 'Luis', apellido: 'Gómez' },
  resenia: null,
  sucursal: {
    id: 7,
    nombre: 'Sucursal Centro',
    direccion: 'Av. Siempre Viva 123',
    telefono: null,
    categoria: 'PELUQUERIA',
    fotoPerfil: null,
  },
  sucursalActiva: true,
};

describe('Mis Turnos', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<MisTurnos>>;
  let backend: HttpTestingController;
  let html: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MisTurnos],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();

    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MisTurnos);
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
    expect(peticiones.length).toBeGreaterThan(0);
    return peticiones[0];
  }

  function primeraSinFiltro(url: string) {
    const peticiones = backend.match((request) => request.url.endsWith(url));
    expect(peticiones.length).toBeGreaterThan(0);
    return peticiones[0];
  }

  function flushDias(estado: EstadoTurno, fechas: readonly string[]): void {
    primera('/turnos/propios/agenda-dias', estado).flush([...fechas]);
    fixture.detectChanges();
  }

  function flushAgenda(
    estado: EstadoTurno,
    fecha: string,
    turnos: readonly TurnoAgendaDTO[],
  ): void {
    primera('/turnos/propios/agenda-dia', estado, { fecha }).flush([...turnos]);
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
    const estado = opciones.estado ?? 'PENDIENTE';
    const fechas = opciones.fechas ?? [HOY];
    const turnos = opciones.turnos ?? TURNOS;
    primera('/turnos/propios/agenda-dias', estado).flush([...fechas]);
    primera('/turnos/propios/agenda-dia', estado, { fecha: HOY }).flush([...turnos]);
    fixture.detectChanges();
  }

  function seleccionarDia(
    fecha: string,
    turnos: readonly TurnoAgendaDTO[],
    estado: EstadoTurno = 'PENDIENTE',
  ): void {
    dia(fecha).click();
    fixture.detectChanges();
    flushAgenda(estado, fecha, turnos);
  }

  function cambiarEstado(estado: EstadoTurno, fechas: readonly string[]): void {
    const select = html.querySelector<HTMLSelectElement>('#agenda-estado')!;
    select.value = estado;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    flushDias(estado, fechas);
  }

  function abrirDetalle(id: number, detalle: object = DETALLE): void {
    const boton = turnosVisibles().find((elemento) => elemento.textContent?.includes(
      (detalle as { servicio?: { nombre?: string } }).servicio?.nombre ?? '',
    )) ?? turnosVisibles()[0];
    expect(boton).toBeTruthy();
    boton!.click();
    fixture.detectChanges();
    primeraSinFiltro(`/turnos/propios/detalles/${id}`).flush(detalle);
    primeraSinFiltro(`/conversaciones/turno/${id}/acceso`).flush({
      conversacionId: null,
      puedeAcceder: false,
      tieneConversacion: false,
      mensajesNoLeidos: 0,
      interlocutor: null,
      rol: null,
    });
    fixture.detectChanges();
  }

  function dialogo(): HTMLElement {
    return html.querySelector<HTMLElement>('[role="dialog"]')!;
  }

  it('consulta la agenda de hoy con el estado PENDIENTE al iniciar', () => {
    const diaReq = primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY });
    expect(diaReq.request.method).toBe('GET');
    expect(html.textContent).toContain('Cargando turnos');
    primera('/turnos/propios/agenda-dias', 'PENDIENTE').flush([HOY]);
    diaReq.flush([]);
    fixture.detectChanges();
  });

  it('consulta los días con turno desde doce meses atrás hasta tres meses adelante', () => {
    const req = primera('/turnos/propios/agenda-dias', 'PENDIENTE');
    const base = new Date();
    const desde = new Date(base.getFullYear(), base.getMonth() - 12, 1);
    const hasta = new Date(base.getFullYear(), base.getMonth() + 4, 0);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(req.request.params.get('desde')).toBe(iso(desde));
    expect(req.request.params.get('hasta')).toBe(iso(hasta));
    req.flush([]);
    primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY }).flush([]);
    fixture.detectChanges();
  });

  it('muestra el encabezado y el estado inicial del filtro', () => {
    expect(html.textContent).toContain('Tu agenda');
    expect(html.textContent).toContain('Mis turnos');
    expect(html.querySelector<HTMLSelectElement>('#agenda-estado')?.value).toBe('PENDIENTE');
    flushDias('PENDIENTE', []);
    flushAgenda('PENDIENTE', HOY, []);
  });

  it('pide un día antes de mostrar la agenda', () => {
    flushDias('PENDIENTE', [HOY]);
    flushAgenda('PENDIENTE', HOY, TURNOS);
    expect(html.textContent).toContain('Seleccioná un día para ver la agenda.');
    expect(turnosVisibles()).toHaveLength(0);
  });

  it('muestra los turnos del día seleccionado ordenados por hora', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);

    expect(turnosVisibles()).toHaveLength(3);
    expect(turnosVisibles().map((boton) => boton.textContent)).toEqual([
      expect.stringContaining('Corte de pelo'),
      expect.stringContaining('Color completo'),
      expect.stringContaining('Arreglo de barba'),
    ]);
    expect(turnosVisibles()[0].textContent).toContain('09:00 - 09:45');
  });

  it('muestra el estado de cada turno con su clase', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);

    expect(turnosVisibles()[0].className).toContain('agenda__turno--pendiente');
    expect(turnosVisibles()[1].className).toContain('agenda__turno--confirmado');
    expect(turnosVisibles()[2].className).toContain('agenda__turno--realizado');
  });

  it('consulta de nuevo la agenda al elegir otra fecha', () => {
    const mes = new Date();
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const otroDia = mes.getDate() === ultimo ? mes.getDate() - 1 : mes.getDate() + 1;
    const otraFecha = isoEn(mes, otroDia);
    inicializar({ fechas: [HOY, otraFecha] });
    seleccionarDia(HOY, TURNOS);

    const otroTurno = turnoAgenda(7, '11:00', 'Pedicura');
    seleccionarDia(otraFecha, [otroTurno]);

    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].textContent).toContain('Pedicura');
    expect(dia(otraFecha).className).toContain('agenda__dia--activo');
  });

  it('limpia la agenda al cambiar el estado del filtro', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    expect(turnosVisibles()).toHaveLength(3);

    cambiarEstado('CONFIRMADO', [HOY]);
    expect(turnosVisibles()).toHaveLength(0);
    expect(html.querySelector<HTMLSelectElement>('#agenda-estado')?.value).toBe('CONFIRMADO');
  });

  it('consulta la agenda con el nuevo estado y muestra sus turnos', () => {
    inicializar({ estado: 'PENDIENTE' });
    cambiarEstado('CANCELADO', [HOY]);
    const cancelado = turnoAgenda(8, '14:00', 'Manicura', 'CANCELADO');
    seleccionarDia(HOY, [cancelado], 'CANCELADO');

    expect(turnosVisibles()).toHaveLength(1);
    expect(turnosVisibles()[0].className).toContain('agenda__turno--cancelado');
  });

  it('ignora la respuesta tardía de una agenda anterior al cambiar el estado', () => {
    inicializar();
    dia(HOY).click();
    fixture.detectChanges();

    cambiarEstado('CANCELADO', [HOY]);
    flushAgenda('PENDIENTE', HOY, TURNOS);
    expect(turnosVisibles()).toHaveLength(0);

    seleccionarDia(HOY, [], 'CANCELADO');
    expect(turnosVisibles()).toHaveLength(0);
  });

  it('vuelve a consultar los días al navegar al mes siguiente', () => {
    const inicial = primera('/turnos/propios/agenda-dias', 'PENDIENTE');
    const desdeInicial = inicial.request.params.get('desde')!;
    inicial.flush([HOY]);
    primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY }).flush([...TURNOS]);
    fixture.detectChanges();

    // Navegamos al mes siguiente y atendemos la nueva consulta de días.
    html.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();

    const peticiones = backend.match((request) =>
      request.url.endsWith('/turnos/propios/agenda-dias'),
    );
    expect(peticiones).toHaveLength(1);
    expect(peticiones[0].request.params.get('desde')! > desdeInicial).toBe(true);
    peticiones[0].flush([]);
    fixture.detectChanges();
  });

  it('mantiene los turnos visibles al navegar entre meses', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    expect(turnosVisibles()).toHaveLength(3);

    html.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dias'))[0].flush([]);
    fixture.detectChanges();

    expect(turnosVisibles()).toHaveLength(3);
  });

  it('avisa cuando no hay turnos para el estado en el mes visible', () => {
    flushDias('PENDIENTE', []);
    flushAgenda('PENDIENTE', HOY, []);
    expect(html.textContent).toContain('No hay turnos para el estado seleccionado en este mes.');
  });

  it('no muestra días mientras se cargan los días con turnos', () => {
    const reqDias = primera('/turnos/propios/agenda-dias', 'PENDIENTE');
    expect(html.textContent).toContain('Cargando días con turnos');
    expect(html.querySelectorAll('button.agenda__dia')).toHaveLength(0);
    reqDias.flush([HOY]);
    primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY }).flush([]);
    fixture.detectChanges();
  });

  it('muestra el mensaje del backend cuando falla la agenda', () => {
    primera('/turnos/propios/agenda-dias', 'PENDIENTE').flush([]);
    primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY }).flush(
      { message: 'No se pudo cargar la agenda.' },
      { status: 500, statusText: 'Error' },
    );
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo cargar la agenda.',
    );
  });

  it('usa un mensaje genérico si el backend no informa el error', () => {
    primera('/turnos/propios/agenda-dias', 'PENDIENTE').flush([]);
    primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY }).flush(
      {},
      { status: 500, statusText: 'Error' },
    );
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain('No se pudo cargar la agenda.');
  });

  it('avisa cuando falla la carga de días y permite reintentarla', () => {
    primera('/turnos/propios/agenda-dias', 'PENDIENTE').flush(
      {},
      { status: 500, statusText: 'Error' },
    );
    primera('/turnos/propios/agenda-dia', 'PENDIENTE', { fecha: HOY }).flush([]);
    fixture.detectChanges();

    expect(html.textContent).toContain('No se pudieron cargar los días con turnos');
    const reintentar = Array.from(html.querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.includes('Reintentar carga de días'),
    );
    expect(reintentar).toBeTruthy();
    reintentar!.click();
    fixture.detectChanges();

    const reintento = primera('/turnos/propios/agenda-dias', 'PENDIENTE');
    reintento.flush([HOY]);
    fixture.detectChanges();
    expect(html.textContent).not.toContain('No se pudieron cargar los días con turnos');
    expect(dia(HOY)).toBeTruthy();
  });

  it('abre el detalle del turno desde la agenda', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    expect(dialogo()).toBeTruthy();
    expect(dialogo().textContent).toContain('Corte de pelo');
    expect(dialogo().textContent).toContain('Ana Pérez');
    expect(dialogo().textContent).toContain('Luis Gómez');
  });

  it('muestra las fechas y el importe del detalle del cliente', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    expect(dialogo().textContent).toContain('05/11/2026');
    expect(dialogo().textContent).toContain('12.500');
    expect(dialogo().textContent).toContain('45 min');
  });

  it('muestra el estado del turno en el detalle', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    expect(dialogo().textContent).toContain('Pendiente');
  });

  it('no ofrece Ir al chat cuando el backend informa que no hay acceso', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    expect(dialogo().textContent).not.toContain('Ir al chat');
  });

  it('cierra el detalle con el botón del modal', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1);

    html.querySelector<HTMLButtonElement>('.detalle__cerrar')!.click();
    fixture.detectChanges();
    expect(html.querySelector('[role="dialog"]')).toBeNull();
    expect(turnosVisibles()).toHaveLength(3);
  });

  it('mantiene la agenda al cerrar el detalle', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(2, { ...DETALLE, estadoTurno: 'CONFIRMADO', servicio: { ...DETALLE.servicio, nombre: 'Color completo' } });
    html.querySelector<HTMLButtonElement>('.detalle__cerrar')!.click();
    fixture.detectChanges();

    expect(turnosVisibles()).toHaveLength(3);
    expect(turnosVisibles()[1].textContent).toContain('Color completo');
  });

  it('muestra el error del detalle y permite reintentarlo', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    turnosVisibles()[0].click();
    fixture.detectChanges();
    primeraSinFiltro('/conversaciones/turno/1/acceso').flush({ puedeAcceder: false });
    primeraSinFiltro('/turnos/propios/detalles/1').flush(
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
    primeraSinFiltro('/turnos/propios/detalles/1').flush(DETALLE);
    fixture.detectChanges();
    expect(dialogo().textContent).toContain('Corte de pelo');
  });

  it('muestra una reseña breve del detalle sin botón de expansión', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, {
      ...DETALLE,
      estadoTurno: 'REALIZADO',
      resenia: { puntuacion: 5, comentario: 'Excelente atención', fechaResenia: '2026-11-12T12:00:00' },
    });

    expect(dialogo().textContent).toContain('Excelente atención');
    expect(dialogo().textContent).not.toContain('Ver más');
  });

  it('permite expandir una reseña larga del detalle', () => {
    const larga = 'Muy buena atención'.repeat(20);
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, {
      ...DETALLE,
      estadoTurno: 'REALIZADO',
      resenia: { puntuacion: 4, comentario: larga, fechaResenia: '2026-11-12T12:00:00' },
    });

    const verMas = Array.from(dialogo().querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.includes('Ver más'),
    );
    expect(verMas).toBeTruthy();
    verMas!.click();
    fixture.detectChanges();
    expect(dialogo().textContent).toContain(larga);
  });

  it('avisa cuando el empleado del turno fue desvinculado', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, { ...DETALLE, empleadoActivo: false });

    expect(dialogo().textContent).toContain('El empleado ya no pertenece a esta sucursal');
  });

  it('avisa cuando la sucursal del turno fue dada de baja', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, { ...DETALLE, sucursalActiva: false });

    expect(dialogo().textContent).toContain('Esta sucursal ya no forma parte de AppointMee');
  });

  it('muestra los datos históricos de la sucursal cuando sigue activa', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, {
      ...DETALLE,
      sucursal: { ...DETALLE.sucursal!, nombre: 'Sucursal Centro Histórica', direccion: 'Av. Histórica 123' },
    });

    expect(dialogo().textContent).toContain('Sucursal Centro Histórica');
    expect(dialogo().textContent).toContain('Av. Histórica 123');
    expect(dialogo().querySelector('a[href="/sucursal/7"]')).toBeTruthy();
  });

  it('oculta el enlace a la sucursal cuando está dada de baja', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    abrirDetalle(1, { ...DETALLE, sucursalActiva: false });

    expect(dialogo().querySelector('a[href="/sucursal/7"]')).toBeNull();
  });

  it('no abre el detalle cuando el turno recibido ya no está en la agenda', () => {
    inicializar();
    seleccionarDia(HOY, []);
    expect(turnosVisibles()).toHaveLength(0);
    expect(html.querySelector('[role="dialog"]')).toBeNull();
  });

  it('conserva el día seleccionado al cambiar de mes y volver', () => {
    inicializar();
    seleccionarDia(HOY, TURNOS);
    html.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dias'))[0].flush([]);
    fixture.detectChanges();
    html.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')!.click();
    fixture.detectChanges();
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dias'))[0].flush([HOY]);
    fixture.detectChanges();

    expect(turnosVisibles()).toHaveLength(3);
  });

  it('distingue los turnos por su duración en la grilla', () => {
    inicializar();
    const largos = [turnoAgenda(1, '09:00', 'Corte de pelo', 'PENDIENTE', 90)];
    seleccionarDia(HOY, largos);

    expect(turnosVisibles()[0].textContent).toContain('09:00 - 10:30');
  });
});

describe('Mis Turnos · parámetros de consulta', () => {
  function configurar(query: Record<string, string>) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [MisTurnos],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
              queryParamMap: convertToParamMap(query),
            },
          },
        },
      ],
    });
    const backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MisTurnos);
    fixture.detectChanges();
    return { backend, fixture, html: fixture.nativeElement as HTMLElement };
  }

  it('avisa que la reserva fue confirmada (?pago=aprobado) sin decir que el dinero está liquidado', () => {
    const { backend, fixture, html } = configurar({ pago: 'aprobado' });
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dias'))[0].flush([]);
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dia'))[0].flush([]);
    fixture.detectChanges();

    expect(html.querySelector('[role="status"]')?.textContent).toContain('Reserva confirmada.');
    expect(html.querySelector('[role="status"]')?.textContent).not.toContain('Pago aprobado.');
    backend.verify();
    fixture.destroy();
  });

  it('avisa cuando el pago fue rechazado (?pago=rechazado)', () => {
    const { backend, fixture, html } = configurar({ pago: 'rechazado' });
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dias'))[0].flush([]);
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dia'))[0].flush([]);
    fixture.detectChanges();

    expect(html.querySelector('[role="status"]')?.textContent).toContain('Pago rechazado.');
    backend.verify();
    fixture.destroy();
  });

  it('no abre un detalle con ?turnoId= porque la agenda se elige por día', () => {
    const { backend, fixture, html } = configurar({ turnoId: '2' });
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dias'))[0].flush([HOY]);
    backend.match((request) => request.url.endsWith('/turnos/propios/agenda-dia'))[0].flush([]);
    fixture.detectChanges();

    expect(html.querySelector('[role="dialog"]')).toBeNull();
    expect(html.textContent).toContain('Mis turnos');
    backend.verify();
    fixture.destroy();
  });
});
