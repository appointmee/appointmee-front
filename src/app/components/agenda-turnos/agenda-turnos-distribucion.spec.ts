import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';

import { AgendaContexto, AgendaTurnosComponent } from './agenda-turnos.component';
import type { TurnoAgendaDTO } from '../../models/turno';

const MENSAJE_VACIO = 'No hay turnos para el estado seleccionado en este mes.';

function isoEn(mes: Date, dia: number): string {
  return `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function turno(
  id: number,
  hora: string,
  duracionMinutos: number,
  nombre: string,
  mes: Date,
): TurnoAgendaDTO {
  return {
    id,
    nombreServicio: nombre,
    duracionMinutos,
    fechaHora: `${isoEn(mes, 12)}T${hora}:00`,
    estadoTurno: 'CONFIRMADO',
    empleadoNombre: 'Ana',
    empleadoApellido: 'Pérez',
    empleadoId: 9,
    clienteNombre: 'Luis',
    clienteApellido: 'Gómez',
  };
}

describe('AgendaTurnosComponent · dos columnas y duración real', () => {
  let fixture: ComponentFixture<AgendaTurnosComponent>;
  let host: HTMLElement;
  let mes: Date;
  let fecha: string;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AgendaTurnosComponent],
    }).compileComponents();
    mes = new Date();
    fecha = isoEn(mes, 12);
  });

  afterEach(() => fixture?.destroy());

  function preparar(
    contexto: AgendaContexto,
    apertura: string,
    cierre: string,
    turnos: readonly TurnoAgendaDTO[] = [],
  ): void {
    fixture = TestBed.createComponent(AgendaTurnosComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('contexto', contexto);
    fixture.componentRef.setInput('usarDiasConTurno', true);
    fixture.componentRef.setInput('diasConTurno', new Set([fecha]));
    fixture.componentRef.setInput('horaApertura', apertura);
    fixture.componentRef.setInput('horaCierre', cierre);
    fixture.componentRef.setInput('turnos', turnos);
    fixture.detectChanges();

    const dia = host.querySelector<HTMLButtonElement>(`button.agenda__dia[data-fecha="${fecha}"]`);
    expect(dia).toBeTruthy();
    dia!.click();
    fixture.detectChanges();
  }

  function horasPorBloque(): string[][] {
    return Array.from(host.querySelectorAll<HTMLElement>('.agenda__bloque')).map((bloque) =>
      Array.from(bloque.querySelectorAll<HTMLElement>('.agenda__hora')).map(
        (hora) => (hora.textContent ?? '').trim(),
      ),
    );
  }

  function turnosVisibles(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('.agenda__bloque button.agenda__turno'));
  }

  it.each(['cliente', 'empleado'] as const)(
    'divide el rango real en dos bloques cronológicos sin repetir horarios en %s',
    (contexto) => {
      preparar(contexto, '10:00', '20:00');

      const bloques = horasPorBloque();
      expect(bloques).toHaveLength(2);
      expect(bloques[0]).toEqual([
        '10:00', '10:30', '11:00', '11:30', '12:00',
        '12:30', '13:00', '13:30', '14:00', '14:30', '15:00',
      ]);
      expect(bloques[1]).toEqual([
        '15:30', '16:00', '16:30', '17:00', '17:30',
        '18:00', '18:30', '19:00', '19:30', '20:00',
      ]);

      const todas = bloques.flat();
      expect(new Set(todas).size).toBe(todas.length);

      const etiquetas = Array.from(
        host.querySelectorAll<HTMLElement>('.agenda__bloque-head'),
      ).map((head) => (head.textContent ?? '').trim());
      expect(etiquetas).toEqual(['10:00 – 15:00', '15:30 – 20:00']);
    },
  );

  it('adapta la división a rangos cortos sin generar bloques vacíos', () => {
    preparar('cliente', '09:00', '10:00');

    expect(horasPorBloque()).toEqual([
      ['09:00', '09:30'],
      ['10:00'],
    ]);

    fixture.detectChanges();
    fixture.componentRef.setInput('horaCierre', '09:00');
    fixture.detectChanges();

    expect(horasPorBloque()).toEqual([['09:00']]);
  });

  it('representa turnos de 30, 60 y 90 minutos como bloques únicos con altura proporcional', () => {
    preparar('cliente', '10:00', '14:00', [
      turno(1, '10:00', 30, 'Corte 30', mes),
      turno(2, '10:30', 60, 'Corte 60', mes),
      turno(3, '11:30', 90, 'Corte 90', mes),
      turno(4, '12:30', 30, 'Otro corte', mes),
    ]);

    const botones = turnosVisibles();
    expect(botones).toHaveLength(4);
    expect(new Set(botones.map((boton) => boton.textContent?.trim())).size).toBe(4);

    expect(botones[0].style.gridRow).toBe('1 / span 1');
    expect(botones[1].style.gridRow).toBe('2 / span 2');
    expect(botones[2].style.gridRow).toBe('4 / span 3');
    expect(botones[3].style.gridRow).toBe('1 / span 1');

    expect(botones[2].textContent).toContain('11:30 - 13:00');
    expect(botones[2].textContent).toContain('Corte 90');

    const [izquierda, derecha] = Array.from(
      host.querySelectorAll<HTMLElement>('.agenda__grid--bloque'),
    );
    expect(izquierda.style.gridTemplateRows).toBe(
      'minmax(96px, auto) minmax(96px, auto) minmax(96px, auto) ' +
        'minmax(96px, auto) minmax(96px, auto)',
    );
    expect(derecha.style.gridTemplateRows).toBe(
      'minmax(96px, auto) minmax(56px, auto) minmax(56px, auto) minmax(56px, auto)',
    );
  });

  it('conserva la información y abre el detalle de cada turno sin duplicarlo', () => {
    const turnos = [
      turno(7, '10:00', 90, 'Corte 90', mes),
      turno(8, '11:30', 30, 'Corte consecutivo', mes),
    ];
    preparar('empleado', '10:00', '14:00', turnos);

    const botones = turnosVisibles();
    expect(botones).toHaveLength(2);
    // En "turnos asignados" la tarjeta muestra el cliente, no el empleado.
    expect(botones[0].textContent).toContain('Luis Gómez');
    expect(botones[0].textContent).toContain('CONFIRMADO');

    const ids: number[] = [];
    fixture.componentInstance.abrirDetalle.subscribe((id) => ids.push(id));
    botones[0].click();
    botones[1].click();
    expect(ids).toEqual([7, 8]);
  });

  it('usa etiquetas horarias grandes en los tres contextos', () => {
    preparar('cliente', '10:00', '11:00');
    const cliente = host.querySelector<HTMLElement>('.agenda__hora')!;
    expect(getComputedStyle(cliente).fontWeight).toBe('600');
    expect(getComputedStyle(cliente).fontSize).not.toBe('12px');

    fixture.destroy();
    preparar('empleado', '10:00', '11:00');
    const empleado = host.querySelector<HTMLElement>('.agenda__hora')!;
    expect(getComputedStyle(empleado).fontWeight).toBe('600');
    expect(getComputedStyle(empleado).fontSize).not.toBe('12px');
  });
});

describe('AgendaTurnosComponent · mensaje de estado sin turnos', () => {
  let fixture: ComponentFixture<AgendaTurnosComponent>;
  let host: HTMLElement;
  let mes: Date;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AgendaTurnosComponent],
    }).compileComponents();
    mes = new Date();
  });

  afterEach(() => fixture?.destroy());

  function preparar(fechas: readonly string[], opciones: { cargando?: boolean; error?: string } = {}): void {
    fixture = TestBed.createComponent(AgendaTurnosComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('usarDiasConTurno', true);
    fixture.componentRef.setInput('diasConTurno', new Set(fechas));
    if (opciones.cargando) fixture.componentRef.setInput('cargandoDiasConTurno', true);
    if (opciones.error) fixture.componentRef.setInput('errorDiasConTurno', opciones.error);
    fixture.detectChanges();
  }

  function mensaje(): HTMLElement | null {
    return host.querySelector<HTMLElement>('.agenda__hint[role="status"]');
  }

  it('muestra el mensaje exacto cuando la respuesta del mes está vacía', () => {
    preparar([]);

    expect(mensaje()?.textContent?.trim()).toBe(MENSAJE_VACIO);
  });

  it('no muestra el mensaje mientras cargan los días ni cuando hay error', () => {
    preparar([], { cargando: true });
    expect(host.textContent).toContain('Cargando días con turnos');
    expect(host.textContent).not.toContain(MENSAJE_VACIO);

    fixture.componentRef.setInput('cargandoDiasConTurno', false);
    fixture.componentRef.setInput('errorDiasConTurno', 'No se pudieron cargar los días con turnos. Reintentá.');
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('No se pudieron cargar');
    expect(host.textContent).not.toContain(MENSAJE_VACIO);
  });

  it('evalúa solo el mes visible, aunque el conjunto traiga fechas de otros meses', () => {
    const otroMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1);
    preparar([isoEn(otroMes, 3)]);
    expect(mensaje()?.textContent?.trim()).toBe(MENSAJE_VACIO);

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();
    expect(mensaje()).toBeNull();
    expect(host.querySelector(`button.agenda__dia[data-fecha="${isoEn(otroMes, 3)}"]`)).toBeTruthy();
  });

  it('actualiza el mensaje al cambiar el conjunto de fechas del filtro', () => {
    preparar([isoEn(mes, 5)]);
    expect(mensaje()).toBeNull();

    fixture.componentRef.setInput('diasConTurno', new Set<string>());
    fixture.detectChanges();
    expect(mensaje()?.textContent?.trim()).toBe(MENSAJE_VACIO);

    fixture.componentRef.setInput('diasConTurno', new Set([isoEn(mes, 9)]));
    fixture.detectChanges();
    expect(mensaje()).toBeNull();
  });
});
