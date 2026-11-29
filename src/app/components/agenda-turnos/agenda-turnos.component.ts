import { CommonModule, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  LOCALE_ID,
  Output,
  computed,
  input,
  signal,
} from '@angular/core';
import { EstadoTurno, TurnoAgendaDTO, EmpleadoAgendaDTO } from '../../models/turno';

registerLocaleData(localeEs);

export type AgendaContexto = 'cliente' | 'empleado' | 'sucursal';

export interface AgendaDiaOpcion {
  fecha: string; // YYYY-MM-DD
  dia: number;
  habilitado: boolean;
  etiquetaSemana: string;
}

interface TurnoPosicion {
  readonly turno: TurnoAgendaDTO;
  readonly posicion: string;
}

interface BloqueHorario {
  readonly etiqueta: string;
  readonly slots: readonly string[];
  readonly turnos: readonly TurnoPosicion[];
  readonly filasGrid: string;
}

@Component({
  selector: 'app-agenda-turnos',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './agenda-turnos.component.html',
  styleUrl: './agenda-turnos.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: LOCALE_ID, useValue: 'es-AR' }],
})
export class AgendaTurnosComponent {
  readonly contexto = input<AgendaContexto>('cliente');
  @Input() estadoTurno: EstadoTurno = 'PENDIENTE';
  readonly turnos = input<readonly TurnoAgendaDTO[]>([]);
  readonly empleados = input<readonly EmpleadoAgendaDTO[]>([]);
  readonly horaApertura = input('00:00');
  readonly horaCierre = input('23:59');
  readonly diasApertura = input<readonly string[]>([]);
  readonly diasCerrados = input<ReadonlySet<string>>(new Set());
  /** Fechas YYYY-MM-DD que tienen turnos (si se provee, solo esas se habilitan). */
  readonly diasConTurno = input<ReadonlySet<string>>(new Set<string>());
  readonly usarDiasConTurno = input(false);
  @Input() cargando = false;
  readonly cargandoDiasConTurno = input(false);
  @Input() errorDiasConTurno: string | null = null;

  @Output() readonly diaSeleccionado = new EventEmitter<string>();
  @Output() readonly estadoTurnoChange = new EventEmitter<EstadoTurno>();
  @Output() readonly abrirDetalle = new EventEmitter<number>();
  @Output() readonly mesVisibleChange = new EventEmitter<Date>();

  readonly mesActual = signal(this.mesInicio(new Date()));
  readonly diaSeleccionadoSignal = signal<string | null>(null);

  readonly mesesPermitidos = computed(() => {
    const base = new Date();
    const out: Date[] = [];
    for (let i = -3; i <= 3; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
      out.push(d);
    }
    return out;
  });

  readonly diasDelMes = computed<AgendaDiaOpcion[]>(() => {
    const mes = this.mesActual();
    const year = mes.getFullYear();
    const month = mes.getMonth();
    const last = new Date(year, month + 1, 0).getDate();
    const opciones: AgendaDiaOpcion[] = [];
    const aperturaRaw = (this.diasApertura() || []).map((d) => this.normalizarDiaApertura(d));
    const aperturaSet = new Set(aperturaRaw.filter(Boolean));
    const abreTodos = this.contexto() === 'cliente' || aperturaSet.size === 0;
    const usarDias = this.usarDiasConTurno();
    const cargandoDias = this.cargandoDiasConTurno();
    const diasSet = this.diasConTurno() || new Set<string>();
    for (let day = 1; day <= last; day++) {
      const d = new Date(year, month, day);
      const fecha = this.formatearFecha(d);
      const dow = this.normalizarDiaApertura(this.diaSemanaEs(d));
      const esApertura = abreTodos ? true : aperturaSet.has(dow);
      const cerrado = this.diasCerrados().has(fecha);
      const baseHabil = esApertura && !cerrado;
      if (usarDias && (cargandoDias || !diasSet.has(fecha) || !baseHabil)) {
        continue;
      }
      opciones.push({
        fecha,
        dia: day,
        habilitado: baseHabil,
        etiquetaSemana: this.etiquetaSemana(d),
      });
    }
    return opciones;
  });

  /** Vacío significa "sin turnos en el mes", no "sin días laborables". */
  readonly sinTurnosEnMesVisible = computed(() => {
    if (!this.usarDiasConTurno()) return false;
    const mes = this.mesActual();
    const prefijo = `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}-`;
    for (const fecha of this.diasConTurno()) {
      if (fecha.startsWith(prefijo)) return false;
    }
    return true;
  });

