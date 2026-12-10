import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AgendaTurnosComponent } from '../../components/agenda-turnos/agenda-turnos.component';
import { TurnoDetalleModal } from '../../components/turno-detalle-modal/turno-detalle-modal';
import { EstadoTurno, TurnoAgendaDTO, EmpleadoAgendaDTO, FiltroEmpleadosAgenda, TurnoMiniDTO } from '../../models/turno';
import { SucursalDetalleDTO } from '../../models/sucursal';
import { sucursalService } from '../../services/sucursal-service';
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
  selector: 'app-turnos-sucursal',
  imports: [RouterLink, AgendaTurnosComponent, TurnoDetalleModal],
  templateUrl: './turnos-sucursal.html',
  styleUrl: './turnos-sucursal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * TurnosSucursal: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class TurnosSucursal {
  private readonly turnosApi = inject(turnoService);
  private readonly sucursalesApi = inject(sucursalService);
  private readonly route = inject(ActivatedRoute);

  protected readonly sucursalId = Number(this.route.snapshot.paramMap.get('sucursalId') ?? '');
  protected readonly sucursalValida = Number.isInteger(this.sucursalId) && this.sucursalId > 0;

  protected readonly estadoSeleccionado = signal<EstadoTurno>('CONFIRMADO');
  protected readonly filtroEmpleados = signal<FiltroEmpleadosAgenda>('ACTUALES');
  protected readonly fechaSeleccionada = signal<string | null>(hoyISO());
  protected readonly turnos = signal<readonly TurnoAgendaDTO[]>([]);
  protected readonly empleados = signal<readonly EmpleadoAgendaDTO[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sucursal = signal<SucursalDetalleDTO | null>(null);
  protected readonly diasCerrados = signal<Set<string>>(new Set());
  protected readonly fotoSucursalFallida = signal(false);
  protected readonly diasConTurno = signal<Set<string>>(new Set<string>());
  protected readonly cargandoDiasConTurno = signal(false);
  protected readonly errorDiasConTurno = signal<string | null>(null);

  protected readonly diasApertura = computed(() => this.sucursal()?.diasApertura ?? []);
  protected readonly horaApertura = computed(() => this.sucursal()?.horaApertura ?? '00:00');
  protected readonly horaCierre = computed(() => this.sucursal()?.horaCierre ?? '23:59');
  protected readonly nombreSucursal = computed(() => this.sucursal()?.nombre ?? `Sucursal #${this.sucursalId}`);

  protected readonly turnoSeleccionado = signal<TurnoMiniDTO | null>(null);
  private mesVisible = new Date();
  private requestDiasId = 0;
  private requestAgendaId = 0;

  constructor() {
    if (this.sucursalValida) {
      this.sucursalesApi.obtenerPorId(this.sucursalId, true).subscribe({
        next: (s: SucursalDetalleDTO) => this.sucursal.set(s),
        error: () => this.sucursal.set(null),
      });
      this.cargarCierres();
      this.cargarAgenda();
      this.cargarDiasConTurno(new Date());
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
    this.limpiarAgenda();
    this.cargarDiasConTurno(this.mesVisible);
  }

  protected onFiltroEmpleadosChange(filtro: FiltroEmpleadosAgenda): void {
    this.filtroEmpleados.set(filtro);
    this.limpiarAgenda();
    this.cargarDiasConTurno(this.mesVisible);
  }

  protected onMesVisibleChange(mes: Date): void {
    this.mesVisible = mes;
    this.limpiarAgenda();
    this.cargarDiasConTurno(mes);
  }

  protected reintentarDiasConTurno(): void {
    this.cargarDiasConTurno(this.mesVisible);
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
    this.turnosApi.agendaSucursalDias(
      this.sucursalId,
      fmt(desde),
      fmt(hasta),
      this.estadoSeleccionado(),
      this.filtroEmpleados(),
    ).subscribe({
      next: (fechas) => {
        if (reqId !== this.requestDiasId) return;
        this.diasConTurno.set(new Set(fechas || []));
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
    this.empleados.set([]);
    this.cargando.set(false);
    this.error.set(null);
    this.turnoSeleccionado.set(null);
  }

  private cargarAgenda(): void {
    if (!this.sucursalValida) return;
    const fecha = this.fechaSeleccionada();
    if (!fecha) {
      this.turnos.set([]);
      this.empleados.set([]);
      return;
    }
    const reqId = ++this.requestAgendaId;
    this.cargando.set(true);
    this.error.set(null);
    this.turnosApi.agendaSucursalDiaEmpleados(
      this.sucursalId,
      fecha,
      this.estadoSeleccionado(),
      this.filtroEmpleados(),
    ).subscribe({
      next: (data) => {
        if (reqId !== this.requestAgendaId) return;
        this.empleados.set(data?.empleados || []);
        this.turnos.set(data?.turnos || []);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        if (reqId !== this.requestAgendaId) return;
        this.error.set(err?.error?.message || 'No se pudo cargar la agenda.');
        this.turnos.set([]);
        this.empleados.set([]);
        this.cargando.set(false);
      },
    });
  }
}
