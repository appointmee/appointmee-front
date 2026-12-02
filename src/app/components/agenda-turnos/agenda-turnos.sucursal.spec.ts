import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AgendaTurnosComponent } from './agenda-turnos.component';
import { EmpleadoAgendaDTO, EstadoTurno, TurnoAgendaDTO } from '../../models/turno';

function turno(
  id: number,
  empleadoId: number,
  hora: string,
  duracionMinutos: number,
  nombre: string,
  estado: EstadoTurno = 'CONFIRMADO',
): TurnoAgendaDTO {
  return {
    id,
    nombreServicio: nombre,
    duracionMinutos,
    fechaHora: `2026-11-12T${hora}:00`,
    estadoTurno: estado,
    empleadoNombre: 'Ana',
    empleadoApellido: 'Pérez',
    empleadoId,
    clienteNombre: 'Luis',
    clienteApellido: 'Gómez',
  };
}

const EMPLEADOS: readonly EmpleadoAgendaDTO[] = [
  { id: 9, nombre: 'Ana', apellido: 'Pérez', urlFotoPerfil: null },
  { id: 10, nombre: 'Beto', apellido: 'Gómez', urlFotoPerfil: null },
  { id: 11, nombre: 'Carla', apellido: 'Ruiz', urlFotoPerfil: null },
];

const FECHA = '2026-11-12';

