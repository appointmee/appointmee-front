import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import { pagoService } from './pago-service';

describe('pagoService (US-PAGO-C10)', () => {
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

  it('consulta el detalle financiero de un pago', () => {
    api.detalle(55).subscribe();
    const request = backend.expectOne('http://localhost:8080/pagos/55');
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it('liquida y reembolsa con el cuerpo esperado', () => {
    api.liquidar(55, 'Turno realizado').subscribe();
    const liquidacion = backend.expectOne('http://localhost:8080/pagos/55/payout');
    expect(liquidacion.request.method).toBe('POST');
    expect(liquidacion.request.body).toEqual({ reason: 'Turno realizado' });
    liquidacion.flush({});

    api.reembolsar(55, '500.00', 'No asistió').subscribe();
    const reembolso = backend.expectOne('http://localhost:8080/pagos/55/refund');
    expect(reembolso.request.body).toEqual({ amount: '500.00', reason: 'No asistió' });
    reembolso.flush({});
  });
});
