import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import type { PagoDetalleDTO } from '../../models/pago';
import { authService } from '../../services/auth-service';
import { pagoService } from '../../services/pago-service';
import { turnoService } from '../../services/turno-service';
import { ResultadoPago } from './resultado-pago';

const MENSAJE_MIS_TURNOS =
  "Podés pagar el turno desde la sección 'Mis turnos' siempre y cuando siga en estado PENDIENTE.";

const detalleBase = {
  fechaReserva: '2026-11-28T10:12:00',
  fechaHora: '2026-11-29T09:30:00',
  estadoTurno: 'PENDIENTE',
  empleado: { nombre: 'Ana', apellido: 'Pérez' },
  servicio: { id: 5, nombre: 'Corte de pelo', precio: '12500.00', duracion: 45 },
  cliente: { nombre: 'Luis', apellido: 'Gómez' },
  resenia: null,
};

const pagoBase: PagoDetalleDTO = {
  id: 55,
  turnoId: 55,
  fechaTurno: '2026-11-29T09:30:00',
  nombreServicio: 'Corte de pelo',
  sucursalId: 7,
  nombreSucursal: 'Sucursal Centro',
  monto: '12500.00',
  moneda: 'ARS',
  paymentState: 'CAPTURED',
  settlementState: 'HELD_POLICY',
  providerPaymentId: 'MP-55',
  externalReference: 'EXT-55',
  createdAt: '2026-11-28T10:12:00',
  capturedAt: '2026-11-28T10:15:00',
};

