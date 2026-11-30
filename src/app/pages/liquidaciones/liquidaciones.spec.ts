import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../../http/error-handling-context';
import type { PagoDetalleDTO } from '../../models/pago';
import { Liquidaciones } from './liquidaciones';

const PAGO: PagoDetalleDTO = {
  id: 55,
  turnoId: 22,
  fechaTurno: '2026-12-01T10:00:00',
  nombreServicio: 'Corte de pelo',
  sucursalId: 3,
  nombreSucursal: 'Sucursal Centro',
  monto: '1500.00',
  moneda: 'ARS',
  paymentState: 'CAPTURED',
  settlementState: 'HELD_POLICY',
  providerPaymentId: 'MP-55',
  externalReference: 'EXT-55',
  createdAt: '2026-11-20T09:00:00',
  capturedAt: '2026-11-20T09:05:00',
};

const PAGO_OTRA_SUCURSAL: PagoDetalleDTO = {
  ...PAGO,
  id: 56,
  turnoId: 23,
  sucursalId: 9,
  nombreSucursal: 'Sucursal Norte',
  monto: 2500,
  settlementState: 'NOT_DUE',
};

describe('Liquidaciones (US-PAGO-C08)', () => {
  let fixture: ComponentFixture<Liquidaciones>;
  let backend: HttpTestingController;
  let html: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Liquidaciones],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(Liquidaciones);
    html = fixture.nativeElement as HTMLElement;
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  function botonDe(pagoId: number, texto: string): HTMLButtonElement | null {
    return (
      Array.from(html.querySelectorAll<HTMLButtonElement>('button[aria-label]')).find(
        (boton) =>
          boton.getAttribute('aria-label')?.includes(`pago ${pagoId}`) &&
          boton.textContent?.includes(texto),
      ) ?? null
    );
  }

  it('muestra el estado del cobro y el de la liquidación por separado', () => {
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([PAGO]);
    fixture.detectChanges();

    expect(html.querySelector('[data-case="payment-state"]')?.textContent).toContain('Cobrado');
    expect(html.querySelector('[data-case="settlement-state"]')?.textContent).toContain('Retenido');
    expect(html.textContent).not.toContain('Liquidado');
    expect(html.textContent).toContain('El dinero aún no fue transferido');
  });

  it('muestra skeleton con aria-busy durante la carga', () => {
    fixture.detectChanges();

    expect(html.querySelector('.liquidaciones__cargando')?.getAttribute('aria-busy')).toBe('true');
    expect(html.querySelectorAll('ds-skeleton').length).toBeGreaterThan(0);

    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([]);
    fixture.detectChanges();
    expect(html.querySelector('.liquidaciones__cargando')).toBeNull();
  });

  it('muestra error inline y permite reintentar', () => {
    fixture.detectChanges();
    backend
      .expectOne((request) => request.url.endsWith('/pagos/mios'))
      .flush('falló', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos cargar tus liquidaciones',
    );

    html.querySelector<HTMLButtonElement>('ds-alert button')?.click();
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([]);
    fixture.detectChanges();

    expect(html.querySelector('ds-alert')).toBeNull();
    expect(html.textContent).toContain('Todavía no hay pagos para mostrar.');
  });

  it('distingue el error sin conexión del error del servidor', () => {
    fixture.detectChanges();
    backend
      .expectOne((request) => request.url.endsWith('/pagos/mios'))
      .flush('sin red', { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')?.textContent).toContain('Sin conexión');
    expect(html.querySelector('[role="alert"]')?.textContent).not.toContain(
      'No pudimos cargar tus liquidaciones',
    );
  });

  it('agrupa los pagos por sucursal y muestra el total de cada una', () => {
    fixture.detectChanges();
    backend
      .expectOne((request) => request.url.endsWith('/pagos/mios'))
      .flush([PAGO, PAGO_OTRA_SUCURSAL]);
    fixture.detectChanges();

    const titulos = Array.from(html.querySelectorAll('.sucursal h2')).map((nodo) =>
      nodo.textContent?.trim(),
    );
    expect(titulos).toEqual(['Sucursal Centro', 'Sucursal Norte']);
    expect(html.querySelector('.sucursal__cabecera')?.textContent).toContain('1.500,00');
    expect(html.querySelectorAll('.liquidaciones__lista .pago')).toHaveLength(2);
  });

  it('ofrece reintentar desde el estado vacío y lo anuncia', () => {
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([]);
    fixture.detectChanges();

    const region = html.querySelector('[role="status"][aria-live="polite"]');
    expect(region?.textContent).toContain('Se cargaron 0 pagos.');

    html.querySelector<HTMLButtonElement>('.ds-empty button')?.click();
    fixture.detectChanges();
    const reintentos = backend.match((request) => request.url.endsWith('/pagos/mios'));
    expect(reintentos).toHaveLength(1);
    reintentos[0]!.flush([]);
    fixture.detectChanges();
  });

  it('permite reconsultar el estado de un pago y bloquea el doble clic', async () => {
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([PAGO]);
    fixture.detectChanges();

    const boton = botonDe(55, 'Consultar estado')!;
    expect(boton).toBeTruthy();
    boton.click();
    fixture.detectChanges();
    boton.click();
    fixture.detectChanges();

    const consultas = backend.match((request) => request.url.endsWith('/pagos/55'));
    expect(consultas).toHaveLength(1);
    expect(consultas[0]!.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    consultas[0]!.flush({ ...PAGO, settlementState: 'RELEASED' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(html.querySelector('[data-case="settlement-state"]')?.textContent).toContain('Liquidado');
  });

  it('liquida un pago retenido y actualiza ambos estados', async () => {
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([PAGO]);
    fixture.detectChanges();

    const boton = botonDe(55, 'Liquidar');
    expect(boton).toBeTruthy();
    boton!.click();
    const payout = backend.expectOne((request) => request.url.endsWith('/pagos/55/payout'));
    expect(payout.request.method).toBe('POST');
    expect(payout.request.body).toEqual({
      reason: 'Liquidación solicitada desde el panel de liquidaciones',
    });
    payout.flush({ ...PAGO, settlementState: 'RELEASED' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(html.querySelector('[data-case="settlement-state"]')?.textContent).toContain('Liquidado');
    expect(botonDe(55, 'Liquidar')).toBeNull();
  });

  it('no ofrece liquidar un pago que el backend rechazaría', () => {
    fixture.detectChanges();
    backend
      .expectOne((request) => request.url.endsWith('/pagos/mios'))
      .flush([PAGO_OTRA_SUCURSAL]);
    fixture.detectChanges();

    expect(botonDe(56, 'Liquidar')).toBeNull();
    expect(html.querySelector('[data-case="settlement-state"]')?.textContent).toContain(
      'Aún no corresponde',
    );
  });

  it('muestra el error de liquidación inline junto al pago', async () => {
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([PAGO]);
    fixture.detectChanges();

    botonDe(55, 'Liquidar')!.click();
    backend
      .expectOne((request) => request.url.endsWith('/pagos/55/payout'))
      .flush('conflicto', { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const pago = html.querySelector('.pago');
    expect(pago?.querySelector('[role="alert"]')?.textContent).toContain('ya no está en un estado');
  });
});
