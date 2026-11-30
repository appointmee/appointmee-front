import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { PagoDetalle } from '../../models/pago';
import { Liquidaciones } from './liquidaciones';

const PAGO: PagoDetalle = {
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

describe('Liquidaciones (US-PAGO-C10)', () => {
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

  it('muestra el estado del cobro y el de la liquidación por separado', () => {
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([PAGO]);
    fixture.detectChanges();

    expect(html.querySelector('[data-case="payment-state"]')?.textContent).toContain('Cobrado');
    expect(html.querySelector('[data-case="settlement-state"]')?.textContent).toContain('Retenido');
    expect(html.textContent).not.toContain('Liquidado');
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

    html.querySelector<HTMLButtonElement>('button')?.click();
    fixture.detectChanges();
    backend.expectOne((request) => request.url.endsWith('/pagos/mios')).flush([]);
    fixture.detectChanges();

    expect(html.querySelector('[role="alert"]')).toBeNull();
    expect(html.textContent).toContain('Todavía no hay pagos para mostrar.');
  });
});