describe('AgendaTurnosComponent - historial de sucursal', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<AgendaTurnosComponent>>;
  let host: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-12T12:00:00'));

    await TestBed.configureTestingModule({
      imports: [AgendaTurnosComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AgendaTurnosComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('contexto', 'sucursal');
    fixture.componentRef.setInput('usarDiasConTurno', true);
    fixture.componentRef.setInput('diasConTurno', new Set([FECHA]));
    fixture.componentRef.setInput('horaApertura', '09:00');
    fixture.componentRef.setInput('horaCierre', '11:00');
    fixture.componentRef.setInput('empleados', EMPLEADOS);
    fixture.componentRef.setInput('turnos', [
      turno(1, 9, '09:00', 45, 'Corte de pelo'),
      turno(2, 9, '10:00', 30, 'Arreglo de barba'),
      turno(3, 10, '09:30', 60, 'Color'),
      // Turno de un empleado que no trabaja ese día: no debe generar columna.
      turno(4, 99, '10:30', 30, 'Manicura'),
    ]);
    fixture.detectChanges();

    const dia = host.querySelector<HTMLButtonElement>(`button.agenda__dia[data-fecha="${FECHA}"]`);
    expect(dia).toBeTruthy();
    dia!.click();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  function columnas(): HTMLElement[] {
    return Array.from(host.querySelectorAll<HTMLElement>('.agenda__empleado-col'));
  }

  function encabezados(): string[] {
    return Array.from(host.querySelectorAll<HTMLElement>('.agenda__empleado-head')).map(
      (head) => (head.textContent ?? '').trim(),
    );
  }

  function turnosEnColumna(indice: number): HTMLButtonElement[] {
    return Array.from(columnas()[indice].querySelectorAll<HTMLButtonElement>('button.agenda__turno'));
  }

  it('muestra una columna por cada empleado que trabaja ese día', () => {
    expect(encabezados()).toEqual(['Ana Pérez', 'Beto Gómez', 'Carla Ruiz']);
    expect(columnas()).toHaveLength(3);
  });

  it('muestra los turnos solo en la columna del empleado asignado', () => {
    expect(turnosEnColumna(0)).toHaveLength(2);
    expect(turnosEnColumna(0)[0].textContent).toContain('Corte de pelo');
    expect(turnosEnColumna(0)[1].textContent).toContain('Arreglo de barba');
    expect(turnosEnColumna(1)).toHaveLength(1);
    expect(turnosEnColumna(1)[0].textContent).toContain('Color');
    expect(turnosEnColumna(2)).toHaveLength(0);
    expect(host.textContent).not.toContain('Manicura');
  });

  it('usa un único eje horario compartido', () => {
    const horas = Array.from(
      host.querySelectorAll<HTMLElement>('.agenda__hora--celda'),
    ).map((hora) => (hora.textContent ?? '').trim());

    expect(horas).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00']);
    expect(host.querySelector('.agenda__grid')).toBeNull();
    expect(host.querySelector('.agenda__simple')).toBeNull();
    expect(host.querySelector('.agenda__grid--simple')).toBeNull();
    expect(host.querySelector('.agenda__bloques')).toBeNull();
  });

  it('usa la misma grilla de columnas en el encabezado y en el cuerpo, con separación consistente', () => {
    const head = host.querySelector<HTMLElement>('.agenda__multi-head')!;
    const body = host.querySelector<HTMLElement>('.agenda__multi-body')!;

    expect(head.style.gridTemplateColumns).toBe(body.style.gridTemplateColumns);
    expect(body.style.gridTemplateColumns).toContain('var(--agenda-hora-col)');
    expect(body.style.gridTemplateColumns).toContain('3');
    expect(getComputedStyle(head).columnGap).toBe('40px');
    expect(getComputedStyle(body).columnGap).toBe('40px');
  });

  it('agranda solo las franjas con turnos y mantiene la altura base en las vacías', () => {
    const body = host.querySelector<HTMLElement>('.agenda__multi-body')!;

    expect(body.style.gridTemplateRows).toBe(
      'minmax(96px, auto) minmax(96px, auto) minmax(96px, auto) ' +
        'minmax(56px, auto) minmax(56px, auto)',
    );
  });

  it('ubica cada turno en su fila de inicio y lo extiende según su duración real', () => {
    const turnosAna = turnosEnColumna(0);
    const [ana, segundo] = turnosAna;
    const [beto] = turnosEnColumna(1);
    expect(turnosAna).toHaveLength(2);

    expect(ana.style.gridRow).toBe('1 / span 2');
    expect(ana.textContent).toContain('09:00 - 09:45');

    expect(beto.style.gridRow).toBe('2 / span 2');
    expect(beto.textContent).toContain('09:30 - 10:30');

    expect(segundo.style.gridRow).toBe('3 / span 1');
    expect(segundo.textContent).toContain('10:00 - 10:30');

    // Ya no hay posicionamiento absoluto: la grilla dimensiona las tarjetas.
    expect(ana.classList).toContain('agenda__turno--celda');
    expect(ana.style.top).toBe('');
    expect(ana.style.height).toBe('');
  });

  it('abre el detalle del turno desde cualquier columna', () => {
    const ids: number[] = [];
    fixture.componentInstance.abrirDetalle.subscribe((id) => ids.push(id));

    turnosEnColumna(0)[0].click();
    turnosEnColumna(1)[0].click();
    fixture.detectChanges();

    expect(ids).toEqual([1, 3]);
  });

  it('aplica el color del estado también en las columnas por empleado', () => {
    const estados: readonly EstadoTurno[] = [
      'CANCELADO',
      'PAGO_RECHAZADO',
      'PENDIENTE',
      'CONFIRMADO',
      'REALIZADO',
    ];
    const clases: Readonly<Record<EstadoTurno, string>> = {
      CANCELADO: 'agenda__turno--cancelado',
      PAGO_RECHAZADO: 'agenda__turno--pago-rechazado',
      PENDIENTE: 'agenda__turno--pendiente',
      CONFIRMADO: 'agenda__turno--confirmado',
      REALIZADO: 'agenda__turno--realizado',
    };
    fixture.componentRef.setInput(
      'turnos',
      estados.map((estado, indice) => turno(20 + indice, 9, '09:00', 30, `Turno ${estado}`, estado)),
    );
    fixture.detectChanges();

    const botones = turnosEnColumna(0);
    expect(botones).toHaveLength(estados.length);
    estados.forEach((estado, indice) => {
      expect(botones[indice].classList).toContain(clases[estado]);
      expect(botones[indice].classList).not.toContain('agenda__turno--amarillo');
    });
  });
});
