import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import { DsModalComponent } from '../../shared/ui/misc/misc.component';
import { TurnoDetalleModal } from '../turno-detalle-modal/turno-detalle-modal';
import { SolicitudEmpleadorDetalle } from '../solicitud-empleador-detalle/solicitud-empleador-detalle';
import type { TurnoMiniDTO } from '../../models/turno';
import type { SolicitudEmpleadorDetalleDTO } from '../../models/solicitud-empleador';
import { authService } from '../../services/auth-service';
import { NotificacionAccionService } from '../../services/notificacion-accion.service';
import { solicitudEmpleadorService } from '../../services/solicitud-empleador-service';

@Component({
  selector: 'app-notificacion-destino-host',
  standalone: true,
  imports: [DsModalComponent, TurnoDetalleModal, SolicitudEmpleadorDetalle],
  template: `
    <app-turno-detalle-modal
      [rol]="rolTurno()"
      [permitirDetallePropio]="puedeConsultarTurnosPropios()"
      [scrollAResenia]="scrollAResenia()"
      [turno]="turno()"
      (close)="cerrarTurno()"
    />

    <ds-modal
      [open]="solicitudAbierta()"
      ariaLabel="Detalle de solicitud"
      maxWidth="760px"
      (close)="cerrarSolicitud()"
    >
      <div class="notif-solicitud-modal">
        <header class="notif-solicitud-modal__header">
          <span class="notif-solicitud-modal__eyebrow">Solicitud</span>
          <h2 class="notif-solicitud-modal__titulo">Detalle de la solicitud</h2>
          <button type="button" class="notif-solicitud-modal__cerrar" aria-label="Cerrar" (click)="cerrarSolicitud()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </header>

        @if (cargandoSolicitud()) {
          <p class="notif-solicitud-modal__estado" role="status">Cargando detalle de la solicitud...</p>
        } @else if (errorSolicitud()) {
          <div class="notif-solicitud-modal__estado notif-solicitud-modal__estado--error" role="alert">
            <p>{{ errorSolicitud() }}</p>
            <button type="button" class="notif-solicitud-modal__reintentar" (click)="reintentarSolicitud()">Reintentar</button>
          </div>
        } @else if (detalleSolicitud(); as detalle) {
          <app-solicitud-empleador-detalle [detalle]="detalle" modo="usuario" />
        }
      </div>
    </ds-modal>
  `,
  styles: [`
    .notif-solicitud-modal { padding: 4px 2px 8px; }
    .notif-solicitud-modal__header { display:flex; align-items:flex-start; gap:12px; margin-bottom: 14px; }
    .notif-solicitud-modal__eyebrow { display:block; font-size:12px; color: var(--muted, #667); text-transform:uppercase; letter-spacing:.04em; }
    .notif-solicitud-modal__titulo { margin: 2px 0 0; font-size: 1.35rem; flex:1; }
    .notif-solicitud-modal__cerrar { margin-left:auto; background:none; border:1px solid transparent; border-radius:10px; width:36px; height:36px; display:grid; place-items:center; cursor:pointer; color:inherit; }
    .notif-solicitud-modal__cerrar:hover { background: rgba(0,0,0,.05); }
    .notif-solicitud-modal__cerrar svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; }
    .notif-solicitud-modal__estado { padding: 18px 6px; color: var(--muted, #556); }
    .notif-solicitud-modal__estado--error { color: #9a2f2f; }
    .notif-solicitud-modal__reintentar { margin-top:10px; padding: 8px 12px; border-radius: 10px; border:1px solid #d8b6b6; background:#fff; cursor:pointer; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificacionDestinoHost {
  private readonly acciones = inject(NotificacionAccionService);
  private readonly auth = inject(authService);
  private readonly solicitudesApi = inject(solicitudEmpleadorService);

  protected readonly turno = signal<TurnoMiniDTO | null>(null);
  protected readonly scrollAResenia = signal(false);
  protected readonly solicitudAbierta = signal(false);
  protected readonly detalleSolicitud = signal<SolicitudEmpleadorDetalleDTO | null>(null);
  protected readonly cargandoSolicitud = signal(false);
  protected readonly errorSolicitud = signal<string | null>(null);
  private solicitudIdActual: number | null = null;

  protected readonly rolTurno = computed<'CLIENTE' | 'EMPLEADO' | 'EMPLEADOR'>(() => {
    if (this.auth.tieneAlgunRol('EMPLEADOR')) return 'EMPLEADOR';
    if (this.auth.tieneAlgunRol('EMPLEADO')) return 'EMPLEADO';
    return 'CLIENTE';
  });
  protected readonly puedeConsultarTurnosPropios = computed(() => this.auth.tieneAlgunRol('CLIENTE'));

  constructor() {
    effect(() => {
      const accion = this.acciones.accion();
      if (!accion) return;
      this.acciones.cerrar();
      if (accion.tipo === 'TURNO') {
        this.abrirTurno(accion.turnoId, accion.scrollAResenia);
      } else {
        this.abrirSolicitud(accion.solicitudId);
      }
    });
  }

  private abrirTurno(turnoId: number, scrollAResenia: boolean): void {
    this.cerrarSolicitud();
    this.scrollAResenia.set(scrollAResenia);
    this.turno.set({
      id: turnoId,
      nombreServicio: 'Turno',
      fechaTurno: new Date().toISOString(),
      estadoTurno: 'PENDIENTE',
      puntuacion: null,
    });
  }

  protected cerrarTurno(): void {
    this.turno.set(null);
    this.scrollAResenia.set(false);
  }

  private abrirSolicitud(solicitudId: number): void {
    this.cerrarTurno();
    this.solicitudIdActual = solicitudId;
    this.solicitudAbierta.set(true);
    this.cargarSolicitud(solicitudId);
  }

  protected reintentarSolicitud(): void {
    if (this.solicitudIdActual) this.cargarSolicitud(this.solicitudIdActual);
  }

  private cargarSolicitud(id: number): void {
    this.cargandoSolicitud.set(true);
    this.errorSolicitud.set(null);
    this.detalleSolicitud.set(null);
    this.solicitudesApi.verDetalle(id).subscribe({
      next: (detalle) => {
        if (this.solicitudIdActual !== id) return;
        this.detalleSolicitud.set(detalle);
        this.cargandoSolicitud.set(false);
      },
      error: (err: unknown) => {
        if (this.solicitudIdActual !== id) return;
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        this.errorSolicitud.set(
          status === 403 ? 'No tenés permisos para ver esta solicitud.'
          : status === 404 ? 'No se encontró la solicitud.'
          : 'No pudimos cargar el detalle de la solicitud. Probá de nuevo.',
        );
        this.cargandoSolicitud.set(false);
      },
    });
  }

  protected cerrarSolicitud(): void {
    this.solicitudAbierta.set(false);
    this.detalleSolicitud.set(null);
    this.errorSolicitud.set(null);
    this.cargandoSolicitud.set(false);
    this.solicitudIdActual = null;
  }
}