  readonly slots = computed(() => {
    const ha = this.parseHora(this.horaApertura() || '00:00');
    const hc = this.parseHora(this.horaCierre() || '23:59');
    const startMin = ha.h * 60 + ha.m;
    const endMin = hc.h * 60 + hc.m;
    const step = 30;
    const out: string[] = [];
    for (let m = startMin; m <= endMin; m += step) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      out.push(`${hh}:${mm}`);
    }
    return out;
  });

  /** Unidad temporal compartida por los tres contextos. */
  private readonly minutosFila = 30;
  private readonly altoFilaBase = 56;
  private readonly altoFilaConTurno = 96;

  readonly columnasGrid = computed(
    () => `var(--agenda-hora-col) repeat(${this.empleados().length}, var(--agenda-emp-col))`,
  );

  /**
   * Mis turnos y turnos asignados: dos bloques cronológicos consecutivos.
   * Usan la misma grilla y el mismo cálculo de posición/altura que sucursal.
   */
  readonly bloquesHorarios = computed<readonly BloqueHorario[]>(() => {
    if (this.contexto() === 'sucursal') return [];
    const slots = this.slots();
    const mitad = Math.ceil(slots.length / 2);
    const grupos = [slots.slice(0, mitad), slots.slice(mitad)].filter((g) => g.length > 0);
    return grupos.map((grupo, indiceGrupo) => {
      const inicioMin = this.horaEnMinutos(grupo[0]);
      const finMin = this.horaEnMinutos(grupo[grupo.length - 1]) + this.minutosFila;
      const turnos = (this.turnos() || []).filter((t) => {
        const inicio = this.inicioTurnoEnMinutos(t);
        // Los turnos anteriores a la apertura se anclan al primer bloque, como antes.
        return inicio < inicioMin ? indiceGrupo === 0 : inicio >= inicioMin && inicio < finMin;
      });
      return {
        etiqueta: `${grupo[0]} – ${grupo[grupo.length - 1]}`,
        slots: grupo,
        turnos: turnos.map((t) => ({
          turno: t,
          posicion: this.posicionTurno(t, inicioMin).fila,
        })),
        filasGrid: this.filasGridPara(grupo, turnos, inicioMin),
      };
    });
  });

  /** Una franja crece si algún turno visible la intersecta; las demás conservan la altura base. */
  readonly alturasFilas = computed<readonly number[]>(() => {
    const idsVisibles = new Set(this.empleados().map((emp) => emp.id));
    const turnos = this.turnos().filter(
      (t) => t.empleadoId !== null && idsVisibles.has(t.empleadoId),
    );
    return this.alturasFilasPara(this.slots(), turnos, this.aperturaEnMinutos());
  });

  readonly filasGrid = computed(() =>
    this.alturasFilas().map((alto) => `minmax(${alto}px, auto)`).join(' '),
  );

  /** Fila de inicio y cantidad de franjas que abarca un turno según su duración real. */
  filaTurno(t: TurnoAgendaDTO): string {
    return this.posicionTurno(t, this.aperturaEnMinutos()).fila;
  }

  private filasGridPara(
    slots: readonly string[],
    turnos: readonly TurnoAgendaDTO[],
    inicioBloqueMin: number,
  ): string {
    return this.alturasFilasPara(slots, turnos, inicioBloqueMin)
      .map((alto) => `minmax(${alto}px, auto)`)
      .join(' ');
  }

  private alturasFilasPara(
    slots: readonly string[],
    turnos: readonly TurnoAgendaDTO[],
    inicioBloqueMin: number,
  ): readonly number[] {
    return slots.map((_slot, indice) => {
      const desde = indice * this.minutosFila;
      const hasta = desde + this.minutosFila;
      const conTurno = turnos.some((t) => {
        const posicion = this.posicionTurno(t, inicioBloqueMin);
        return (
          posicion.desde < hasta &&
          posicion.desde + posicion.franjas * this.minutosFila > desde
        );
      });
      return conTurno ? this.altoFilaConTurno : this.altoFilaBase;
    });
  }

  private posicionTurno(
    t: TurnoAgendaDTO,
    inicioBloqueMin: number,
  ): { readonly fila: string; readonly desde: number; readonly franjas: number } {
    const desde = Math.max(0, this.inicioTurnoEnMinutos(t) - inicioBloqueMin);
    const franjas = Math.ceil(this.duracionTurno(t) / this.minutosFila);
    return { fila: `${Math.floor(desde / this.minutosFila) + 1} / span ${franjas}`, desde, franjas };
  }

  private duracionTurno(t: TurnoAgendaDTO): number {
    return Math.max(this.minutosFila, t.duracionMinutos || this.minutosFila);
  }

  private inicioTurnoEnMinutos(t: TurnoAgendaDTO): number {
    const fecha = new Date(t.fechaHora);
    return fecha.getHours() * 60 + fecha.getMinutes();
  }

  private aperturaEnMinutos(): number {
    const apertura = this.parseHora(this.horaApertura() || '00:00');
    return apertura.h * 60 + apertura.m;
  }

  private horaEnMinutos(hora: string): number {
    const { h, m } = this.parseHora(hora);
    return h * 60 + m;
  }

  seleccionarMes(d: Date): void {
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const allowed = this.mesesPermitidos().some((m) => `${m.getFullYear()}-${m.getMonth()}` === key);
    if (!allowed) return;
    const nuevo = new Date(d.getFullYear(), d.getMonth(), 1);
    this.mesActual.set(nuevo);
    this.mesVisibleChange.emit(nuevo);
  }

  puedeAnterior(): boolean {
    const cur = this.mesActual();
    const min = this.mesesPermitidos()[0];
    return cur.getFullYear() > min.getFullYear() || (cur.getFullYear() === min.getFullYear() && cur.getMonth() > min.getMonth());
  }

  puedeSiguiente(): boolean {
    const cur = this.mesActual();
    const max = this.mesesPermitidos()[this.mesesPermitidos().length - 1];
    return cur.getFullYear() < max.getFullYear() || (cur.getFullYear() === max.getFullYear() && cur.getMonth() < max.getMonth());
  }

  irAnteriorMes(): void {
    if (!this.puedeAnterior()) return;
    const cur = this.mesActual();
    const nuevo = new Date(cur.getFullYear(), cur.getMonth() - 1, 1);
    this.mesActual.set(nuevo);
    this.mesVisibleChange.emit(nuevo);
  }

  irSiguienteMes(): void {
    if (!this.puedeSiguiente()) return;
    const cur = this.mesActual();
    const nuevo = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    this.mesActual.set(nuevo);
    this.mesVisibleChange.emit(nuevo);
  }

  seleccionarDia(fecha: string, habilitado: boolean): void {
    if (this.cargandoDiasConTurno()) return;
    if (!habilitado) return;
    this.diaSeleccionadoSignal.set(fecha);
    this.diaSeleccionado.emit(fecha);
  }

  onDiasWheel(ev: WheelEvent): void {
    const el = ev.currentTarget as HTMLElement | null;
    if (!el) return;
    if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
      el.scrollLeft += ev.deltaY;
      ev.preventDefault();
    }
  }

  cambiarEstado(estado: EstadoTurno): void {
    this.diaSeleccionadoSignal.set(null);
    this.estadoTurnoChange.emit(estado);
  }

  nombreEmpleado(t: TurnoAgendaDTO): string {
    return `${t.empleadoNombre ?? ''} ${t.empleadoApellido ?? ''}`.trim() || 'Empleado';
  }

  nombreCliente(t: TurnoAgendaDTO): string {
    return `${t.clienteNombre ?? ''} ${t.clienteApellido ?? ''}`.trim() || 'Cliente';
  }

  horaInicio(t: TurnoAgendaDTO): string {
    const d = new Date(t.fechaHora);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  horaFin(t: TurnoAgendaDTO): string {
    const d = new Date(t.fechaHora);
    const fin = new Date(d.getTime() + (t.duracionMinutos || 0) * 60000);
    return `${String(fin.getHours()).padStart(2, '0')}:${String(fin.getMinutes()).padStart(2, '0')}`;
  }

  turnosEnSlot(slot: string): TurnoAgendaDTO[] {
    const [sh, sm] = slot.split(':').map(Number);
    const slotMin = sh * 60 + sm;
    return (this.turnos() || []).filter((t) => {
      const d = new Date(t.fechaHora);
      const start = d.getHours() * 60 + d.getMinutes();
      const end = start + (t.duracionMinutos || 0);
      return slotMin >= start && slotMin < end;
    });
  }

  turnosPorEmpleado(empleadoId: number): TurnoAgendaDTO[] {
    return (this.turnos() || []).filter((t) => t.empleadoId === empleadoId);
  }

  private mesInicio(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }

  private formatearFecha(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private diaSemanaEs(d: Date): string {
    const map = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
    return map[d.getDay()];
  }

  private etiquetaSemana(d: Date): string {
    const map = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    return map[d.getDay()];
  }

  private normalizarDiaApertura(valor: string): string {
    if (!valor) return '';
    const normalizado = valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\s+/g, '_');
    const alias: Readonly<Record<string, string>> = {
      MONDAY: 'LUNES',
      TUESDAY: 'MARTES',
      WEDNESDAY: 'MIERCOLES',
      THURSDAY: 'JUEVES',
      FRIDAY: 'VIERNES',
      SATURDAY: 'SABADO',
      SUNDAY: 'DOMINGO',
      LUN: 'LUNES',
      MAR: 'MARTES',
      MIE: 'MIERCOLES',
      JUE: 'JUEVES',
      VIE: 'VIERNES',
      SAB: 'SABADO',
      DOM: 'DOMINGO',
    };
    return alias[normalizado] ?? normalizado;
  }

  private parseHora(h: string): { h: number; m: number } {
    const parts = (h || '00:00').split(':');
    return { h: Number(parts[0] || 0), m: Number(parts[1] || 0) };
  }
}
