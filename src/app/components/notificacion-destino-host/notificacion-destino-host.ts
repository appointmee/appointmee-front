import { HttpErrorResponse } from '@angular/common/http';
import type { Observable } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import { DsModalComponent } from '../../shared/ui/misc/misc.component';
import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { TurnoDetalleModal } from '../turno-detalle-modal/turno-detalle-modal';
import { SolicitudEmpleadorDetalle } from '../solicitud-empleador-detalle/solicitud-empleador-detalle';
import { SolicitudEmpleadoDetalle } from '../solicitud-empleado-detalle/solicitud-empleado-detalle';
import type { TurnoMiniDTO } from '../../models/turno';
import type { SolicitudEmpleadorDetalleDTO } from '../../models/solicitud-empleador';
import type { SolicitudEmpleadoDetalleDTO } from '../../models/solicitud-empleado';
import { authService } from '../../services/auth-service';
import { NotificacionAccionService } from '../../services/notificacion-accion.service';
import { solicitudEmpleadorService } from '../../services/solicitud-empleador-service';
import { solicitudEmpleadoService } from '../../services/solicitud-empleado-service';

type SolicitudAbierta = { id: number; tipo: 'SOLICITUD' | 'INVITACION' };

@Component({
  selector: 'app-notificacion-destino-host',
  standalone: true,
  imports: [DsModalComponent, DsButtonComponent, TurnoDetalleModal, SolicitudEmpleadorDetalle, SolicitudEmpleadoDetalle],
  template: `
    <app-turno-detalle-modal
      [rol]="rolTurno()"
      [scrollAResenia]="scrollAResenia()"
      [turno]="turno()"
      (close)="cerrarTurno()"
    />

    <ds-modal
      [open]="solicitudAbierta() !== null"
      [ariaLabel]="tituloSolicitud()"
      maxWidth="760px"
      (close)="cerrarSolicitud()"
    >
      <div class="notif-solicitud-modal">
        <header class="notif-solicitud-modal__header">
          <span class="notif-solicitud-modal__eyebrow">Solicitud</span>
          <h2 class="notif-solicitud-modal__titulo">{{ tituloSolicitud() }}</h2>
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
        } @else if (detalleInvitacion(); as detalle) {
          <app-solicitud-empleado-detalle [detalle]="detalle" [tipo]="detalle.esInvitado ? 'recibida' : 'enviada'" />
        } @else if (detalleSolicitud(); as detalle) {
          <app-solicitud-empleador-detalle [detalle]="detalle" [modo]="esAdministrador() ? 'admin' : 'usuario'" />
        }
        @if (errorResolucion(); as error) {
          <p role="alert">{{ error }}</p>
        }
        @if (puedeResolver() && !cargandoSolicitud() && !errorSolicitud()) {
          <div class="notif-solicitud-modal__acciones" aria-label="Resolver solicitud">
            <button dsButton type="button" [disabled]="resolviendo() !== null"
              [loading]="resolviendo() === 'rechazar'" (click)="resolver('rechazar')">Rechazar</button>
            <button dsButton type="button" variant="primary" [disabled]="resolviendo() !== null"
              [loading]="resolviendo() === 'aprobar'" (click)="resolver('aprobar')">
              {{ solicitudAbierta()?.tipo === 'INVITACION' ? 'Aceptar invitación' : 'Aprobar solicitud' }}
            </button>
          </div>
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
    .notif-solicitud-modal__acciones { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:var(--space-2); margin-top:var(--space-3); }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificacionDestinoHost {
  private readonly acciones = inject(NotificacionAccionService);
  private readonly auth = inject(authService);
  private readonly solicitudesApi = inject(solicitudEmpleadorService);
  private readonly invitacionesApi = inject(solicitudEmpleadoService);

  protected readonly turno = signal<TurnoMiniDTO | null>(null);
  protected readonly scrollAResenia = signal(false);
  protected readonly solicitudAbierta = signal<SolicitudAbierta | null>(null);
  protected readonly detalleSolicitud = signal<SolicitudEmpleadorDetalleDTO | null>(null);
  protected readonly detalleInvitacion = signal<SolicitudEmpleadoDetalleDTO | null>(null);
  protected readonly cargandoSolicitud = signal(false);
  protected readonly errorSolicitud = signal<string | null>(null);
  protected readonly resolviendo = signal<'aprobar' | 'rechazar' | null>(null);
  protected readonly errorResolucion = signal<string | null>(null);
  protected readonly tituloSolicitud = computed(() =>
    this.solicitudAbierta()?.tipo === 'INVITACION' ? 'Detalle de la invitación' : 'Detalle de la solicitud',
  );
  protected readonly esAdministrador = computed(() => this.auth.tieneAlgunRol('ADMINISTRADOR'));
  protected readonly puedeResolver = computed(() => {
    const invitacion = this.detalleInvitacion();
    if (invitacion) {
      return invitacion.esInvitado === true && invitacion.estadoSolicitud === 'PENDIENTE'
        && this.auth.tieneAlgunRol('CLIENTE');
    }
    return this.detalleSolicitud()?.estado === 'PENDIENTE' && this.esAdministrador();
  });

  protected readonly rolTurno = computed<'CLIENTE' | 'EMPLEADO' | 'EMPLEADOR'>(() => {
    if (this.auth.tieneAlgunRol('EMPLEADOR')) return 'EMPLEADOR';
    if (this.auth.tieneAlgunRol('EMPLEADO')) return 'EMPLEADO';
    return 'CLIENTE';
  });

  constructor() {
    effect(() => {
      const accion = this.acciones.accion();
      if (!accion) return;
      this.acciones.cerrar();
      if (accion.tipo === 'TURNO') {
        this.abrirTurno(accion.turnoId, accion.scrollAResenia);
      } else {
        this.abrirSolicitud({ id: accion.solicitudId, tipo: accion.tipo });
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

  private abrirSolicitud(solicitud: SolicitudAbierta): void {
    this.cerrarTurno();
    this.cerrarSolicitud();
    this.solicitudAbierta.set(solicitud);
    this.cargarSolicitud(solicitud);
  }

  protected reintentarSolicitud(): void {
    const solicitud = this.solicitudAbierta();
    if (solicitud) this.cargarSolicitud(solicitud);
  }

  private cargarSolicitud(solicitud: SolicitudAbierta): void {
    this.cargandoSolicitud.set(true);
    this.errorSolicitud.set(null);
    this.detalleSolicitud.set(null);
    this.detalleInvitacion.set(null);
    const consulta: Observable<SolicitudEmpleadoDetalleDTO | SolicitudEmpleadorDetalleDTO> = solicitud.tipo === 'INVITACION'
      ? this.invitacionesApi.verDetalle(solicitud.id)
      : this.solicitudesApi.verDetalle(solicitud.id);
    consulta.subscribe({
      next: (detalle) => {
        if (this.solicitudAbierta() !== solicitud) return;
        if ('estadoSolicitud' in detalle) this.detalleInvitacion.set(detalle);
        else this.detalleSolicitud.set(detalle);
        this.cargandoSolicitud.set(false);
      },
      error: (err: unknown) => {
        if (this.solicitudAbierta() !== solicitud) return;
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

  protected resolver(accion: 'aprobar' | 'rechazar'): void {
    const solicitud = this.solicitudAbierta();
    if (!solicitud || !this.puedeResolver() || this.resolviendo()) return;
    this.resolviendo.set(accion);
    this.errorResolucion.set(null);
    const api = solicitud.tipo === 'INVITACION' ? this.invitacionesApi : this.solicitudesApi;
    api[accion](solicitud.id).subscribe({
      next: () => {
        if (this.solicitudAbierta() !== solicitud) return;
        this.resolviendo.set(null);
        this.cargarSolicitud(solicitud);
      },
      error: (error: HttpErrorResponse) => {
        if (this.solicitudAbierta() !== solicitud) return;
        this.resolviendo.set(null);
        this.errorResolucion.set('No pudimos resolver la solicitud. Revisá su estado o intentá de nuevo.');
        if (error.status === 409) this.cargarSolicitud(solicitud);
      },
    });
  }

  protected cerrarSolicitud(): void {
    this.solicitudAbierta.set(null);
    this.detalleSolicitud.set(null);
    this.detalleInvitacion.set(null);
    this.errorSolicitud.set(null);
    this.cargandoSolicitud.set(false);
    this.errorResolucion.set(null);
    this.resolviendo.set(null);
  }
}
