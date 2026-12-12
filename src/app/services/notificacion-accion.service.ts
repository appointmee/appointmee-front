import { Injectable, signal } from '@angular/core';

export type NotificacionDestinoAccion =
  | { tipo: 'TURNO'; turnoId: number; scrollAResenia: boolean }
  | { tipo: 'SOLICITUD' | 'INVITACION'; solicitudId: number };

@Injectable({ providedIn: 'root' })
export class NotificacionAccionService {
  readonly accion = signal<NotificacionDestinoAccion | null>(null);

  abrirTurno(turnoId: number, scrollAResenia = false): void {
    this.accion.set({ tipo: 'TURNO', turnoId, scrollAResenia });
  }

  abrirSolicitud(solicitudId: number): void {
    this.accion.set({ tipo: 'SOLICITUD', solicitudId });
  }

  abrirInvitacion(solicitudId: number): void {
    this.accion.set({ tipo: 'INVITACION', solicitudId });
  }

  cerrar(): void {
    this.accion.set(null);
  }
}
