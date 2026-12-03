import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { authService } from '../../services/auth-service';
import { SucursalDetalleModal } from './sucursal-detalle-modal';

const DETALLE = {
  id: 7,
  nombre: 'Sucursal Centro',
  direccion: 'Calle Falsa 123',
  telefono: null,
  descripcion: null,
  fechaCreacion: null,
  categoria: null,
  horaApertura: null,
  horaCierre: null,
  diasApertura: ['MONDAY'],
  puntuacion: null,
  cantidadPuntuaciones: null,
  fotoPerfil: null,
};

describe('Acceso a cierres excepcionales desde el detalle (SCRUM-375)', () => {
  let fixture: ComponentFixture<SucursalDetalleModal>;
  let backend: HttpTestingController;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SucursalDetalleModal],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: authService, useValue: { tieneAlgunRol: () => true } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SucursalDetalleModal);
    backend = TestBed.inject(HttpTestingController);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('sucursalId', 7);
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/sucursales/7')).flush(DETALLE);
    fixture.detectChanges();
  });

  afterEach(() => {
    backend.verify();
    fixture.destroy();
  });

  function botonCierres(): HTMLButtonElement {
    const boton = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      (elemento) => elemento.textContent?.trim() === 'Cierres excepcionales',
    );
    if (!boton) throw new Error('No se encontró el botón Cierres excepcionales');
    return boton;
  }

  it('ubica el botón debajo de la foto sin alterar las acciones del pie', () => {
    const boton = botonCierres();
    const imagen = host.querySelector<HTMLImageElement>('.detalle__media img');
    const envoltorio = host.querySelector<HTMLElement>('.detalle__foto');

    expect(envoltorio?.contains(imagen ?? null)).toBe(true);
    expect(envoltorio?.contains(boton)).toBe(true);
    expect(boton.previousElementSibling?.classList.contains('detalle__media')).toBe(true);

    const pie = host.querySelector<HTMLElement>('.detalle__acciones');
    expect(pie?.children.length).toBe(3);
  });

  it('abre el gestor de cierres sin cerrar el detalle de la sucursal', () => {
    let cerrado = false;
    fixture.componentInstance.cerrar.subscribe(() => (cerrado = true));

    botonCierres().click();
    fixture.detectChanges();

    backend
      .expectOne(
        (request) =>
          request.method === 'GET' && request.url.endsWith('/sucursales/7/cierres-excepcionales'),
      )
      .flush({ fechas: [] });
    fixture.detectChanges();

    expect(host.querySelector('app-cierres-excepcionales-modal')).not.toBeNull();
    expect(host.textContent).toContain('Cierres excepcionales');

    host.querySelector<HTMLButtonElement>('.detalle__cerrar')?.click();
    fixture.detectChanges();

    expect(cerrado).toBe(false);
  });

  it('no ofrece el gestor a administradores', () => {
    fixture.componentRef.setInput('modo', 'administrador');
    fixture.detectChanges();

    expect(host.querySelector('.detalle__boton-cierres')).toBeNull();
  });
});
