import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../../http/error-handling-context';
import { CierresExcepcionalesModal } from './cierres-excepcionales-modal';

describe('Cierres excepcionales (SCRUM-375)', () => {
  const AVISO =
    'AVISO! Si se decide cerrar un dia en el que la sucursal ya tiene turnos designados, se cancelaran todos';
  const DESCRIPCION =
    'Marca los días que la sucursal no va a estar abierta por algún inconveniente';

  let fixture: ComponentFixture<CierresExcepcionalesModal>;
  let backend: HttpTestingController;
  let host: HTMLElement;

  function crear(): void {
    fixture = TestBed.createComponent(CierresExcepcionalesModal);
    backend = TestBed.inject(HttpTestingController);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('abierto', true);
    fixture.componentRef.setInput('sucursalId', 7);
    fixture.detectChanges();
  }

  function responderCarga(fechas: readonly string[] = []): void {
    const peticion = backend.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url.endsWith('/sucursales/7/cierres-excepcionales'),
    );
    expect(peticion.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    peticion.flush({ fechas: [...fechas] });
    fixture.detectChanges();
  }

  function dias(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('button.calendario__dia'));
  }

  function dia(numero: number): HTMLButtonElement {
    const encontrado = dias().find((boton) => boton.textContent?.trim() === `${numero}`);
    if (!encontrado) throw new Error(`No se encontró el día ${numero}`);
    return encontrado;
  }

  /** Clave `YYYY-MM-DD` del mes actualmente visible en el calendario. */
  function clave(numero: number): string {
    const mes = (fixture.componentInstance as unknown as { mesVisible: () => Date }).mesVisible();
    return `${mes.getFullYear()}-${`${mes.getMonth() + 1}`.padStart(2, '0')}-${`${numero}`.padStart(2, '0')}`;
  }

  function guardar(): HTMLButtonElement {
    const boton = host.querySelector<HTMLButtonElement>('button.cierres__guardar');
    if (!boton) throw new Error('No se encontró el botón Guardar cambios');
    return boton;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CierresExcepcionalesModal],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    crear();
  });

  afterEach(() => {
    backend.verify();
    fixture.destroy();
  });

  it('muestra el título, la descripción, el aviso y semanas de siete días', () => {
    responderCarga([]);

    expect(host.textContent).toContain('Cierres excepcionales');
    expect(host.textContent).toContain(DESCRIPCION);
    expect(host.textContent).toContain(AVISO);
    expect(host.querySelector('.cierres__aviso')?.getAttribute('role')).toBe('note');

    const filas = Array.from(host.querySelectorAll<HTMLElement>('.calendario__semana'));
    expect(filas.length).toBeGreaterThanOrEqual(5);
    expect(filas.every((fila) => fila.children.length === 7)).toBe(true);

    const mes = (fixture.componentInstance as unknown as { mesVisible: () => Date }).mesVisible();
    const cantidadDias = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    expect(dias().length).toBe(cantidadDias);
  });

  it('resalta los días elegidos y habilita Guardar cambios en verde sólo con cambios', () => {
    responderCarga([]);

    expect(guardar().disabled).toBe(true);
    expect(guardar().classList.contains('ds-btn--success')).toBe(false);

    dia(5).click();
    fixture.detectChanges();

    expect(dia(5).getAttribute('aria-pressed')).toBe('true');
    expect(dia(5).classList.contains('calendario__dia--seleccionado')).toBe(true);
    expect(guardar().disabled).toBe(false);
    expect(guardar().classList.contains('ds-btn--success')).toBe(true);

    dia(5).click();
    fixture.detectChanges();

    expect(dia(5).getAttribute('aria-pressed')).toBe('false');
    expect(guardar().disabled).toBe(true);
    expect(guardar().classList.contains('ds-btn--success')).toBe(false);
  });

  it('permite cerrar días no hábiles y conserva la selección al cambiar de mes', () => {
    responderCarga([]);

    const mes = (fixture.componentInstance as unknown as { mesVisible: () => Date }).mesVisible();
    let finDeSemana = 1;
    while (![0, 6].includes(new Date(mes.getFullYear(), mes.getMonth(), finDeSemana).getDay())) {
      finDeSemana += 1;
    }

    dia(finDeSemana).click();
    fixture.detectChanges();
    expect(dia(finDeSemana).getAttribute('aria-pressed')).toBe('true');

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')?.click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')?.click();
    fixture.detectChanges();

    expect(dia(finDeSemana).getAttribute('aria-pressed')).toBe('true');
    expect(guardar().disabled).toBe(false);
  });

  it('envía el conjunto completo una sola vez y bloquea un segundo envío', () => {
    responderCarga([]);
    let guardado = false;
    fixture.componentInstance.guardado.subscribe(() => (guardado = true));

    dia(9).click();
    dia(4).click();
    fixture.detectChanges();
    guardar().click();
    fixture.detectChanges();
    guardar().click();
    fixture.detectChanges();

    const peticiones = backend.match(
      (request) => request.method === 'PUT' && request.url.endsWith('/cierres-excepcionales'),
    );
    expect(peticiones.length).toBe(1);
    expect(peticiones[0].request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    const esperadas = [clave(4), clave(9)].sort();
    expect(peticiones[0].request.body).toEqual({ fechas: esperadas });

    peticiones[0].flush({ fechas: esperadas });
    fixture.detectChanges();

    expect(guardado).toBe(true);
    expect(guardar().disabled).toBe(true);
    expect(host.textContent).toContain('Cierres excepcionales guardados');
  });

  it('conserva los cambios pendientes cuando falla el guardado', () => {
    responderCarga([]);

    dia(8).click();
    fixture.detectChanges();
    guardar().click();
    fixture.detectChanges();

    backend
      .expectOne(
        (request) => request.method === 'PUT' && request.url.endsWith('/cierres-excepcionales'),
      )
      .flush('No se pudo guardar', { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expect(host.querySelector('.cierres__error')?.getAttribute('role')).toBe('alert');
    expect(host.textContent).toContain('No se pudo guardar');
    expect(dia(8).getAttribute('aria-pressed')).toBe('true');
    expect(guardar().disabled).toBe(false);
  });

  it('recupera del backend las fechas persistidas al volver a abrir', () => {
    responderCarga([]);
    fixture.destroy();
    crear();

    const persistida = clave(12);
    responderCarga([persistida]);

    expect(dia(12).getAttribute('aria-pressed')).toBe('true');
    expect(guardar().disabled).toBe(true);
  });

  it('muestra un error inline cuando falla la consulta inicial', () => {
    const peticion = backend.expectOne(
      (request) => request.method === 'GET' && request.url.endsWith('/cierres-excepcionales'),
    );
    peticion.flush('Fallo interno', { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect(host.querySelector('.cierres__error')?.getAttribute('role')).toBe('alert');
    expect(host.textContent).toContain('No pudimos cargar los cierres excepcionales');
  });
});
