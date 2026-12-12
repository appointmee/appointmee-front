import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SIN_MANEJO_GLOBAL_DE_ERRORES } from '../http/error-handling-context';
import { chatService } from './chat-service';

describe('chatService', () => {
  let api: chatService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(chatService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lista las conversaciones con manejo inline de errores', () => {
    api.listar().subscribe();

    const request = backend.expectOne('http://localhost:8080/conversaciones?pagina=0');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 5 });
  });

  it('pide los últimos mensajes sin afterId y solo lo nuevo cuando se reconecta', () => {
    api.listarMensajes(50).subscribe();
    backend
      .expectOne(
        (request) =>
          request.url === 'http://localhost:8080/conversaciones/50/mensajes' &&
          !request.params.has('afterId'),
      )
      .flush([]);

    api.listarMensajes(50, 12).subscribe();
    const reconexion = backend.expectOne(
      (request) => request.url === 'http://localhost:8080/conversaciones/50/mensajes',
    );
    expect(reconexion.request.params.get('afterId')).toBe('12');
    expect(reconexion.request.params.get('size')).toBe('100');
    reconexion.flush([]);
  });

  it('crea o reutiliza la conversación del turno con POST', () => {
    api.crear(12).subscribe();

    const request = backend.expectOne('http://localhost:8080/conversaciones');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ turnoId: 12 });
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush({ id: 50, turnoId: 12, participantes: [] });
  });

  it('consulta el acceso al chat desde el detalle de un turno', () => {
    api.accesoDesdeTurno(12).subscribe();

    const request = backend.expectOne(
      'http://localhost:8080/conversaciones/turno/12/acceso',
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush({
      conversacionId: 50,
      puedeAcceder: true,
      tieneConversacion: true,
      mensajesNoLeidos: 2,
      interlocutor: 'Ana Pérez',
      rol: 'CLIENTE',
    });
  });

  it('marca la conversación como leída con PATCH', () => {
    api.marcarLeido(50).subscribe();

    const request = backend.expectOne('http://localhost:8080/conversaciones/50/leido');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.context.get(SIN_MANEJO_GLOBAL_DE_ERRORES)).toBe(true);
    request.flush({});
  });
});
