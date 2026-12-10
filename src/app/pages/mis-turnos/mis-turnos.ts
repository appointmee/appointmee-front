import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { AgendaTurnosComponent } from '../../components/agenda-turnos/agenda-turnos.component';
import { TurnoDetalleModal } from '../../components/turno-detalle-modal/turno-detalle-modal';
import { EstadoTurno, TurnoAgendaDTO, TurnoMiniDTO } from '../../models/turno';
import { turnoService } from '../../services/turno-service';

/**
 * hoyISO: funci?n de soporte del frontend.
 */
function hoyISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

@Component({
  selector: 'app-mis-turnos',
  imports: [AgendaTurnosComponent, TurnoDetalleModal],
  templateUrl: './mis-turnos.html',
  styleUrl: './mis-turnos.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * MisTurnos: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class MisTurnos {
  private readonly turnosApi = inject(turnoService);
  private readonly route = inject(ActivatedRoute);

  protected readonly estadoSeleccionado = signal<EstadoTurno>('PENDIENTE');
  protected readonly fechaSeleccionada = signal<string | null>(hoyISO());
  protected readonly turnos = signal<readonly TurnoAgendaDTO[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly diasConTurno = signal<Set<string>>(new Set<string>());
  protected readonly cargandoDiasConTurno = signal(false);
  protected readonly errorDiasConTurno = signal<string | null>(null);

  protected readonly turnoSeleccionado = signal<TurnoMiniDTO | null>(null);
  protected readonly reseniaExito = signal<string | null>(null);

  private requestDiasId = 0;
  private requestAgendaId = 0;

  constructor() {
    const pago = this.route.snapshot.queryParamMap.get('pago');
    if (pago) {
      this.reseniaExito.set(pago === 'aprobado' ? 'Reserva confirmada.' : 'Pago rechazado.');
    }
    this.cargarAgenda();
    this.cargarDiasConTurno(new Date());
  }

  protected onDiaSeleccionado(fecha: string): void {
    this.fechaSeleccionada.set(fecha);
    this.cargarAgenda();
  }

  protected onEstadoChange(estado: EstadoTurno): void {
    this.estadoSeleccionado.set(estado);
    this.limpiarAgenda();
    this.cargarDiasConTurno(new Date());
  }

  protected onMesVisibleChange(mes: Date): void {
    this.cargarDiasConTurno(mes);
  }

  protected reintentarDiasConTurno(): void {
    this.cargarDiasConTurno(new Date());
  }

  protected abrirDetalle(turnoId: number): void {
    const found = (this.turnos() || []).find((t) => t.id === turnoId) || null;
    if (!found) return;
    this.turnoSeleccionado.set({
      id: found.id,
      nombreServicio: found.nombreServicio,
      fechaTurno: found.fechaHora,
      estadoTurno: found.estadoTurno,
      puntuacion: null,
    });
  }

  protected cerrarDetalle(): void {
    this.turnoSeleccionado.set(null);
  }

  /** El modal avisa cuando el pago se acredita y el turno deja de estar PENDIENTE. */
  protected onTurnoActualizado(evento: { id: number; estadoTurno: EstadoTurno }): void {
    if (evento.estadoTurno === 'CONFIRMADO') {
      this.reseniaExito.set('Reserva confirmada.');
    } else if (evento.estadoTurno === 'PAGO_RECHAZADO') {
      this.reseniaExito.set('Pago rechazado.');
    } else if (evento.estadoTurno === 'CANCELADO') {
      this.reseniaExito.set('Turno cancelado.');
    }

    if (evento.estadoTurno !== this.estadoSeleccionado()) {
      this.turnos.update((turnos) => turnos.filter((turno) => turno.id !== evento.id));
    } else {
      this.turnos.update((turnos) =>
        turnos.map((turno) =>
          turno.id === evento.id
            ? { ...turno, estadoTurno: evento.estadoTurno }
            : turno,
        ),
      );
    }
    this.cargarDiasConTurno(new Date());
  }

  private cargarDiasConTurno(mesRef: Date): void {
    const reqId = ++this.requestDiasId;
    const base = mesRef ? new Date(mesRef.getFullYear(), mesRef.getMonth(), 1) : new Date();
    const desde = new Date(base.getFullYear(), base.getMonth() - 12, 1);
    const hasta = new Date(base.getFullYear(), base.getMonth() + 4, 0);
    const fmt = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    this.cargandoDiasConTurno.set(true);
    this.errorDiasConTurno.set(null);
    this.turnosApi.agendaPropiaDias(fmt(desde), fmt(hasta), this.estadoSeleccionado()).subscribe({
      next: (data) => {
        if (reqId !== this.requestDiasId) return;
        this.diasConTurno.set(new Set(data || []));
        this.cargandoDiasConTurno.set(false);
      },
      error: () => {
        if (reqId !== this.requestDiasId) return;
        this.diasConTurno.set(new Set<string>());
        this.errorDiasConTurno.set('No se pudieron cargar los días con turnos. Reintentá.');
        this.cargandoDiasConTurno.set(false);
      },
    });
  }

  private limpiarAgenda(): void {
    this.requestAgendaId++;
    this.fechaSeleccionada.set(null);
    this.turnos.set([]);
    this.cargando.set(false);
    this.error.set(null);
    this.turnoSeleccionado.set(null);
  }

  private cargarAgenda(): void {
    const fecha = this.fechaSeleccionada();
    if (!fecha) {
      this.turnos.set([]);
      return;
    }
    const reqId = ++this.requestAgendaId;
    this.cargando.set(true);
    this.error.set(null);
    this.turnosApi.agendaPropiaDia(fecha, this.estadoSeleccionado()).subscribe({
      next: (data: TurnoAgendaDTO[]) => {
        if (reqId !== this.requestAgendaId) return;
        this.turnos.set(data || []);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        if (reqId !== this.requestAgendaId) return;
        this.error.set(err?.error?.message || 'No se pudo cargar la agenda.');
        this.turnos.set([]);
        this.cargando.set(false);
      },
    });
  }
}
