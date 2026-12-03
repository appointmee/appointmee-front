import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../../http/error-handling-context';
import { CierresExcepcionalesModal } from './cierres-excepcionales-modal';

describe('Cierres excepcionales (SCRUM-375)', () => {
  const AVISO =
    'AVISO! Si se decide cerrar un dia en el que la sucursal ya tiene turnos designados, se cancelaran todos';
  const DESCRIPCION =
    'Marca los días que la sucursal no va a estar abierta por algún inconveniente';
  const HOY = new Date(2026, 0, 1, 12);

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

  /** Descarta la instancia actual y crea otra con una fecha distinta. */
  function recrearConFecha(fecha: Date): void {
    fixture.destroy();
    vi.setSystemTime(fecha);
    crear();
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

  function flecha(etiqueta: string): HTMLButtonElement {
    const boton = host.querySelector<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`);
    if (!boton) throw new Error(`No se encontró la flecha ${etiqueta}`);
    return boton;
  }

  function avanzarMeses(cantidad: number): void {
    for (let i = 0; i < cantidad; i += 1) {
      flecha('Mes siguiente').click();
      fixture.detectChanges();
    }
  }

  function mesVisible(): Date {
    return (fixture.componentInstance as unknown as { mesVisible: () => Date }).mesVisible();
  }

  /** Clave `YYYY-MM-DD` del mes actualmente visible en el calendario. */
  function clave(numero: number): string {
    const mes = mesVisible();
    return `${mes.getFullYear()}-${`${mes.getMonth() + 1}`.padStart(2, '0')}-${`${numero}`.padStart(2, '0')}`;
  }

  function guardar(): HTMLButtonElement {
    const boton = host.querySelector<HTMLButtonElement>('button.cierres__guardar');
    if (!boton) throw new Error('No se encontró el botón Guardar cambios');
    return boton;
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(HOY);
    await TestBed.configureTestingModule({
      imports: [CierresExcepcionalesModal],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    crear();
  });

  afterEach(() => {
    backend.verify();
    fixture.destroy();
    vi.useRealTimers();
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

    const mes = mesVisible();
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

    const mes = mesVisible();
    let finDeSemana = 1;
    while (![0, 6].includes(new Date(mes.getFullYear(), mes.getMonth(), finDeSemana).getDay())) {
      finDeSemana += 1;
    }

    dia(finDeSemana).click();
    fixture.detectChanges();
    expect(dia(finDeSemana).getAttribute('aria-pressed')).toBe('true');

    flecha('Mes siguiente').click();
    fixture.detectChanges();
    flecha('Mes anterior').click();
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

  it('no permite navegar a meses anteriores al mes actual', () => {
    responderCarga([]);

    const mesInicial = mesVisible().getTime();
    expect(flecha('Mes anterior').disabled).toBe(true);

    flecha('Mes anterior').click();
    fixture.detectChanges();

    expect(mesVisible().getTime()).toBe(mesInicial);
  });

  it('limita la navegación y los días al último mes del rango de seis meses', () => {
    responderCarga([]);
    avanzarMeses(6);

    const ultimoMes = mesVisible();
    expect(ultimoMes.getFullYear()).toBe(2026);
    expect(ultimoMes.getMonth()).toBe(6);
    expect(flecha('Mes siguiente').disabled).toBe(true);
    expect(flecha('Mes anterior').disabled).toBe(false);

    expect(dia(1).disabled).toBe(false);
    expect(dia(2).disabled).toBe(true);

    dia(2).click();
    fixture.detectChanges();
    expect(dia(2).getAttribute('aria-pressed')).toBe('false');
    expect(guardar().disabled).toBe(true);

    dia(1).click();
    fixture.detectChanges();
    expect(dia(1).getAttribute('aria-pressed')).toBe('true');
    expect(guardar().disabled).toBe(false);

    flecha('Mes siguiente').click();
    fixture.detectChanges();
    expect(mesVisible().getTime()).toBe(ultimoMes.getTime());
  });

  it('deshabilita los días pasados dentro del mes actual cuando hoy no es el primero', () => {
    responderCarga([]);
    recrearConFecha(new Date(2026, 0, 15, 12));
    responderCarga([]);

    expect(dia(14).disabled).toBe(true);
    expect(dia(15).disabled).toBe(false);

    dia(14).click();
    fixture.detectChanges();
    expect(dia(14).getAttribute('aria-pressed')).toBe('false');

    dia(15).click();
    fixture.detectChanges();
    expect(dia(15).getAttribute('aria-pressed')).toBe('true');
    expect(dia(15).classList.contains('calendario__dia--seleccionado')).toBe(true);
    expect(guardar().disabled).toBe(false);
    expect(flecha('Mes anterior').disabled).toBe(true);
  });

  it('calcula el límite de seis meses cruzando de año', () => {
    responderCarga([]);
    recrearConFecha(new Date(2026, 7, 10, 12));
    responderCarga([]);

    avanzarMeses(6);

    const ultimoMes = mesVisible();
    expect(ultimoMes.getFullYear()).toBe(2027);
    expect(ultimoMes.getMonth()).toBe(1);
    expect(flecha('Mes siguiente').disabled).toBe(true);
    expect(dia(10).disabled).toBe(false);
    expect(dia(11).disabled).toBe(true);
  });

  it('conserva al guardar los cierres históricos que quedan fuera del rango visible', () => {
    const historicos = ['2025-12-20', '2026-01-10', '2026-07-20'];
    responderCarga(historicos);

    dia(5).click();
    fixture.detectChanges();
    guardar().click();
    fixture.detectChanges();

    const peticion = backend.expectOne(
      (request) => request.method === 'PUT' && request.url.endsWith('/cierres-excepcionales'),
    );
    expect(peticion.request.body).toEqual({
      fechas: ['2025-12-20', '2026-01-05', '2026-01-10', '2026-07-20'],
    });
    peticion.flush({
      fechas: ['2025-12-20', '2026-01-05', '2026-01-10', '2026-07-20'],
    });
    fixture.detectChanges();
    expect(guardar().disabled).toBe(true);
  });
});
