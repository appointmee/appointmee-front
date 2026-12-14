import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { authService } from '../../services/auth-service';
import { pagoService } from '../../services/pago-service';
import { PagoTurno } from './pago-turno';

describe('Pago del turno (US-PAGO-C08)', () => {
  const initPoint = 'https://sandbox.mercadopago.com/checkout/init';
  let crearPreferencia: ReturnType<typeof vi.fn>;
  let autenticado: boolean;
  let abrir: ReturnType<typeof vi.spyOn>;
  let pestana: {
    opener: object | null;
    closed: boolean;
    close: ReturnType<typeof vi.fn>;
    location: { replace: ReturnType<typeof vi.fn> };
  };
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
    pestana = { opener: {}, closed: false, close: vi.fn(), location: { replace: vi.fn() } };
    abrir = vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
  });

  afterEach(() => {
    fixture?.destroy();
    abrir.mockRestore();
    sessionStorage.removeItem('appointmee.pago');
  });

  it('abre la pestaña con el clic y la dirige al init_point cuando llega la preferencia', async () => {
    const respuesta = new Subject<string>();
    await montar(respuesta);

    botonPagar().click();
    expect(abrir).toHaveBeenCalledWith('about:blank', '_blank');
    expect(pestana.opener).toBeNull();
    expect(pestana.location.replace).not.toHaveBeenCalled();
    respuesta.next(initPoint);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(crearPreferencia).toHaveBeenCalledWith(55);
    expect(pestana.location.replace).toHaveBeenCalledWith(initPoint);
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
    expect(pestana.location.replace).not.toHaveBeenCalled();
    expect(pestana.close).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('avisa si el navegador bloquea la pestaña y no pide una preferencia', async () => {
    abrir.mockReturnValue(null);
    await montar();

    botonPagar().click();
    fixture.detectChanges();

    expect(html().querySelector('[role="alert"]')?.textContent).toContain('bloqueó la pestaña');
    expect(crearPreferencia).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('reutiliza la preferencia si se cierra la pestaña antes de recibir el enlace', async () => {
    const respuesta = new Subject<string>();
    await montar(respuesta);

    botonPagar().click();
    pestana.closed = true;
    respuesta.next(initPoint);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();

    const nuevaPestana = { ...pestana, closed: false };
    abrir.mockReturnValueOnce(nuevaPestana);
    botonPagar().click();
    await fixture.whenStable();

    expect(crearPreferencia).toHaveBeenCalledOnce();
    expect(nuevaPestana.location.replace).toHaveBeenCalledOnce();
    expect(nuevaPestana.location.replace).toHaveBeenCalledWith(initPoint);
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
});