describe('Resultado del pago (US-PAGO-C08)', () => {
  let consultarDetalle: ReturnType<typeof vi.fn>;
  let consultarEstadoPago: ReturnType<typeof vi.fn>;
  let detalle: Record<string, unknown>;
  let pago: PagoDetalleDTO | null;
  let financiero$: Observable<PagoDetalleDTO | null>;
  let fixture: ReturnType<typeof TestBed.createComponent<ResultadoPago>>;

  async function montar(
    parametros: Record<string, string> = { turnoId: '55', sucursalId: '7' },
  ): Promise<void> {
    TestBed.resetTestingModule();
    consultarDetalle = vi.fn(() => of(detalle));
    consultarEstadoPago = vi.fn(() => financiero$);

    await TestBed.configureTestingModule({
      imports: [ResultadoPago],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(parametros) } },
        },
        { provide: authService, useValue: { autenticado: () => true } },
        { provide: turnoService, useValue: { detallePropio: consultarDetalle } },
        { provide: pagoService, useValue: { estadoPorTurno: consultarEstadoPago } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ResultadoPago);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function html(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function botonFinanciero(): HTMLButtonElement | null {
    return Array.from(html().querySelectorAll<HTMLButtonElement>('.financiero button')).find(
      (boton) => boton.textContent?.includes('Reintentar consulta financiera'),
    ) ?? null;
  }

  beforeEach(() => {
    detalle = { ...detalleBase, minutosVencimientoPago: 20 };
    pago = pagoBase;
    financiero$ = of(pago);
  });

  afterEach(() => fixture?.destroy());

  it('muestra el plazo de 20 minutos que informa el backend para otro día', async () => {
    await montar();

    expect(consultarDetalle).toHaveBeenCalledWith(55);
    expect(html().textContent).toContain(MENSAJE_MIS_TURNOS);
    expect(html().textContent).toContain(
      '¡AVISO! Tenés 20 minutos para acreditar el pago de tu reserva antes de que se rechace.',
    );

    const aviso = html().querySelector('.tarjeta__aviso');
    expect(aviso).not.toBeNull();
    expect(aviso?.getAttribute('role')).toBe('alert');
  });

  it('muestra el plazo de 10 minutos que informa el backend para el mismo día', async () => {
    detalle = {
      ...detalleBase,
      fechaReserva: '2026-11-29T08:00:00',
      fechaHora: '2026-11-29T18:00:00',
      minutosVencimientoPago: 10,
    };

    await montar();

    expect(html().textContent).toContain(
      '¡AVISO! Tenés 10 minutos para acreditar el pago de tu reserva antes de que se rechace.',
    );
    expect(html().textContent).not.toContain(
      '¡AVISO! Tenés 20 minutos para acreditar el pago de tu reserva antes de que se rechace.',
    );
  });

  it('no inventa el plazo cuando el backend no lo informa', async () => {
    detalle = { ...detalleBase };

    await montar();

    expect(html().textContent).toContain(MENSAJE_MIS_TURNOS);
    expect(html().querySelector('.tarjeta__aviso')).toBeNull();
  });

  it('conserva el aviso y el plazo al consultar el estado nuevamente', async () => {
    await montar();

    const reconsultar = Array.from(html().querySelectorAll('button')).find((boton) =>
      boton.textContent?.includes('Consultar estado nuevamente'),
    );
    expect(reconsultar).toBeTruthy();

    reconsultar!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(consultarDetalle).toHaveBeenCalledTimes(2);
    expect(html().textContent).toContain(
      '¡AVISO! Tenés 20 minutos para acreditar el pago de tu reserva antes de que se rechace.',
    );
  });

  it('muestra el cobro y la liquidación por separado sin afirmar que el dinero está liquidado', async () => {
    detalle = { ...detalleBase, estadoTurno: 'CONFIRMADO', minutosVencimientoPago: undefined };
    await montar();

    expect(html().querySelector('h1')?.textContent).toContain('Reserva confirmada');
    expect(html().querySelector('.tarjeta__estado-valor')?.textContent).toContain('Confirmado');
    expect(html().querySelector('[data-case="payment-state"]')?.textContent).toContain('Cobrado');
    expect(html().querySelector('[data-case="settlement-state"]')?.textContent).toContain('Retenido');
    expect(html().textContent).toContain('el dinero todavía no fue transferido');
    expect(html().textContent).not.toContain('Liquidado');
  });

  it('consulta el estado financiero por el turno del checkout', async () => {
    await montar();
    expect(consultarEstadoPago).toHaveBeenCalledWith(55);
  });

  it('muestra la liquidación efectivizada sólo cuando el backend la informa', async () => {
    pago = { ...pagoBase, settlementState: 'RELEASED' };
    financiero$ = of(pago);
    await montar();

    expect(html().querySelector('[data-case="settlement-state"]')?.textContent).toContain(
      'Liquidado',
    );
    expect(html().textContent).toContain('el dinero fue transferido a la sucursal');
    expect(html().textContent).not.toContain('el dinero todavía no fue transferido');
  });

  it('muestra error inline y permite reintentar la consulta financiera', async () => {
    financiero$ = throwError(() => new HttpErrorResponse({ status: 0 }));
    await montar();

    expect(html().querySelector('.financiero [role="alert"]')?.textContent).toContain('Sin conexión');

    financiero$ = of(pagoBase);
    botonFinanciero()!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(consultarEstadoPago).toHaveBeenCalledTimes(2);
    expect(html().querySelector('.financiero [role="alert"]')).toBeNull();
    expect(html().querySelector('[data-case="settlement-state"]')?.textContent).toContain('Retenido');
  });

  it('bloquea el doble clic mientras se reintenta la consulta financiera', async () => {
    financiero$ = throwError(() => new HttpErrorResponse({ status: 500 }));
    await montar();

    const pendiente = new Subject<PagoDetalleDTO | null>();
    financiero$ = pendiente;
    const boton = botonFinanciero()!;
    boton.click();
    fixture.detectChanges();

    expect(html().querySelector('.financiero__cargando')?.getAttribute('aria-busy')).toBe('true');
    expect(botonFinanciero()).toBeNull();

    // Un segundo clic sobre el botón ya deshabilitado no dispara otra consulta.
    boton.click();
    fixture.detectChanges();
    expect(consultarEstadoPago).toHaveBeenCalledTimes(2);

    pendiente.next(pagoBase);
    pendiente.complete();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(html().querySelector('[data-case="payment-state"]')?.textContent).toContain('Cobrado');
  });

  it('anuncia el resultado financiero con aria-live', async () => {
    await montar();

    const region = html().querySelector('.financiero [role="status"][aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(region?.textContent).toContain('Estado financiero actualizado');
    expect(region?.textContent).toContain('liquidación Retenido');
  });
});
