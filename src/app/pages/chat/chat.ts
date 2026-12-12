import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  expand,
  finalize,
  forkJoin,
  last,
  of,
  skip,
  switchMap,
  takeUntil,
} from 'rxjs';

import type {
  ConversacionDetalleChat,
  ConversacionResumenChat,
  EstadoEntregaChat,
  MensajeChat,
  RolEnConversacion,
} from '../../models/chat';
import type { PaginaDTO } from '../../models/paginacion';
import { authService } from '../../services/auth-service';
import { chatNoLeidosService } from '../../services/chat-no-leidos-service';
import { chatService } from '../../services/chat-service';
import { chatWidgetService } from '../../services/chat-widget-service';
import {
  fusionarMensajes,
  chatRealtimeService,
} from '../../services/chat-realtime-service';
import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { DsPaginationComponent } from '../../shared/ui/misc/misc.component';

const LIMITE_MENSAJE = 2000;
const DISTANCIA_AL_FINAL = 48;

const ETIQUETAS_ESTADO: Readonly<Record<EstadoEntregaChat, string>> = {
  ENVIADO: 'Enviado',
  ENTREGADO: 'Entregado',
  LEIDO: 'Leído',
};

/** Vista de conversaciones: listado, hilo y envío en tiempo real. */
@Component({
  selector: 'app-chat',
  imports: [DatePipe, DsButtonComponent, DsPaginationComponent],
  templateUrl: './chat.html',
  styleUrl: './chat.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * Chat: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class Chat implements OnDestroy {
  private readonly chatApi = inject(chatService);
  private readonly auth = inject(authService);
  private readonly widget = inject(chatWidgetService);
  private readonly realtime = inject(chatRealtimeService);
  private readonly noLeidos = inject(chatNoLeidosService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly hilo = viewChild<ElementRef<HTMLElement>>('hilo');
  private readonly tituloConversaciones = viewChild<ElementRef<HTMLElement>>('tituloConversaciones');
  private readonly historialMensajes = viewChild<ElementRef<HTMLElement>>('historialMensajes');
  private readonly botonesConversacion =
    viewChildren<ElementRef<HTMLButtonElement>>('botonConversacion');
  private readonly cambioHilo = new Subject<void>();
  private readonly focoPendiente = signal<'hilo' | number | null>(null);
  private seguirMensajesRecientes = true;

  protected readonly limiteMensaje = LIMITE_MENSAJE;
  private readonly paginaLista = signal<PaginaDTO<ConversacionResumenChat> | null>(null);
  protected readonly conversaciones = computed(() => this.paginaLista()?.content ?? []);
  protected readonly totalConversaciones = computed(() => this.paginaLista()?.totalElements ?? null);
  protected readonly totalPaginas = computed(() => Math.max(1, this.paginaLista()?.totalPages ?? 0));
  protected readonly paginaSolicitada = signal(1);
  protected readonly cargandoLista = signal(false);
  protected readonly errorLista = signal<string | null>(null);
  protected readonly errorApertura = signal<string | null>(null);

  protected readonly seleccionada = signal<ConversacionResumenChat | null>(null);
  protected readonly detalle = signal<ConversacionDetalleChat | null>(null);
  protected readonly detalleCargando = signal(false);
  protected readonly errorDetalle = signal<string | null>(null);
  protected readonly errorHistorial = signal<string | null>(null);
  protected readonly mensajes = signal<MensajeChat[]>([]);
  protected readonly conectado = this.realtime.conectado;

  protected readonly texto = signal('');
  protected readonly intentado = signal(false);
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  private readonly pendiente = signal<{ contenido: string; total: number } | null>(null);

  protected readonly errorValidacion = computed(() => {
    if (!this.intentado()) return null;
    const contenido = this.texto().trim();
    if (!contenido) return 'Escribí un mensaje antes de enviarlo.';
    if (contenido.length > LIMITE_MENSAJE) {
      return `El mensaje no puede superar los ${LIMITE_MENSAJE} caracteres.`;
    }
    return null;
  });

  protected readonly puedeEnviar = computed(
    () => this.conectado() && !this.enviando() && !this.detalleCargando() && !this.errorHistorial(),
  );

  private readonly idPropio = computed(() => this.auth.perfil()?.id ?? null);
  protected readonly fotoSucursalPredeterminada = 'abeja-icono.svg';
  private readonly fotoSucursalFallida = signal<string | null>(null);
  private readonly fotosFallidasLista = signal<ReadonlySet<string>>(new Set());
  protected readonly fotoSucursal = computed(() => {
    const foto = this.detalle()?.sucursalFotoPerfil?.trim();
    return foto && foto !== this.fotoSucursalFallida() ? foto : null;
  });

  protected nombreEnHilo(rol: RolEnConversacion, nombreAlternativo?: string | null): string {
    const participante = this.detalle()?.participantes.find((persona) => persona.rol === rol);
    if (!participante) return nombreAlternativo ?? '—';
    return this.nombreDeParticipante(
      participante.usuarioId, `${participante.nombre} ${participante.apellido}`.trim(),
    );
  }

  protected onFotoSucursalError(foto: string | null): void {
    this.fotoSucursalFallida.set(foto);
  }

  constructor() {
    // El foco se aplica después del render: el panel/lista cambia de `display` en ese ciclo.
    afterRenderEffect(() => {
      const destino = this.focoPendiente();
      if (destino === null) return;
      this.focoPendiente.set(null);

      if (destino === 'hilo') {
        this.hilo()?.nativeElement.focus();
        return;
      }

      const indice = this.conversaciones().findIndex((item) => item.id === destino);
      const destinoFoco = this.botonesConversacion()[indice] ?? this.tituloConversaciones();
      destinoFoco?.nativeElement.focus();
    });

    afterRenderEffect({
      earlyRead: () => {
        this.mensajes();
        const historial = this.historialMensajes()?.nativeElement;
        if (!historial || !this.seguirMensajesRecientes) return null;
        return { historial, final: historial.scrollHeight };
      },
      write: (posicion) => {
        const destino = posicion();
        if (destino) destino.historial.scrollTop = destino.final;
      },
    });

    toObservable(this.realtime.mensajes)
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((entrantes) => this.incorporarMensajes(entrantes));

    toObservable(this.realtime.conectado)
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((conectado) => {
        if (!conectado && this.pendiente()) {
          this.pendiente.set(null);
          this.enviando.set(false);
          this.errorEnvio.set('Se perdió la conexión. Volvé a enviar el mensaje.');
        }
      });

    const aperturaPedida = computed(() =>
      this.cargandoLista() || this.detalleCargando() ? null : this.widget.conversacionId(),
    );
    toObservable(aperturaPedida)
      .pipe(
        switchMap((id) => {
          if (id === null) return EMPTY;
          this.errorApertura.set(null);
          const visible = this.conversaciones().find((conversacion) => conversacion.id === id);
          return visible ? of(visible) : this.chatApi.obtenerResumen(id).pipe(
            catchError((error: unknown) => {
              if (this.widget.conversacionId() === id) {
                this.widget.consumirConversacion();
                this.errorApertura.set(this.mensajeError(error, 'No pudimos abrir esta conversación.'));
              }
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((conversacion) => {
        if (this.widget.conversacionId() === conversacion.id) {
          this.widget.consumirConversacion();
          this.abrirConversacion(conversacion);
        }
      });
  }

  ngOnInit(): void {
    this.cargarConversaciones();
  }

  ngOnDestroy(): void {
    this.realtime.desconectar();
  }

  cargarConversaciones(pagina = this.paginaSolicitada()): void {
    if (this.cargandoLista()) return;
    this.paginaSolicitada.set(pagina);
    this.cargandoLista.set(true);
    this.errorLista.set(null);

    this.chatApi
      .listar(pagina - 1)
      .pipe(
        // Una conversación puede caducar entre páginas. Vuelve a la última existente.
        expand((respuesta) => {
          const ultimaPagina = Math.max(0, respuesta.totalPages - 1);
          return respuesta.number > ultimaPagina ? this.chatApi.listar(ultimaPagina) : EMPTY;
        }),
        last(),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cargandoLista.set(false)),
      )
      .subscribe({
        next: (respuesta) => {
          this.paginaLista.set(respuesta);
          this.paginaSolicitada.set(respuesta.number + 1);
        },
        error: (error: unknown) =>
          this.errorLista.set(
            this.mensajeError(error, 'No pudimos cargar tus conversaciones.'),
          ),
      });
  }

  abrirConversacion(conversacion: ConversacionResumenChat): void {
    if (this.detalleCargando() || this.seleccionada()?.id === conversacion.id) return;
    this.widget.consumirConversacion();
    this.errorApertura.set(null);

    this.cambioHilo.next();
    this.pendiente.set(null);
    this.enviando.set(false);
    this.errorEnvio.set(null);
    this.realtime.desconectar();

    this.seguirMensajesRecientes = true;
    this.mensajes.set([]);
    this.detalle.set(null);
    this.fotoSucursalFallida.set(null);
    this.seleccionada.set(conversacion);
    this.texto.set('');
    this.intentado.set(false);

    this.cargarHilo(conversacion);
    this.focoPendiente.set('hilo');
  }

  /** Carga detalle e historial juntos para que un reintento no deje errores huérfanos. */
  private cargarHilo(conversacion: ConversacionResumenChat): void {
    this.detalleCargando.set(true);
    this.errorDetalle.set(null);
    this.errorHistorial.set(null);

    forkJoin({
      detalle: this.chatApi
        .obtener(conversacion.id)
        .pipe(catchError((error: unknown) => of({ error }))),
      historial: this.chatApi
        .listarMensajes(conversacion.id)
        .pipe(catchError((error: unknown) => of({ error }))),
    })
      .pipe(takeUntil(this.cambioHilo), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ detalle, historial }) => {
        this.detalleCargando.set(false);

        if ('error' in detalle) {
          this.errorDetalle.set(
            this.mensajeError(detalle.error, 'No pudimos cargar el detalle de la conversación.'),
          );
        } else {
          this.detalle.set(detalle);
        }

        if ('error' in historial) {
          this.errorHistorial.set(
            this.mensajeError(historial.error, 'No pudimos cargar el historial de mensajes.'),
          );
          return;
        }

        this.mensajes.set(historial);
        const desdeId = historial.at(-1)?.id ?? 0;
        this.realtime.conectar(conversacion.id, desdeId);
        this.marcarLeido(conversacion);
      });
  }

  reintentarConversacion(): void {
    const conversacion = this.seleccionada();
    if (!conversacion || this.detalleCargando()) return;
    this.cargarHilo(conversacion);
  }

  protected actualizarPosicionHistorial(historial: HTMLElement): void {
    const distancia = historial.scrollHeight - historial.clientHeight - historial.scrollTop;
    this.seguirMensajesRecientes = distancia <= DISTANCIA_AL_FINAL;
  }

  cerrarConversacion(): void {
    const id = this.seleccionada()?.id;

    this.cambioHilo.next();
    this.pendiente.set(null);
    this.enviando.set(false);
    this.realtime.desconectar();
    this.mensajes.set([]);
    this.detalle.set(null);
    this.seleccionada.set(null);
    this.errorEnvio.set(null);

    if (id !== undefined) this.focoPendiente.set(id);
  }

  protected alPulsarTecla(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (event.repeat || this.detalleCargando() || this.errorHistorial()) return;
    this.enviarMensaje();
  }

  enviarMensaje(event?: Event): void {
    event?.preventDefault();
    this.intentado.set(true);

    const contenido = this.texto().trim();
    if (this.errorValidacion()) {
      this.enfocarTexto();
      return;
    }

    // Un segundo envío antes del eco del primero se descarta: evita duplicados.
    if (this.enviando()) return;

    if (!navigator.onLine) {
      this.errorEnvio.set('Sin conexión. Revisá tu red y volvé a intentar.');
      return;
    }
    if (!this.conectado()) {
      this.errorEnvio.set('Todavía no estamos conectados. Esperá un momento e intentá de nuevo.');
      return;
    }

    const total = this.mensajes().length;
    if (!this.realtime.enviar(contenido)) {
      this.errorEnvio.set('No se pudo enviar el mensaje. Intentá de nuevo.');
      return;
    }

    this.errorEnvio.set(null);
    this.texto.set('');
    this.intentado.set(false);
    this.pendiente.set({ contenido, total });
    this.enviando.set(true);
  }

  esPropio(mensaje: MensajeChat): boolean {
    const id = this.idPropio();
    return id !== null && mensaje.autorId === id;
  }

  etiquetaEstado(estado: EstadoEntregaChat): string {
    return ETIQUETAS_ESTADO[estado];
  }

  protected fotoEnLista(conversacion: ConversacionResumenChat): string | null {
    const foto = conversacion.sucursalFotoPerfil?.trim();
    return foto && !this.fotosFallidasLista().has(foto) ? foto : null;
  }

  protected servicioEnLista(conversacion: ConversacionResumenChat): string {
    return conversacion.servicioNombre ||
      (conversacion.turnoId !== null ? `Reserva #${conversacion.turnoId}` : 'Consulta general');
  }

  protected onFotoListaError(foto: string | null): void {
    if (foto) this.fotosFallidasLista.update((fallidas) => new Set([...fallidas, foto]));
  }

  private nombreDeParticipante(id: number | null | undefined, nombre: string | null | undefined): string {
    return id != null && id === this.idPropio() ? 'Tú' : (nombre ?? '—');
  }

  /** Cliente y profesional que intervienen en el turno (no el interlocutor del chat). */
  participantesConversacion(conversacion: ConversacionResumenChat): string | null {
    if (!conversacion.clienteNombre && !conversacion.profesionalNombre) return null;
    const cliente = this.nombreDeParticipante(conversacion.clienteId, conversacion.clienteNombre);
    const profesional = this.nombreDeParticipante(conversacion.profesionalId, conversacion.profesionalNombre);
    return `Cliente: ${cliente} · Profesional: ${profesional}`;
  }

  ariaLabelConversacion(conversacion: ConversacionResumenChat): string {
    const noLeidos =
      conversacion.noLeidos > 0
        ? `${conversacion.noLeidos} mensajes no leídos`
        : 'Sin mensajes no leídos';
    const participantes = this.participantesConversacion(conversacion);
    return [
      `${conversacion.sucursalNombre} · ${this.servicioEnLista(conversacion)}`,
      ...(participantes ? [participantes] : []),
      noLeidos,
      conversacion.ultimoMensaje ?? 'Sin mensajes',
    ]
      .join('. ')
      .concat('.');
  }

  private marcarLeido(conversacion: ConversacionResumenChat): void {
    this.chatApi
      .marcarLeido(conversacion.id)
      .pipe(takeUntil(this.cambioHilo), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.paginaLista.update((pagina) => pagina && ({
            ...pagina,
            content: pagina.content.map((item) =>
              item.id === conversacion.id ? { ...item, noLeidos: 0 } : item),
          }));
          this.noLeidos.marcarLeido();
        },
        // Marcar como leído es secundario: no debe romper la vista del hilo.
        error: () => undefined,
      });
  }

  private incorporarMensajes(entrantes: MensajeChat[]): void {
    const id = this.seleccionada()?.id;
    if (id === undefined) return;

    const deEstaConversacion = entrantes.filter((mensaje) => mensaje.conversacionId === id);
    if (!deEstaConversacion.length) return;

    const totalAnterior = this.mensajes().length;
    this.mensajes.set(fusionarMensajes(this.mensajes(), deEstaConversacion));

    const pendiente = this.pendiente();
    if (
      pendiente &&
      this.mensajes().length > pendiente.total &&
      this.mensajes().some((mensaje) => mensaje.contenido === pendiente.contenido)
    ) {
      this.pendiente.set(null);
      this.enviando.set(false);
    }
  }

  private enfocarTexto(): void {
    this.host.nativeElement.querySelector('textarea')?.focus();
  }

  private mensajeError(error: unknown, fallback: string): string {
    if (!navigator.onLine) return 'Sin conexión. Revisá tu red e intentá de nuevo.';
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'Esta conversación ya no está disponible.';
    }
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return 'No tenés permisos para ver estas conversaciones.';
    }
    return fallback;
  }
}
