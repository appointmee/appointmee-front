import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { apiErrorInterceptor } from './http/api-errors-service';
import { authInterceptor } from './interceptors/auth-interceptor';
import { authService } from './services/auth-service';

/** 
 * Configuraci?n global de la aplicaci?n Angular.
 *
 * Registra listeners globales de errores, el cliente HTTP con interceptores,
 * el router con opciones de scroll y la inicializaci?n de sesi?n al arranque.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
    ),
    provideAppInitializer(() => inject(authService).inicializar()),
  ],
};
