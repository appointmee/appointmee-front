import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TurnoDetalleModal],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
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
});
