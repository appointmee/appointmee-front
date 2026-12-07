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

  function fechasVisibles(): string[] {
    return botonesDia().map((boton) => boton.dataset['fecha'] ?? '');
  }

  function diasHabilitados(): string[] {
    return botonesDia()
      .filter((boton) => !boton.disabled)
      .map((boton) => boton.dataset['fecha'] ?? '');
  }

  function boton(fecha: string): HTMLButtonElement {
    const encontrado = host.querySelector<HTMLButtonElement>(
      `button.agenda__dia[data-fecha="${fecha}"]`,
    );
    if (!encontrado) throw new Error(`No se muestra el día ${fecha}`);
    return encontrado;
  }

  it('no muestra días mientras se cargan los días con turnos', () => {
    configurar([5, 12, 20].map((dia) => isoEn(mesActual, dia)), true);

    expect(botonesDia()).toHaveLength(0);
    expect(host.textContent).toContain('Cargando días con turnos');
  });

  it('muestra únicamente los días con turnos y los deja seleccionables', () => {
    const fechas = [5, 12, 20].map((dia) => isoEn(mesActual, dia));
    configurar(fechas, false);

    expect(fechasVisibles()).toEqual(fechas);
    expect(diasHabilitados()).toEqual(fechas);
    expect(host.textContent).not.toContain('Cargando días con turnos');
  });

  it('reemplaza los días visibles cuando cambia el conjunto de fechas del filtro', () => {
    configurar([5, 12, 20].map((dia) => isoEn(mesActual, dia)));
    const nuevas = [6, 13, 20].map((dia) => isoEn(mesActual, dia));
    configurar(nuevas);

    expect(fechasVisibles()).toEqual(nuevas);
  });

  it('no muestra ningún día cuando la respuesta de días con turnos está vacía', () => {
    configurar([], false);

    expect(botonesDia()).toHaveLength(0);
    expect(host.textContent).toContain('No hay turnos para el estado seleccionado');
  });

  it('actualiza los días visibles al navegar entre meses', () => {
    const mesSiguiente = new Date(mesActual.getFullYear(), mesActual.getMonth() + 1, 1);
    const actuales = [5, 12].map((dia) => isoEn(mesActual, dia));
    const siguientes = [3, 17].map((dia) => isoEn(mesSiguiente, dia));
    configurar([...actuales, ...siguientes], false);

    expect(fechasVisibles()).toEqual(actuales);

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();
    expect(fechasVisibles()).toEqual(siguientes);

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')!.click();
    fixture.detectChanges();
    expect(fechasVisibles()).toEqual(actuales);
  });

  it('quita el día seleccionado al cambiar de mes en la agenda de sucursal', () => {
    fixture.componentRef.setInput('contexto', 'sucursal');
    const fecha = isoEn(mesActual, 10);
    configurar([fecha], false);
    boton(fecha).click();
    fixture.detectChanges();
    expect(host.querySelector('.agenda__horarios-wrap')).not.toBeNull();
    expect(boton(fecha).className).toContain('agenda__dia--activo');

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!.click();
    fixture.detectChanges();
    expect(host.querySelector('.agenda__horarios-wrap')).toBeNull();
    expect(host.textContent).toContain('Seleccioná un día para ver la agenda.');

    host.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')!.click();
    fixture.detectChanges();
    expect(boton(fecha).className).not.toContain('agenda__dia--activo');
  });

  it('en el contexto cliente habilita días con turno aunque haya días de apertura declarados', () => {
    const martes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 2);
    fixture.componentRef.setInput('contexto', 'cliente');
    fixture.componentRef.setInput('diasApertura', ['LUNES']);
    configurar([isoEn(mesActual, martes)], false);

    expect(diasHabilitados()).toEqual([isoEn(mesActual, martes)]);
  });

  it.each(['empleado', 'sucursal'] as const)(
    'respeta los días de apertura y los cierres excepcionales en el contexto %s',
    (contexto) => {
      const lunes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 1);
      const martes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 2);
      fixture.componentRef.setInput('contexto', contexto);
      fixture.componentRef.setInput('diasApertura', ['LUNES']);
      configurar([isoEn(mesActual, lunes), isoEn(mesActual, martes)], false);

      expect(fechasVisibles()).toEqual([isoEn(mesActual, lunes)]);

      fixture.componentRef.setInput('diasCerrados', new Set([isoEn(mesActual, lunes)]));
      fixture.detectChanges();
      expect(botonesDia()).toHaveLength(0);
    },
  );

  it.each(['empleado', 'sucursal'] as const)(
    'interpreta los días de apertura en inglés del backend en el contexto %s',
    (contexto) => {
      const lunes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 1);
      const martes = primerDiaConWeekday(mesActual.getFullYear(), mesActual.getMonth(), 2);
      fixture.componentRef.setInput('contexto', contexto);
      fixture.componentRef.setInput('diasApertura', ['TUESDAY']);
      configurar([isoEn(mesActual, lunes), isoEn(mesActual, martes)], false);

      expect(fechasVisibles()).toEqual([isoEn(mesActual, martes)]);
    },
  );

  it('no muestra días ante un error y los muestra después del reintento', () => {
    fixture.componentRef.setInput(
      'errorDiasConTurno',
      'No se pudieron cargar los días con turnos. Reintentá.',
    );
    configurar([], false);

    expect(botonesDia()).toHaveLength(0);
    expect(host.textContent).toContain('No se pudieron cargar los días con turnos');

    fixture.componentRef.setInput('errorDiasConTurno', null);
    configurar([isoEn(mesActual, 9)], true);
    expect(botonesDia()).toHaveLength(0);

    configurar([isoEn(mesActual, 9)], false);
    expect(diasHabilitados()).toEqual([isoEn(mesActual, 9)]);
  });

  it('emite la fecha del día con turno seleccionado', () => {
    const fecha = isoEn(mesActual, 10);
    configurar([fecha], false);
    const emitidas: string[] = [];
    fixture.componentInstance.diaSeleccionado.subscribe((valor) => emitidas.push(valor));

    boton(fecha).click();
    fixture.detectChanges();

    expect(emitidas).toEqual([fecha]);
  });

  it('actualiza los horarios al cambiar las señales de apertura y cierre', () => {
    configurar([isoEn(mesActual, 10)], false);
    boton(isoEn(mesActual, 10)).click();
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

  it('permite navegar desde doce meses atrás hasta tres meses adelante', () => {
    const permitidos = fixture.componentInstance.mesesPermitidos();
    expect(permitidos).toHaveLength(16);

    const primero = permitidos[0];
    const ultimo = permitidos[permitidos.length - 1];
    const esperadoPrimero = new Date(mesActual.getFullYear(), mesActual.getMonth() - 12, 1);
    const esperadoUltimo = new Date(mesActual.getFullYear(), mesActual.getMonth() + 3, 1);
    expect(primero.getFullYear()).toBe(esperadoPrimero.getFullYear());
    expect(primero.getMonth()).toBe(esperadoPrimero.getMonth());
    expect(ultimo.getFullYear()).toBe(esperadoUltimo.getFullYear());
    expect(ultimo.getMonth()).toBe(esperadoUltimo.getMonth());
  });

  it('muestra el filtro de empleados solo en la agenda de sucursal', () => {
    fixture.componentRef.setInput('contexto', 'cliente');
    fixture.detectChanges();
    expect(host.querySelector('#agenda-empleados')).toBeNull();

    fixture.componentRef.setInput('contexto', 'sucursal');
    fixture.detectChanges();
    const select = host.querySelector<HTMLSelectElement>('#agenda-empleados');
    expect(select).toBeTruthy();
    expect(select!.value).toBe('ACTUALES');
  });

  it('emite el filtro de empleados y cierra la agenda del día al cambiarlo', () => {
    fixture.componentRef.setInput('contexto', 'sucursal');
    const fecha = isoEn(mesActual, 10);
    configurar([fecha], false);
    boton(fecha).click();
    fixture.detectChanges();
    expect(host.querySelector('.agenda__horarios-wrap')).not.toBeNull();

    const filtros: string[] = [];
    fixture.componentInstance.filtroEmpleadosChange.subscribe((filtro) => filtros.push(filtro));

    const select = host.querySelector<HTMLSelectElement>('#agenda-empleados')!;
    select.value = 'PASADOS';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(filtros).toEqual(['PASADOS']);
    expect(host.querySelector('.agenda__horarios-wrap')).toBeNull();
    expect(host.textContent).toContain('Seleccioná un día para ver la agenda.');
  });
});
