import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { authService } from '../../services/auth-service';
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

describe('Resultado del pago (SCRUM-366)', () => {
  let consultarDetalle: ReturnType<typeof vi.fn>;
  let detalle: Record<string, unknown>;
  let fixture: ReturnType<typeof TestBed.createComponent<ResultadoPago>>;

  async function montar(
    parametros: Record<string, string> = { turnoId: '55', sucursalId: '7' },
  ): Promise<void> {
    TestBed.resetTestingModule();
    consultarDetalle = vi.fn(() => of(detalle));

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

  beforeEach(() => {
    detalle = { ...detalleBase, minutosVencimientoPago: 20 };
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
});
