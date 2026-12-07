import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { pagoService } from './pago-service';

describe('pagoService', () => {
  let api: pagoService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(pagoService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
  });

  it('crea la preferencia del turno y devuelve el link de Mercado Pago', () => {
    let url: string | undefined;
    api.crearPreferencia(15).subscribe((valor) => (url = valor));

    const request = backend.expectOne(
      (req) => req.url.endsWith('/pagos/15') && req.method === 'POST',
    );
    expect(request.request.responseType).toBe('text');
    request.flush('https://www.mercadopago.com.ar/checkout/15');

    expect(url).toBe('https://www.mercadopago.com.ar/checkout/15');
  });
});
