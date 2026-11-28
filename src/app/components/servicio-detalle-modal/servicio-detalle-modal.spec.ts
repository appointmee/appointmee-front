import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { authService } from '../../services/auth-service';
import { ServicioDetalleModal } from './servicio-detalle-modal';

const SERVICIO = {
  id: 12,
  nombre: 'Corte',
  descripcion: 'Desc',
  duracion: 30,
  precio: 1000,
  fotoPerfil: null,
  puntuacion: null,
  cantidadPuntuaciones: 0,
};

function empleados(total: number, asignados: number[] = []) {
  return Array.from({ length: total }, (_, i) => {
    const id = i + 1;
    return { id, nombre: `Nombre${id}`, apellido: `Apellido${id}`, asignado: asignados.includes(id) };
  });
}

describe('ServicioDetalleModal - asignaciones', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<ServicioDetalleModal>>;
  let backend: HttpTestingController;
  let host: HTMLElement;
  let authMock: { tieneAlgunRol: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    authMock = { tieneAlgunRol: vi.fn().mockReturnValue(true) };
    await TestBed.configureTestingModule({
      imports: [ServicioDetalleModal],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: authService, useValue: authMock },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ServicioDetalleModal);
    backend = TestBed.inject(HttpTestingController);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    backend.verify();
    fixture.destroy();
  });

  function abrirDetalle(servicio = SERVICIO) {
    fixture.componentRef.setInput('servicioId', servicio.id);
    fixture.detectChanges();
    backend.expectOne((r) => r.url.endsWith(`/servicios/${servicio.id}`)).flush(servicio);
    fixture.detectChanges();
  }

  function clickTexto(texto: string) {
    const btn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      (b.textContent ?? '').includes(texto),
    );
    btn?.click();
    fixture.detectChanges();
  }

  it('muestra botón Empleados para empleador y abre modal con asignaciones', async () => {
    abrirDetalle();
    clickTexto('Empleados');
    backend.expectOne((r) => r.url.endsWith('/servicios/12/empleados-asignaciones')).flush(empleados(3, [2]));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.textContent).toContain('Seleccioná qué empleados pueden atender este servicio');
    const checks = host.querySelectorAll<HTMLInputElement>('.asignaciones__lista input[type="checkbox"]');
    expect(checks.length).toBe(3);
    expect(checks[1].checked).toBe(true);
  });

  it('pagina de a 5, conserva selecciones entre páginas y guarda set final completo', async () => {
    abrirDetalle();
    clickTexto('Empleados');
    backend.expectOne((r) => r.url.endsWith('/servicios/12/empleados-asignaciones')).flush(empleados(6, [1, 6]));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    let checks = host.querySelectorAll<HTMLInputElement>('.asignaciones__lista input[type="checkbox"]');
    expect(checks.length).toBe(5);
    expect(checks[0].checked).toBe(true);
    checks[0].click(); fixture.detectChanges();
    checks[1].click(); fixture.detectChanges();

    clickTexto('Siguiente');
    fixture.detectChanges();
    checks = host.querySelectorAll<HTMLInputElement>('.asignaciones__lista input[type="checkbox"]');
    expect(checks.length).toBe(1);
    expect(checks[0].checked).toBe(true);

    clickTexto('Anterior');
    fixture.detectChanges();
    checks = host.querySelectorAll<HTMLInputElement>('.asignaciones__lista input[type="checkbox"]');
    expect(checks[0].checked).toBe(false);
    expect(checks[1].checked).toBe(true);

    clickTexto('Guardar');
    const put = backend.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/servicios/12/empleados-asignaciones'));
    expect(put.request.body.empleadosIds).toEqual(expect.arrayContaining([2, 6]));
    expect(put.request.body.empleadosIds.length).toBe(2);
    put.flush('ok');
    fixture.detectChanges();
    backend.expectOne((r) => r.method === 'GET' && r.url.endsWith('/servicios/12/empleados-asignaciones')).flush(empleados(6, [2, 6]));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.textContent).toContain('Las asignaciones se guardaron correctamente.');
  });

  it('reabrir refleja estado persistido', async () => {
    abrirDetalle();
    clickTexto('Empleados');
    backend.expectOne((r) => r.url.endsWith('/servicios/12/empleados-asignaciones')).flush(empleados(2, [1]));
    fixture.detectChanges();
    clickTexto('Cancelar');
    fixture.detectChanges();
    clickTexto('Empleados');
    backend.expectOne((r) => r.url.endsWith('/servicios/12/empleados-asignaciones')).flush(empleados(2, [2]));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const checks = host.querySelectorAll<HTMLInputElement>('.asignaciones__lista input[type="checkbox"]');
    expect(checks[0].checked).toBe(false);
    expect(checks[1].checked).toBe(true);
  });

  it('no muestra paginación si hay 5 o menos', async () => {
    abrirDetalle();
    clickTexto('Empleados');
    backend.expectOne((r) => r.url.endsWith('/servicios/12/empleados-asignaciones')).flush(empleados(5));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('.asignaciones__paginacion')).toBeNull();
  });
});
