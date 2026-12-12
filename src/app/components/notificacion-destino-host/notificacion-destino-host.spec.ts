import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { authService } from '../../services/auth-service';
import { NotificacionAccionService } from '../../services/notificacion-accion.service';
import { NotificacionDestinoHost } from './notificacion-destino-host';

const INVITACION = {
  id: 9, estadoSolicitud: 'PENDIENTE', fechaSolicitud: '2026-12-01',
  empleado: { id: 3, nombre: 'Ana', apellido: 'Pérez', email: 'ana@example.com', urlFotoPerfil: null },
  sucursal: { id: 5, nombre: 'Sucursal Centro', categoria: 'PELUQUERIA', fotoPerfil: null,
    puntuacion: null, cantidadPuntuaciones: 0 },
};

describe('NotificacionDestinoHost', () => {
  let backend: HttpTestingController;
  let fixture: ReturnType<typeof TestBed.createComponent<NotificacionDestinoHost>>;
  let roles: string[];

  beforeEach(() => {
    roles = ['CLIENTE'];
    TestBed.configureTestingModule({
      imports: [NotificacionDestinoHost],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: authService, useValue: { tieneAlgunRol: (rol: string) => roles.includes(rol) } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificacionDestinoHost);
  });

  afterEach(() => backend.verify());

  it('abre el turno de la reseña como empleador y desplaza el modal sin navegar', () => {
    roles = ['EMPLEADOR'];
    TestBed.inject(NotificacionAccionService).abrirTurno(9, true);
    fixture.detectChanges();
    backend.expectOne(r => r.url.endsWith('/conversaciones/turno/9/acceso'))
      .flush({ puedeAcceder: false });
    const host = fixture.nativeElement as HTMLElement;
    const modal = host.querySelector<HTMLElement>('[role="dialog"]')!;
    Object.defineProperty(modal, 'scrollHeight', { value: 600 });
    backend.expectOne(r => r.url.endsWith('/turnos/de-sucursal/detalles/9'))
      .flush({
        id: 9, estadoTurno: 'REALIZADO', fechaTurno: '2026-12-01T10:00:00', cliente: { nombre: 'Luis', apellido: 'Paz' },
        empleado: INVITACION.empleado, servicio: { nombre: 'Corte', precio: '1000', duracion: 30 },
        resenia: { puntuacion: 5, comentario: 'Excelente servicio', fechaResenia: '2026-12-01' },
        sucursalActiva: true, empleadoActivo: true, empleadoPerteneceASucursal: true,
      });
    fixture.detectChanges();
    expect(modal.textContent).toContain('Excelente servicio');
    expect(modal.scrollTop).toBe(600);
    expect(TestBed.inject(Router).url).toBe('/');
  });

  function abrirInvitacion(esInvitado: boolean): void {
    TestBed.inject(NotificacionAccionService).abrirInvitacion(9);
    fixture.detectChanges();
    backend.expectOne(r => r.url.endsWith('/solicitudes-empleado/9/detalles'))
      .flush({ ...INVITACION, esInvitado });
    fixture.detectChanges();
  }

  it('abre la invitación recibida, permite aceptarla y recarga sin navegar', () => {
    abrirInvitacion(true);
    const host = fixture.nativeElement as HTMLElement;
    const aceptar = host.querySelector<HTMLButtonElement>('.notif-solicitud-modal__acciones button:last-child')!;
    expect(aceptar.textContent).toContain('Aceptar invitación');
    aceptar.click();
    backend.expectOne(r => r.method === 'PATCH' && r.url.endsWith('/solicitudes-empleado/9/aprobar')).flush('OK');
    backend.expectOne(r => r.url.endsWith('/solicitudes-empleado/9/detalles'))
      .flush({ ...INVITACION, estadoSolicitud: 'APROBADA', esInvitado: true });
    fixture.detectChanges();
    expect(host.textContent).toContain('La invitación fue aceptada');
    expect(host.querySelector('.notif-solicitud-modal__acciones')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('muestra la invitación al empleador sin ofrecerle responderla', () => {
    roles = ['CLIENTE', 'EMPLEADOR'];
    abrirInvitacion(false);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-solicitud-empleado-detalle')?.textContent).toContain('Empleado invitado');
    expect(host.querySelector('.notif-solicitud-modal__acciones')).toBeNull();
  });

  it.each([true, false])('abre una solicitud de sucursal y valida las acciones del admin: %s', admin => {
    if (admin) roles = ['ADMINISTRADOR'];
    const solicitud = {
      id: 9, motivo: 'Quiero abrir una sucursal', fechaSolicitud: '2026-12-01',
      estado: 'PENDIENTE', usuario: INVITACION.empleado,
    };
    TestBed.inject(NotificacionAccionService).abrirSolicitud(9);
    fixture.detectChanges();
    backend.expectOne(r => r.url.endsWith('/solicitudes-empleador/9/detalles')).flush(solicitud);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-solicitud-empleador-detalle')?.textContent)
      .toContain('Quiero abrir una sucursal');
    const aprobar = host.querySelector<HTMLButtonElement>('.notif-solicitud-modal__acciones button:last-child');
    if (admin) {
      expect(aprobar?.textContent).toContain('Aprobar solicitud');
      aprobar!.click();
      backend.expectOne(r => r.method === 'PATCH' && r.url.endsWith('/solicitudes-empleador/9/aprobar')).flush('OK');
      backend.expectOne(r => r.url.endsWith('/solicitudes-empleador/9/detalles'))
        .flush({ ...solicitud, estado: 'APROBADA' });
      fixture.detectChanges();
    }
    expect(host.querySelector('.notif-solicitud-modal__acciones')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
