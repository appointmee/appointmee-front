import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { authService } from '../../services/auth-service';
import { pagoService } from '../../services/pago-service';
import { PagoTurno } from './pago-turno';

describe('Pago del turno (US-PAGO-C08)', () => {
  const initPoint = 'https://sandbox.mercadopago.com/checkout/init';
  let crearPreferencia: ReturnType<typeof vi.fn>;
  let autenticado: boolean;
  let abrir: ReturnType<typeof vi.spyOn>;
  let navigate: ReturnType<typeof vi.spyOn>;
  let fixture: ReturnType<typeof TestBed.createComponent<PagoTurno>>;

  async function montar(preferencia: Observable<string> = of(initPoint)): Promise<void> {
    TestBed.resetTestingModule();
    crearPreferencia = vi.fn(() => preferencia);
    await TestBed.configureTestingModule({
      imports: [PagoTurno],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ sucursalId: '1', servicioId: '3' }),
              queryParamMap: convertToParamMap({ turnoId: '55', fecha: '2030-12-20', hora: '09:00:00' }),
            },
          },
        },
        { provide: authService, useValue: { autenticado: () => autenticado } },
        { provide: pagoService, useValue: { crearPreferencia } },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PagoTurno);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function html(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function botonPagar(): HTMLButtonElement {
    return html().querySelector<HTMLButtonElement>('.boton--pago')!;
  }

  beforeEach(() => {
    autenticado = true;
    sessionStorage.removeItem('appointmee.pago');
    abrir = vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    fixture?.destroy();
    abrir.mockRestore();
    sessionStorage.removeItem('appointmee.pago');
  });

  it('abre el init_point sin cambiar la política de redirección', async () => {
    await montar();

    botonPagar().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(crearPreferencia).toHaveBeenCalledWith(55);
    expect(abrir).toHaveBeenCalledWith(initPoint, '_blank');
    expect(sessionStorage.getItem('appointmee.pago')).toContain('55');
    expect(navigate).toHaveBeenCalledWith(['/pago/resultado'], {
      queryParams: { turnoId: 55, sucursalId: 1 },
    });
  });

  it('bloquea el doble clic mientras se crea la preferencia', async () => {
    await montar();

    botonPagar().click();
    botonPagar().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(crearPreferencia).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('muestra el error inline y no abre el checkout cuando el backend rechaza', async () => {
    await montar(throwError(() => new HttpErrorResponse({ status: 409 })));

    botonPagar().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(html().querySelector('[role="alert"]')?.textContent).toContain(
      'El turno ya no está disponible para pagar.',
    );
    expect(abrir).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('exige sesión antes de abrir el checkout', async () => {
    autenticado = false;
    await montar();

    botonPagar().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(crearPreferencia).not.toHaveBeenCalled();
    expect(html().querySelector('[role="alert"]')?.textContent).toContain(
      'Necesitás iniciar sesión para continuar con el pago.',
    );
  });

  it('avisa que los estados financieros se consultan por separado', async () => {
    await montar();

    expect(html().textContent).toContain(
      'El estado del cobro y el de la liquidación a la sucursal se consultan por separado',
    );
  });
});
