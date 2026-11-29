import { TestBed } from '@angular/core/testing';

import { AgendaTurnosComponent } from './agenda-turnos.component';

function iso(year: number, monthIndex: number, dia: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function isoEn(mes: Date, dia: number): string {
  return iso(mes.getFullYear(), mes.getMonth(), dia);
}

function primerDiaConWeekday(year: number, monthIndex: number, weekday: number): number {
  const ultimo = new Date(year, monthIndex + 1, 0).getDate();
  for (let dia = 1; dia <= ultimo; dia++) {
    if (new Date(year, monthIndex, dia).getDay() === weekday) return dia;
  }
  throw new Error(`No hay día ${weekday} en el mes`);
}

describe('AgendaTurnosComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<AgendaTurnosComponent>>;
  let host: HTMLElement;
  let mesActual: Date;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AgendaTurnosComponent],
    }).compileComponents();

    mesActual = new Date();
    fixture = TestBed.createComponent(AgendaTurnosComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('usarDiasConTurno', true);
    fixture.componentRef.setInput('diasConTurno', new Set<string>());
  });

  afterEach(() => fixture.destroy());

  function configurar(fechas: readonly string[], cargando = false): void {
    fixture.componentRef.setInput('diasConTurno', new Set(fechas));
    fixture.componentRef.setInput('cargandoDiasConTurno', cargando);
    fixture.detectChanges();
  }

  function botonesDia(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('button.agenda__dia'));
  }

  function diasHabilitados(): number[] {
    return botonesDia()
      .map((boton, indice) => (boton.disabled ? null : indice + 1))
      .filter((dia): dia is number => dia !== null);
  }

  it('mantiene todos los días deshabilitados mientras se cargan los días con turnos', () => {
    configurar([5, 12, 20].map((dia) => isoEn(mesActual, dia)), true);

    expect(botonesDia().length).toBeGreaterThan(0);
    expect(botonesDia().every((boton) => boton.disabled)).toBe(true);
    expect(host.textContent).toContain('Cargando días con turnos');
  });

  it('habilita exclusivamente los días recibidos cuando finaliza la carga', () => {
    configurar([5, 12, 20].map((dia) => isoEn(mesActual, dia)), false);

    expect(diasHabilitados()).toEqual([5, 12, 20]);
    expect(host.textContent).not.toContain('Cargando días con turnos');
  });

  it('reemplaza los días habilitados cuando cambia el conjunto de fechas del filtro', () => {
    configurar([5, 12, 20].map((dia) => isoEn(mesActual, dia)));
    configurar([6, 13, 20].map((dia) => isoEn(mesActual, dia)));

    expect(diasHabilitados()).toEqual([6, 13, 20]);
  });

  it('no habilita ningún día cuando la respuesta de días con turnos está vacía', () => {
    configurar([], false);

    expect(botonesDia().every((boton) => boton.disabled)).toBe(true);
    expect(host.textContent).toContain('No hay turnos para el estado seleccionado');
  });

  it('actualiza los días habilitados al navegar entre meses', () => {
    const mesSiguiente = new Date(mesActual.getFullYear(), mesActual.getMonth() + 1, 1);
    configurar(
      [
        ...[5, 12].map((dia) => isoEn(mesActual, dia)),
        ...[3, 17].map((dia) => isoEn(mesSiguiente, dia)),
      ],
      false,
    );

    expect(diasHabilitados()).toEqual([5, 12]);

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();
    expect(diasHabilitados()).toEqual([3, 17]);

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')!.click();
    fixture.detectChanges();
    expect(diasHabilitados()).toEqual([5, 12]);
  });

  it('en el contexto cliente habilita días con turno aunque haya días de apertura declarados', () => {
    const martes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 2);
    fixture.componentRef.setInput('contexto', 'cliente');
    fixture.componentRef.setInput('diasApertura', ['LUNES']);
    configurar([isoEn(mesActual, martes)], false);

    expect(diasHabilitados()).toEqual([martes]);
  });

  it.each(['empleado', 'sucursal'] as const)(
    'respeta los días de apertura y los cierres excepcionales en el contexto %s',
    (contexto) => {
      const lunes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 1);
      const martes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 2);
      fixture.componentRef.setInput('contexto', contexto);
      fixture.componentRef.setInput('diasApertura', ['LUNES']);
      configurar([isoEn(mesActual, lunes), isoEn(mesActual, martes)], false);

      expect(diasHabilitados()).toEqual([lunes]);

      fixture.componentRef.setInput('diasCerrados', new Set([isoEn(mesActual, lunes)]));
      fixture.detectChanges();
      expect(diasHabilitados()).toEqual([]);
    },
  );

  it('no habilita días ante un error y los habilita después del reintento', () => {
    fixture.componentRef.setInput(
      'errorDiasConTurno',
      'No se pudieron cargar los días con turnos. Reintentá.',
    );
    configurar([], false);

    expect(botonesDia().every((boton) => boton.disabled)).toBe(true);
    expect(host.textContent).toContain('No se pudieron cargar los días con turnos');

    fixture.componentRef.setInput('errorDiasConTurno', null);
    configurar([isoEn(mesActual, 9)], true);
    expect(botonesDia().every((boton) => boton.disabled)).toBe(true);

    configurar([isoEn(mesActual, 9)], false);
    expect(diasHabilitados()).toEqual([9]);
  });

  it('emite la fecha del día habilitado seleccionado', () => {
    configurar([isoEn(mesActual, 10)], false);
    const emitidas: string[] = [];
    fixture.componentInstance.diaSeleccionado.subscribe((fecha) => emitidas.push(fecha));

    botonesDia()[9].click();
    fixture.detectChanges();

    expect(emitidas).toEqual([isoEn(mesActual, 10)]);
  });

  it('actualiza los horarios al cambiar las señales de apertura y cierre', () => {
    configurar([isoEn(mesActual, 10)], false);
    botonesDia()[9].click();
    fixture.detectChanges();

    const horas = (): string[] =>
      Array.from(host.querySelectorAll<HTMLElement>('.agenda__hora')).map((hora) =>
        (hora.textContent ?? '').trim(),
      );

    expect(horas()[0]).toBe('00:00');
    expect(horas()[horas().length - 1]).toBe('23:30');

    fixture.componentRef.setInput('horaApertura', '09:00');
    fixture.componentRef.setInput('horaCierre', '10:30');
    fixture.detectChanges();

    expect(horas()).toEqual(['09:00', '09:30', '10:00', '10:30']);
  });
});
