import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { chatService } from '../../services/chat-service';
import { chatWidgetService } from '../../services/chat-widget-service';
import type { EstadoTurno } from '../../models/turno';
import { TurnoDetalleModal } from './turno-detalle-modal';

const TURNO = {
  id: 9,
  nombreServicio: 'Corte de pelo',
  fechaTurno: '2026-11-20T10:00:00',
  estadoTurno: 'CONFIRMADO',
  puntuacion: null,
} as const;

const DETALLE = {
  id: 9,
  fechaReserva: '2026-11-15T10:00:00',
  fechaTurno: '2026-11-20T10:00:00',
  estadoTurno: 'CONFIRMADO',
  cliente: { nombre: 'Luis', apellido: 'Gómez' },
  empleado: {
    id: 3,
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
    nombre: 'Sucursal Centro',
    direccion:
      'Av. Siempre Viva 123, B7600GWE Mar del Plata, Provincia de Buenos Aires, Argentina',
    telefono: null,
    categoria: 'PELUQUERIA',
    fotoPerfil: null,
  },
  sucursalActiva: true,
} as const;

describe('TurnoDetalleModal', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<TurnoDetalleModal>>;
  let backend: HttpTestingController;
  let host: HTMLElement;
  let crearChat: ReturnType<typeof vi.fn>;
  let accesoChatMock: {
    conversacionId: number | null;
    puedeAcceder: boolean;
    tieneConversacion: boolean;
    mensajesNoLeidos: number;
    interlocutor: string | null;
    rol: 'CLIENTE' | 'EMPLEADO' | null;
  };

  beforeEach(async () => {
    crearChat = vi.fn(() =>
      of({
        id: 50,
        sucursalId: 7,
        sucursalNombre: 'Sucursal Centro',
        turnoId: 9,
        fechaCreacion: null,
        participantes: [],
      }),
    );
    accesoChatMock = {
      conversacionId: null,
      puedeAcceder: false,
      tieneConversacion: false,
      mensajesNoLeidos: 0,
      interlocutor: null,
      rol: null,
    };
    await TestBed.configureTestingModule({
      imports: [TurnoDetalleModal],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: chatService,
          useValue: {
            accesoDesdeTurno: () => of(accesoChatMock),
            crear: crearChat,
          },
        },
      ],
    }).compileComponents();

    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TurnoDetalleModal);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    backend.verify();
  });

  it('muestra la dirección resumida con el mismo formato que el detalle de sucursal', () => {
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();

    backend
      .expectOne((request) =>
        request.url.endsWith('/turnos/de-sucursal/detalles/9'),
      )
      .flush(DETALLE);
    fixture.detectChanges();

    expect(host.textContent).toContain('Av. Siempre Viva 123, Mar del Plata');
    expect(host.textContent).not.toContain('Provincia de Buenos Aires');
    expect(host.textContent).not.toContain('B7600GWE');
  });

  it('muestra la dirección resumida cuando solo hay datos actuales de la sucursal', () => {
    fixture.componentRef.setInput('sucursal', {
      id: 8,
      nombre: 'Sucursal Norte',
      direccion:
        '25 de Mayo 2423, B7600GWE Mar del Plata, Provincia de Buenos Aires, Argentina',
      telefono: null,
      descripcion: null,
      fechaCreacion: null,
      categoria: 'PELUQUERIA',
      horaApertura: null,
      horaCierre: null,
      diasApertura: null,
      puntuacion: null,
      cantidadPuntuaciones: null,
      fotoPerfil: null,
    });
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();

    backend
      .expectOne((request) =>
        request.url.endsWith('/turnos/de-sucursal/detalles/9'),
      )
      .flush({ ...DETALLE, sucursal: null });
    fixture.detectChanges();

    expect(host.textContent).toContain('25 de Mayo 2423, Mar del Plata');
    expect(host.textContent).not.toContain('Provincia de Buenos Aires');
  });

  function abrirDetalle(): void {
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();
    backend
      .expectOne((request) =>
        request.url.endsWith('/turnos/de-sucursal/detalles/9'),
      )
      .flush(DETALLE);
    fixture.detectChanges();
  }

  it('desplaza el modal a la reseña una vez cargado el detalle', () => {
    fixture.componentRef.setInput('scrollAResenia', true);
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();
    const modal = host.querySelector<HTMLElement>('[role="dialog"]')!;
    vi.spyOn(modal, 'scrollHeight', 'get').mockReturnValue(700);
    expect(modal.scrollTop).toBe(0);
    backend.expectOne((request) => request.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush({
        ...DETALLE,
        estadoTurno: 'REALIZADO',
        resenia: { puntuacion: 5, comentario: 'Muy buen turno', fechaResenia: null },
      });
    fixture.detectChanges();

    expect(modal.textContent).toContain('Muy buen turno');
    expect(modal.scrollTop).toBe(700);
  });

  it('abre el turno propio cuando un usuario con rol de sucursal lo reservó como cliente', () => {
    fixture.componentRef.setInput('turno', { ...TURNO, estadoTurno: 'PENDIENTE' });
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush(null, { status: 403, statusText: 'Forbidden' });
    backend.expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({ ...DETALLE, fechaHora: TURNO.fechaTurno, estadoTurno: 'PENDIENTE' });
    fixture.detectChanges();

    expect(host.querySelector('.accion__boton--pagar')).not.toBeNull();
  });

  it('muestra la opción de chat solo para una parte autorizada del turno', () => {
    accesoChatMock = {
      conversacionId: 50,
      puedeAcceder: true,
      tieneConversacion: true,
      mensajesNoLeidos: 2,
      interlocutor: 'Ana Pérez',
      rol: 'CLIENTE',
    };
    abrirDetalle();

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--chat');
    expect(boton?.textContent).toContain('Ir al chat (2 sin leer)');
  });

  it('oculta la opción de chat a un usuario sin relación con el turno', () => {
    abrirDetalle();

    expect(host.querySelector('.accion__boton--chat')).toBeNull();
  });

  it('abre la conversación pedida y cierra el detalle al ir al chat', () => {
    accesoChatMock = {
      conversacionId: 50,
      puedeAcceder: true,
      tieneConversacion: true,
      mensajesNoLeidos: 0,
      interlocutor: 'Ana Pérez',
      rol: 'EMPLEADO',
    };
    abrirDetalle();
    const abrir = vi.spyOn(TestBed.inject(chatWidgetService), 'abrirConversacion');
    const cerrado = vi.fn();
    fixture.componentInstance.close.subscribe(cerrado);

    host.querySelector<HTMLButtonElement>('.accion__boton--chat')?.click();
    fixture.detectChanges();

    expect(abrir).toHaveBeenCalledWith(50);
    expect(cerrado).toHaveBeenCalledOnce();
  });

  it('crea el chat de forma idempotente si el turno todavía no tiene conversación', () => {
    accesoChatMock = {
      conversacionId: null,
      puedeAcceder: true,
      tieneConversacion: false,
      mensajesNoLeidos: 0,
      interlocutor: 'Ana Pérez',
      rol: 'CLIENTE',
    };
    abrirDetalle();
    const abrir = vi.spyOn(TestBed.inject(chatWidgetService), 'abrirConversacion');

    host.querySelector<HTMLButtonElement>('.accion__boton--chat')?.click();
    fixture.detectChanges();

    expect(crearChat).toHaveBeenCalledWith(9);
    expect(abrir).toHaveBeenCalledWith(50);
  });

  it('usa el detalle propio del cliente y también ofrece el chat', () => {
    accesoChatMock = {
      conversacionId: 50,
      puedeAcceder: true,
      tieneConversacion: true,
      mensajesNoLeidos: 1,
      interlocutor: 'Ana Pérez',
      rol: 'CLIENTE',
    };
    fixture.componentRef.setInput('rol', 'CLIENTE');
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({
        fechaReserva: DETALLE.fechaReserva,
        fechaHora: DETALLE.fechaTurno,
        estadoTurno: DETALLE.estadoTurno,
        cliente: DETALLE.cliente,
        empleado: { nombre: DETALLE.empleado.nombre, apellido: DETALLE.empleado.apellido },
        servicio: DETALLE.servicio,
        resenia: null,
        sucursal: DETALLE.sucursal,
        empleadoActivo: true,
        empleadoPerteneceASucursal: true,
        sucursalActiva: true,
        minutosVencimientoPago: 0,
      });
    fixture.detectChanges();

    expect(host.textContent).toContain('Corte de pelo');
    expect(host.querySelector('.accion__boton--chat')).not.toBeNull();
    expect(host.querySelector('.accion__boton--finalizar')).toBeNull();
  });

  function abrirDetalleCliente(estadoTurno: EstadoTurno, fechaReserva: string, minutos: number): void {
    fixture.componentRef.setInput('rol', 'CLIENTE');
    fixture.componentRef.setInput('turno', { ...TURNO, estadoTurno });
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({
        fechaReserva,
        fechaHora: DETALLE.fechaTurno,
        estadoTurno,
        cliente: DETALLE.cliente,
        empleado: { nombre: DETALLE.empleado.nombre, apellido: DETALLE.empleado.apellido },
        servicio: DETALLE.servicio,
        resenia: null,
        sucursal: DETALLE.sucursal,
        empleadoActivo: true,
        empleadoPerteneceASucursal: true,
        sucursalActiva: true,
        minutosVencimientoPago: minutos,
      });
    fixture.detectChanges();
  }

  it('muestra el botón Pagar al cliente cuando el turno está PENDIENTE', () => {
    abrirDetalleCliente('PENDIENTE', '2026-12-31T10:00:00', 20);

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--pagar');
    expect(boton).not.toBeNull();
    expect(boton?.textContent).toContain('Pagar');
    expect(host.textContent).toContain('Pago pendiente');
  });

  it('no muestra el botón Pagar a un usuario que no es el cliente', () => {
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();
    backend
      .expectOne((request) => request.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush({ ...DETALLE, estadoTurno: 'PENDIENTE' });
    fixture.detectChanges();

    expect(host.querySelector('.accion__boton--pagar')).toBeNull();
  });

  it('pide la preferencia al backend y abre el link de Mercado Pago', async () => {
    abrirDetalleCliente('PENDIENTE', '2026-12-31T10:00:00', 20);
    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);

    host.querySelector<HTMLButtonElement>('.accion__boton--pagar')?.click();
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/pagos/9') && request.method === 'POST')
      .flush('https://www.mercadopago.com.ar/checkout/123');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(abrir).toHaveBeenCalledWith(
      'https://www.mercadopago.com.ar/checkout/123',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('no permite pagar cuando el plazo de pago ya venció', () => {
    abrirDetalleCliente('PENDIENTE', '2026-01-01T10:00:00', 10);

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--pagar');
    expect(boton?.disabled).toBe(true);
    expect(host.textContent).toContain('El plazo para pagar este turno venció');
  });

  function fechaLocalEnHoras(horas: number): string {
    const fecha = new Date(Date.now() + horas * 60 * 60 * 1000);
    const dos = (valor: number) => String(valor).padStart(2, '0');
    return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}:${dos(fecha.getSeconds())}`;
  }

  function abrirDetalleClienteConFecha(
    estadoTurno: EstadoTurno,
    fechaHora: string,
    minutos = 20,
    resenia: { puntuacion: number; comentario: string; fechaResenia: string } | null = null,
  ): void {
    fixture.componentRef.setInput('rol', 'CLIENTE');
    fixture.componentRef.setInput('turno', { ...TURNO, estadoTurno, fechaTurno: fechaHora });
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({
        fechaReserva: '2026-12-01T10:00:00',
        fechaHora,
        estadoTurno,
        cliente: DETALLE.cliente,
        empleado: { nombre: DETALLE.empleado.nombre, apellido: DETALLE.empleado.apellido },
        servicio: DETALLE.servicio,
        resenia,
        sucursal: DETALLE.sucursal,
        empleadoActivo: true,
        empleadoPerteneceASucursal: true,
        sucursalActiva: true,
        minutosVencimientoPago: minutos,
      });
    fixture.detectChanges();
  }

  function botonResenia(texto: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find((boton) => boton.textContent?.trim() === texto);
  }

  it('recupera el formulario del turno propio, valida y muestra la reseña publicada', () => {
    abrirDetalleClienteConFecha('REALIZADO', fechaLocalEnHoras(-24));
    botonResenia('Publicar reseña')!.click();
    fixture.detectChanges();

    const form = host.querySelector<HTMLFormElement>('form')!;
    const comentario = form.querySelector('textarea')!;
    const enviarFormulario = () => {
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    enviarFormulario();
    expect(host.textContent).toContain('Elegí una puntuación.');
    form.querySelector<HTMLInputElement>('input[value="5"]')!.click();
    comentario.value = 'Corto';
    comentario.dispatchEvent(new Event('input'));
    enviarFormulario();
    expect(host.textContent).toContain('El comentario debe tener al menos 8 caracteres.');
    backend.expectNone((request) => request.method === 'POST');

    comentario.value = '  Excelente atención  ';
    comentario.dispatchEvent(new Event('input'));
    form.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    enviarFormulario();
    expect(host.textContent).toContain('¿Publicar tu reseña?');
    expect(host.textContent).toContain('Empleado: Ana Pérez');
    const publicar = botonResenia('Publicar reseña')!;
    publicar.click();
    publicar.click();
    const peticion = backend.expectOne((request) =>
      request.method === 'POST' && request.url.endsWith('/turnos/9/resenia'),
    );
    expect(peticion.request.body).toEqual({
      puntuacion: 5, comentario: 'Excelente atención', incluirEmpleado: true,
    });
    peticion.flush('Reseña guardada');
    backend.expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({
        ...DETALLE,
        fechaHora: TURNO.fechaTurno,
        estadoTurno: 'REALIZADO',
        resenia: { puntuacion: 5, comentario: 'Excelente atención', fechaResenia: '2026-12-01' },
      });
    fixture.detectChanges();

    expect(host.textContent).toContain('Tu reseña fue publicada.');
    expect(host.textContent).toContain('Excelente atención');
    expect(botonResenia('Publicar reseña')).toBeUndefined();
  });

  it('oculta la publicación si el turno ya tiene una reseña', () => {
    abrirDetalleClienteConFecha('REALIZADO', fechaLocalEnHoras(-24), 20, {
      puntuacion: 4, comentario: 'Muy buen turno', fechaResenia: '2026-12-01',
    });
    expect(host.textContent).toContain('Muy buen turno');
    expect(botonResenia('Publicar reseña')).toBeUndefined();
  });

  it('permite reseñar al empleador titular desde el detalle de la sucursal', () => {
    fixture.componentRef.setInput('rol', 'EMPLEADOR');
    fixture.componentRef.setInput('turno', { ...TURNO, estadoTurno: 'REALIZADO' });
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush({ ...DETALLE, estadoTurno: 'REALIZADO', esClientePropietario: true });
    fixture.detectChanges();
    expect(botonResenia('Publicar reseña')).toBeDefined();
  });

  it('permite publicar sin comentario y reintentar sin perder la puntuación', () => {
    abrirDetalleClienteConFecha('REALIZADO', fechaLocalEnHoras(-24));
    botonResenia('Publicar reseña')!.click();
    fixture.detectChanges();
    const form = host.querySelector<HTMLFormElement>('form')!;
    form.querySelector<HTMLInputElement>('input[value="4"]')!.click();
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    const esPublicacion = (request: { method: string; url: string }) =>
      request.method === 'POST' && request.url.endsWith('/turnos/9/resenia');
    botonResenia('Publicar reseña')!.click();
    backend.expectOne(esPublicacion).flush('Error', { status: 500, statusText: 'Error interno' });
    fixture.detectChanges();
    expect(host.textContent).toContain('No pudimos publicar tu reseña.');
    expect(host.textContent).toContain('Puntuación: 4 de 5');

    botonResenia('Publicar reseña')!.click();
    const reintento = backend.expectOne(esPublicacion);
    expect(reintento.request.body).toEqual({ puntuacion: 4, comentario: null, incluirEmpleado: false });
    reintento.flush('Reseña guardada');
    backend.expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({ ...DETALLE, estadoTurno: 'REALIZADO', resenia: { puntuacion: 4, comentario: null } });
    fixture.detectChanges();
    expect(host.textContent).toContain('Tu reseña fue publicada.');
  });

  it.each(['PENDIENTE', 'CONFIRMADO', 'CANCELADO', 'PAGO_RECHAZADO'] as const)(
    'oculta la publicación para un turno propio %s',
    (estado) => {
      abrirDetalleClienteConFecha(estado, fechaLocalEnHoras(-24));
      expect(botonResenia('Publicar reseña')).toBeUndefined();
      expect(host.textContent).toContain('No se puede publicar una reseña porque el turno aún no ha finalizado');
    },
  );

  it.each(['EMPLEADO', 'EMPLEADOR'] as const)('no permite al %s reseñar un turno de sucursal', (rol) => {
    fixture.componentRef.setInput('rol', rol);
    fixture.componentRef.setInput('turno', { ...TURNO, estadoTurno: 'REALIZADO' });
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush({ ...DETALLE, estadoTurno: 'REALIZADO' });
    fixture.detectChanges();
    expect(botonResenia('Publicar reseña')).toBeUndefined();
    expect(host.textContent).toContain('Todavía no se ha publicado una reseña');
  });

  it('no habilita el formulario usando el resumen si el detalle propio devuelve 403', () => {
    fixture.componentRef.setInput('rol', 'CLIENTE');
    fixture.componentRef.setInput('turno', { ...TURNO, estadoTurno: 'REALIZADO' });
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(botonResenia('Publicar reseña')).toBeUndefined();
  });

  it('habilita al cliente a cancelar un turno confirmado con más de 6 horas de anticipación', () => {
    abrirDetalleClienteConFecha('CONFIRMADO', fechaLocalEnHoras(8));

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--cancelar');
    expect(boton).not.toBeNull();
    expect(boton?.textContent).toContain('Cancelar turno');
    expect(boton?.disabled).toBe(false);
  });

  it('habilita al cliente a cancelar un turno pendiente sin importar la anticipación', () => {
    abrirDetalleClienteConFecha('PENDIENTE', fechaLocalEnHoras(0.5));

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--cancelar');
    expect(boton).not.toBeNull();
    expect(boton?.disabled).toBe(false);
    expect(host.textContent).not.toContain('faltan menos de 6 horas');
  });

  it('habilita al cliente a cancelar un turno pendiente aunque ya haya comenzado', () => {
    abrirDetalleClienteConFecha('PENDIENTE', fechaLocalEnHoras(-1));

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--cancelar');
    expect(boton).not.toBeNull();
    expect(boton?.disabled).toBe(false);
    expect(host.textContent).not.toContain('El turno ya comenzó');
  });

  it('bloquea la cancelación del cliente con el motivo cuando faltan menos de 6 horas', () => {
    abrirDetalleClienteConFecha('CONFIRMADO', fechaLocalEnHoras(3));

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--cancelar');
    expect(boton?.disabled).toBe(true);
    expect(host.textContent).toContain(
      'No podés cancelar este turno porque faltan menos de 6 horas para su inicio',
    );
  });

  it('bloquea la cancelación del cliente cuando el turno ya comenzó', () => {
    abrirDetalleClienteConFecha('CONFIRMADO', fechaLocalEnHoras(-1));

    const boton = host.querySelector<HTMLButtonElement>('.accion__boton--cancelar');
    expect(boton?.disabled).toBe(true);
    expect(host.textContent).toContain('El turno ya comenzó y no se puede cancelar');
  });

  it('oculta la cancelación del cliente para turnos cerrados', () => {
    abrirDetalleClienteConFecha('CANCELADO', fechaLocalEnHoras(48));

    expect(host.querySelector('.accion__boton--cancelar')).toBeNull();
  });

  it('confirma la cancelación del cliente, refresca el detalle y avisa el nuevo estado', () => {
    abrirDetalleClienteConFecha('CONFIRMADO', fechaLocalEnHoras(8));
    const actualizado = vi.fn();
    fixture.componentInstance.turnoActualizado.subscribe(actualizado);

    host.querySelector<HTMLButtonElement>('.accion__boton--cancelar')?.click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.accion__boton--confirmar')?.click();
    fixture.detectChanges();

    backend
      .expectOne(
        (request) =>
          request.url.endsWith('/turnos/cancelar/9') && request.method === 'DELETE',
      )
      .flush('Se canceló el turno correctamente');
    fixture.detectChanges();

    backend
      .expectOne((request) => request.url.endsWith('/turnos/propios/detalles/9'))
      .flush({
        fechaReserva: '2026-12-01T10:00:00',
        fechaHora: fechaLocalEnHoras(8),
        estadoTurno: 'CANCELADO',
        cliente: DETALLE.cliente,
        empleado: { nombre: DETALLE.empleado.nombre, apellido: DETALLE.empleado.apellido },
        servicio: DETALLE.servicio,
        resenia: null,
        sucursal: DETALLE.sucursal,
        empleadoActivo: true,
        empleadoPerteneceASucursal: true,
        sucursalActiva: true,
        minutosVencimientoPago: 20,
      });
    fixture.detectChanges();

    expect(actualizado).toHaveBeenCalledWith({ id: 9, estadoTurno: 'CANCELADO' });
    expect(host.textContent).toContain('Se canceló el turno correctamente');
  });

  it('mantiene la cancelación del empleador sólo para turnos confirmados', () => {
    fixture.componentRef.setInput('turno', TURNO);
    fixture.detectChanges();
    backend
      .expectOne((request) => request.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush(DETALLE);
    fixture.detectChanges();

    expect(host.querySelector<HTMLButtonElement>('.accion__boton--cancelar')?.disabled).toBe(
      false,
    );
  });
});
