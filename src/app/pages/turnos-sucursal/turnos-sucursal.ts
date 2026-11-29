import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AgendaTurnosComponent } from '../../components/agenda-turnos/agenda-turnos.component';
import { TurnoDetalleModal } from '../../components/turno-detalle-modal/turno-detalle-modal';
import { EstadoTurno, TurnoAgendaDTO, EmpleadoAgendaDTO, TurnoMiniDTO } from '../../models/turno';
import { SucursalDetalleDTO } from '../../models/sucursal';
import { sucursalService } from '../../services/sucursal-service';
import { turnoService } from '../../services/turno-service';

function hoyISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

@Component({
  selector: 'app-turnos-sucursal',
  imports: [RouterLink, AgendaTurnosComponent, TurnoDetalleModal],
  templateUrl: './turnos-sucursal.html',
  styleUrl: './turnos-sucursal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TurnosSucursal {
  private readonly turnosApi = inject(turnoService);
  private readonly sucursalesApi = inject(sucursalService);
  private readonly route = inject(ActivatedRoute);

  protected readonly sucursalId = Number(this.route.snapshot.paramMap.get('sucursalId') ?? '');
  protected readonly sucursalValida = Number.isInteger(this.sucursalId) && this.sucursalId > 0;

  protected readonly estadoSeleccionado = signal<EstadoTurno>('CONFIRMADO');
  protected readonly fechaSeleccionada = signal<string | null>(hoyISO());
  protected readonly turnos = signal<readonly TurnoAgendaDTO[]>([]);
  protected readonly empleados = signal<readonly EmpleadoAgendaDTO[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sucursal = signal<SucursalDetalleDTO | null>(null);
  protected readonly diasCerrados = signal<Set<string>>(new Set());
  protected readonly fotoSucursalFallida = signal(false);

  protected readonly diasApertura = computed(() => this.sucursal()?.diasApertura ?? []);
  protected readonly horaApertura = computed(() => this.sucursal()?.horaApertura ?? '00:00');
  protected readonly horaCierre = computed(() => this.sucursal()?.horaCierre ?? '23:59');
  protected readonly nombreSucursal = computed(() => this.sucursal()?.nombre ?? `Sucursal #${this.sucursalId}`);

  protected readonly turnoSeleccionado = signal<TurnoMiniDTO | null>(null);

  constructor() {
    if (this.sucursalValida) {
      this.sucursalesApi.obtenerPorId(this.sucursalId, true).subscribe({
        next: (s: SucursalDetalleDTO) => this.sucursal.set(s),
        error: () => this.sucursal.set(null),
      });
      this.cargarCierres();
      this.cargarAgenda();
    } else {
      this.error.set('Sucursal inválida.');
    }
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

  protected marcarFotoSucursalFallida(): void {
    this.fotoSucursalFallida.set(true);
  }

  private cargarCierres(): void {
    this.sucursalesApi.listarCierresExcepcionales(this.sucursalId).subscribe({
      next: (resp) => {
        const fechas = (resp?.fechas || []).map((f: string) => f);
        this.diasCerrados.set(new Set(fechas));
      },
      error: () => this.diasCerrados.set(new Set()),
    });
  }

  private cargarAgenda(): void {
    if (!this.sucursalValida) return;
    const fecha = this.fechaSeleccionada();
    if (!fecha) {
      this.turnos.set([]);
      this.empleados.set([]);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.turnosApi.agendaSucursalDiaEmpleados(this.sucursalId, fecha, this.estadoSeleccionado()).subscribe({
      next: (data) => {
        this.empleados.set(data?.empleados || []);
        this.turnos.set(data?.turnos || []);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err?.error?.message || 'No se pudo cargar la agenda.');
        this.turnos.set([]);
        this.empleados.set([]);
        this.cargando.set(false);
      },
    });
  }
}
