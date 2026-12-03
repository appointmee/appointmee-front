import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import type { PagoDetalleDTO } from '../models/pago';
import { pagoService } from './pago-service';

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

describe('pagoService (US-PAGO-C08)', () => {
  let api: pagoService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(pagoService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('consulta los pagos propios con manejo inline', () => {
    api.listarMios().subscribe();
    const request = backend.expectOne('http://localhost:8080/pagos/mios');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush([]);
  });

  it('conserva el init_point como texto plano del checkout', () => {
    api.crearPreferencia(22).subscribe();
    const request = backend.expectOne('http://localhost:8080/pagos/22');
    expect(request.request.method).toBe('POST');
    expect(request.request.responseType).toBe('text');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush('https://www.mercadopago.com.ar/init_point');
  });

  it('consulta el estado financiero de un pago', () => {
    api.consultarEstado(55).subscribe();
    const request = backend.expectOne('http://localhost:8080/pagos/55');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush(PAGO);
  });

  it('el reintento manual usa la misma lectura idempotente', () => {
    let resultado: PagoDetalleDTO | null = null;
    api.reintentarEstado(55).subscribe((pago) => (resultado = pago));
    const request = backend.expectOne('http://localhost:8080/pagos/55');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush(PAGO);
    expect(resultado).toEqual(PAGO);
  });

  it('busca el pago de un turno para la vista de resultado', () => {
    let resultado: PagoDetalleDTO | null | undefined;
    api.estadoPorTurno(22).subscribe((pago) => (resultado = pago));
    backend
      .expectOne('http://localhost:8080/pagos/mios')
      .flush([PAGO, { ...PAGO, id: 56, turnoId: 23 }]);
    expect(resultado).toEqual(PAGO);
  });

  it('devuelve null cuando el turno todavía no tiene cobro', () => {
    let resultado: PagoDetalleDTO | null | undefined;
    api.estadoPorTurno(99).subscribe((pago) => (resultado = pago));
    backend.expectOne('http://localhost:8080/pagos/mios').flush([PAGO]);
    expect(resultado).toBeNull();
  });

  it('mantiene el alias detalle para el detalle financiero', () => {
    api.detalle(55).subscribe();
    backend.expectOne('http://localhost:8080/pagos/55').flush(PAGO);
  });

  it('liquida y reembolsa con el cuerpo esperado', () => {
    api.liquidar(55, 'Turno realizado').subscribe();
    const liquidacion = backend.expectOne('http://localhost:8080/pagos/55/payout');
    expect(liquidacion.request.method).toBe('POST');
    expect(liquidacion.request.body).toEqual({ reason: 'Turno realizado' });
    expect(liquidacion.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    liquidacion.flush({});

    api.reembolsar(55, '500.00', 'No asistió').subscribe();
    const reembolso = backend.expectOne('http://localhost:8080/pagos/55/refund');
    expect(reembolso.request.body).toEqual({ amount: '500.00', reason: 'No asistió' });
    reembolso.flush({});
  });
});
