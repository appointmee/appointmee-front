import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import { backendService } from './backend-service';

interface PushPublicKey {
  publicKey: string;
}

interface PushSubscriptionResponse {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Registro explícito y reversible de Web Push para el usuario autenticado. */
@Injectable({ providedIn: 'root' })
export class pushNotificacionService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(backendService);

  async activar(): Promise<boolean> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)
      || !('Notification' in window)) return false;

    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') return false;

    const { publicKey } = await firstValueFrom(this.http.get<PushPublicKey>(
      `${this.api.baseUrl}/notificaciones/push/public-key`,
      { context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true) },
    ));
    if (!publicKey) return false;

    const registration = await navigator.serviceWorker.register('/push-service-worker.js');
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: this.decodificarBase64Url(publicKey),
    });
    const json = subscription.toJSON() as unknown as PushSubscriptionResponse;
    await firstValueFrom(this.http.post(
      `${this.api.baseUrl}/notificaciones/push/subscription`,
      json,
      { context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true) },
    ));
    return true;
  }

  async desactivar(): Promise<void> {
    const registration = await navigator.serviceWorker.getRegistration('/push-service-worker.js');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await firstValueFrom(this.http.delete(
      `${this.api.baseUrl}/notificaciones/push/subscription`,
      { params: { endpoint: subscription.endpoint },
        context: new HttpContext().set(SIN_MANEJO_GLOBAL_DE_ERRORES, true) },
    ));
    await subscription.unsubscribe();
  }

  private decodificarBase64Url(value: string): ArrayBuffer {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/')
      + '='.repeat((4 - value.length % 4) % 4);
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
}
