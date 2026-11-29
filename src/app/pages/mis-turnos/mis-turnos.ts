import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { AgendaTurnosComponent } from '../../components/agenda-turnos/agenda-turnos.component';
import { TurnoDetalleModal } from '../../components/turno-detalle-modal/turno-detalle-modal';
import { EstadoTurno, TurnoAgendaDTO, TurnoMiniDTO } from '../../models/turno';
import { turnoService } from '../../services/turno-service';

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
export class MisTurnos {
  private readonly turnosApi = inject(turnoService);
  private readonly route = inject(ActivatedRoute);

  protected readonly estadoSeleccionado = signal<EstadoTurno>('PENDIENTE');
  protected readonly fechaSeleccionada = signal<string | null>(hoyISO());
  protected readonly turnos = signal<readonly TurnoAgendaDTO[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly turnoSeleccionado = signal<TurnoMiniDTO | null>(null);
  protected readonly reseniaExito = signal<string | null>(null);

  constructor() {
    const pago = this.route.snapshot.queryParamMap.get('pago');
    if (pago) {
      this.reseniaExito.set(pago === 'aprobado' ? 'Pago aprobado.' : 'Pago rechazado.');
    }
    this.cargarAgenda();
  }

  protected onDiaSeleccionado(fecha: string): void {
    this.fechaSeleccionada.set(fecha);
    this.cargarAgenda();
  }

  protected onEstadoChange(estado: EstadoTurno): void {
    this.estadoSeleccionado.set(estado);
    this.cargarAgenda();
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

  private cargarAgenda(): void {
    const fecha = this.fechaSeleccionada();
    if (!fecha) {
      this.turnos.set([]);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.turnosApi.agendaPropiaDia(fecha, this.estadoSeleccionado()).subscribe({
      next: (data: TurnoAgendaDTO[]) => {
        this.turnos.set(data || []);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err?.error?.message || 'No se pudo cargar la agenda.');
        this.turnos.set([]);
        this.cargando.set(false);
      },
    });
  }
}
