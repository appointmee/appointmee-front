import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, finalize, firstValueFrom, map, tap, throwError } from 'rxjs';

import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { DsCheckboxComponent, DsModalComponent } from '../../shared/ui/misc/misc.component';
import { humanizarCategoria } from '../../models/solicitud-empleado';
import { fotoPerfilDe } from '../../shared/foto-perfil';
import { formatearDireccionResumida } from '../../shared/direccion';
import type { AccesoChatTurno } from '../../models/chat';
import { SucursalDetalleDTO } from '../../models/sucursal';
import type { UsuarioResponseDTO } from '../../models/usuario';
import {
  MENSAJE_EMPLEADO_DESVINCULADO,
  MENSAJE_SUCURSAL_DE_BAJA,
  EstadoTurno,
  TurnoClienteDetalleDTO,
  TurnoEmpleadorDetalleDTO,
  TurnoMiniDTO,
} from '../../models/turno';
import { chatService } from '../../services/chat-service';
import { chatWidgetService } from '../../services/chat-widget-service';
import { pagoService } from '../../services/pago-service';
import { reseniaService } from '../../services/resenia-service';
import { turnoService } from '../../services/turno-service';

const LIMITE_RESENIA = 220;
const HORAS_MINIMAS_CANCELACION_CLIENTE = 6;
const MS_POR_HORA = 60 * 60 * 1000;
const ESTADOS_CANCELABLES_CLIENTE: readonly EstadoTurno[] = ['PENDIENTE', 'CONFIRMADO'];

const ETIQUETAS_ESTADO: Readonly<Record<EstadoTurno, string>> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADO: 'Confirmado',
  REALIZADO: 'Realizado',
  CANCELADO: 'Cancelado',
  PAGO_RECHAZADO: 'Pago rechazado',
};

/**
 * Contrato de datos `PartesFecha` utilizado por el frontend.
 */
interface PartesFecha {
  readonly anio: number;
  readonly mes: number;
  readonly dia: number;
  readonly hora: number;
  readonly minuto: number;
  readonly segundo: number;
}

/**
 * Modal de detalle de un turno de sucursal.
 *
 * Reutiliza la estructura, estilos y lógica del detalle de US-TUR-03 para que
 * tanto el panel del empleador como la agenda del empleado muestren exactamente
 * la misma información. El componente padre solo aporta el turno seleccionado y
 * los datos de la sucursal; este componente resuelve el detalle, el reintento y
 * la expansión de la reseña.
 */
@Component({
  selector: 'app-turno-detalle-modal',
  imports: [DsButtonComponent, DsCheckboxComponent, DsModalComponent, RouterLink],
  templateUrl: './turno-detalle-modal.html',
  styleUrl: './turno-detalle-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * TurnoDetalleModal: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class TurnoDetalleModal {
  private readonly turnosApi = inject(turnoService);
  private readonly chatApi = inject(chatService);
  private readonly pagosApi = inject(pagoService);
  private readonly reseniasApi = inject(reseniaService);
  private readonly widget = inject(chatWidgetService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formatoMoneda = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  });

  private readonly turnoActual = signal<TurnoMiniDTO | null>(null);
  private detalleSub?: Subscription;
  private revision = 0;

  @Input()
  set turno(value: TurnoMiniDTO | null) {
    const anterior = this.turnoActual();
    this.turnoActual.set(value);

    if (!value) {
      this.limpiar();
      return;
    }

    if (value.id !== anterior?.id) {
      this.abrir(value);
    }
  }
  get turno(): TurnoMiniDTO | null {
    return this.turnoActual();
  }

  readonly sucursal = input<SucursalDetalleDTO | null>(null);
  readonly sucursalCargando = input(false);
  readonly sucursalError = input<string | null>(null);
  readonly scrollAResenia = input(false);
  readonly permitirDetallePropio = input(false);

  /** Rol del usuario que visualiza el detalle. Determina las acciones disponibles. */
  @Input() rol: 'CLIENTE' | 'EMPLEADO' | 'EMPLEADOR' = 'EMPLEADOR';

  @Output() readonly close = new EventEmitter<void>();
  @Output() readonly reintentarSucursal = new EventEmitter<void>();
  @Output() readonly turnoActualizado = new EventEmitter<{
    id: number;
    estadoTurno: EstadoTurno;
  }>();

  protected readonly detalle = signal<TurnoEmpleadorDetalleDTO | null>(null);
  /** Detalle original del cliente: conserva el plazo de pago que calcula el backend. */
  private readonly detalleCliente = signal<TurnoClienteDetalleDTO | null>(null);
  protected readonly rolDetalle = computed(() => this.detalleCliente() ? 'CLIENTE' : this.rol);
  protected readonly detalleCargando = signal(false);
  protected readonly detalleError = signal<string | null>(null);
  protected readonly detalleReintentando = signal(false);
  /** El backend decide si la conversación existe y si el usuario es parte del turno. */
  private readonly accesoChat = signal<AccesoChatTurno | null>(null);
  private readonly fotoSucursalFallida = signal<string | null>(null);

  /** Demo 4: solo se ofrece el chat a las dos partes del turno con conversación. */
  protected readonly puedeIrAlChat = computed(() => this.accesoChat()?.puedeAcceder === true);
  protected readonly abriendoChat = signal(false);
  protected readonly etiquetaIrAlChat = computed(() => {
    const acceso = this.accesoChat();
    if (!acceso?.puedeAcceder) return 'Ir al chat';
    return acceso.mensajesNoLeidos > 0
      ? `Ir al chat (${acceso.mensajesNoLeidos} sin leer)`
      : `Ir al chat con ${acceso.interlocutor ?? 'la otra parte'}`;
  });

  protected readonly mensajeEmpleadoDesvinculado = MENSAJE_EMPLEADO_DESVINCULADO;
  protected readonly mensajeSucursalDeBaja = MENSAJE_SUCURSAL_DE_BAJA;

  /** Datos históricos del backend, disponibles aunque la sucursal esté de baja. */
  protected readonly sucursalVisible = computed(() => {
    const historica = this.detalle()?.sucursal ?? null;
    const actual = this.sucursal();
    if (!historica && !actual) return null;

    const direccion = historica?.direccion ?? actual?.direccion ?? null;
    return {
      id: historica?.id ?? actual?.id ?? null,
      nombre: historica?.nombre ?? actual?.nombre ?? '',
      direccion: formatearDireccionResumida(direccion),
      telefono: historica?.telefono ?? actual?.telefono ?? null,
      categoria: historica?.categoria ?? actual?.categoria ?? null,
      fotoPerfil: historica?.fotoPerfil ?? actual?.fotoPerfil ?? null,
      tieneDatosActuales: actual !== null,
    };
  });

  protected readonly sucursalActiva = computed(
    () => this.detalle()?.sucursalActiva ?? true,
  );

  /** Una baja global y una desvinculación comparten el mismo aviso al cliente. */
  protected readonly mostrarAvisoEmpleado = computed(() => {
    const detalle = this.detalle();
    if (!detalle) return false;
    return (
      (detalle.empleadoActivo ?? true) === false ||
      (detalle.empleadoPerteneceASucursal ?? true) === false
    );
  });

  protected readonly procesandoAccion = signal(false);
  protected readonly accionEnCurso = signal<'finalizar' | 'cancelar' | null>(null);
  protected readonly confirmacion = signal<'finalizar' | 'cancelar' | null>(null);
  protected readonly errorAccion = signal<string | null>(null);
  protected readonly exitoAccion = signal<string | null>(null);
  private readonly fotoEmpleadoFallida = signal<string | null>(null);

  /** Pago con Mercado Pago: sólo aplica al cliente y a turnos PENDIENTE. */
  protected readonly pagando = signal(false);
  protected readonly pagoError = signal<string | null>(null);

  /** Confirmación presencial en sucursal (sin Mercado Pago). */
  protected readonly confirmandoPagoLocal = signal(false);
  protected readonly pagoLocalError = signal<string | null>(null);
  private pagoSub?: Subscription;
  private pagoTimer?: ReturnType<typeof setTimeout>;
  private pagoRevision = 0;

  protected readonly reseniaExpandida = signal(false);
  protected readonly puntuaciones = [1, 2, 3, 4, 5];
  protected readonly comentarioMinimo = 8;
  protected readonly comentarioMaximo = 400;
  protected readonly pasoResenia = signal<'formulario' | 'confirmacion' | null>(null);
  protected readonly puntuacionNueva = signal<number | null>(null);
  protected readonly comentarioNuevo = signal('');
  protected readonly incluirEmpleado = signal(false);
  protected readonly reseniaIntentada = signal(false);
  protected readonly reseniaEnviando = signal(false);
  protected readonly reseniaPublicada = signal(false);
  protected readonly errorResenia = signal<string | null>(null);
  protected readonly comentarioReseniaNuevo = computed(() => this.comentarioNuevo().trim());
  protected readonly errorPuntuacion = computed(() =>
    this.reseniaIntentada() && this.puntuacionNueva() === null ? 'Elegí una puntuación.' : null,
  );
  protected readonly errorComentario = computed(() => {
    const longitud = this.comentarioReseniaNuevo().length;
    return this.reseniaIntentada() && longitud > 0 && longitud < this.comentarioMinimo
      ? `El comentario debe tener al menos ${this.comentarioMinimo} caracteres.`
      : null;
  });
  protected readonly puedeReseniar = computed(() => {
    const propio = this.detalleCliente();
    return propio?.estadoTurno === 'REALIZADO' && !propio.resenia &&
      !this.reseniaPublicada() && !this.detalleCargando() && !this.detalleError();
  });
  private readonly tituloPasoResenia = viewChild<ElementRef<HTMLElement>>('tituloPasoResenia');
  private readonly focoPasoResenia = afterRenderEffect(() => this.tituloPasoResenia()?.nativeElement.focus());
  private readonly reseniaSection = viewChild<ElementRef<HTMLElement>>('reseniaSection');
  private readonly scrollResenia = afterRenderEffect({
    write: () => {
      if (!this.scrollAResenia()) return;
      const modal = this.reseniaSection()?.nativeElement.closest<HTMLElement>('.ds-modal');
      if (modal) modal.scrollTop = modal.scrollHeight;
    },
  });

  protected readonly detalleTitulo = computed(
    () =>
      this.detalle()?.servicio.nombre ??
      this.turnoActual()?.nombreServicio ??
      'Detalle del turno',
  );

  protected readonly detalleEstado = computed<EstadoTurno | null>(
    () =>
      this.detalle()?.estadoTurno ??
      this.turnoActual()?.estadoTurno ??
      null,
  );

  protected readonly finDetalle = computed(() => {
    const detalle = this.detalle();
    return detalle
      ? this.sumarMinutos(detalle.fechaTurno, detalle.servicio.duracion)
      : '—';
  });

  protected readonly puedeFinalizar = computed(() => {
    const detalle = this.detalle();
    if (!detalle || this.detalleEstado() !== 'CONFIRMADO') return false;
    const finEstimado =
      this.timestamp(detalle.fechaTurno) + detalle.servicio.duracion * 60_000;
    return finEstimado <= Date.now();
  });

  protected readonly motivoFinalizar = computed(() => {
    if (this.detalleEstado() !== 'CONFIRMADO') return 'El turno no está confirmado';
    const detalle = this.detalle();
    if (!detalle) return 'El turno aún no terminó';
    const finEstimado =
      this.timestamp(detalle.fechaTurno) + detalle.servicio.duracion * 60_000;
    if (finEstimado > Date.now()) return 'El turno aún no terminó';
    return null;
  });

  /**
   * El empleador conserva la regla existente (sólo CONFIRMADO). El cliente puede
   * cancelar sus turnos PENDIENTE sin restricción temporal y sus turnos
   * CONFIRMADO cuando faltan al menos 6 horas para el inicio. El backend valida
   * las mismas reglas con su propio reloj.
   */
  protected readonly puedeCancelar = computed(() => {
    if (this.rolDetalle() !== 'CLIENTE') return this.detalleEstado() === 'CONFIRMADO';

    const estado = this.detalleEstado();
    const detalle = this.detalle();
    if (!detalle || estado === null) return false;
    if (!ESTADOS_CANCELABLES_CLIENTE.includes(estado)) return false;
    if (estado === 'PENDIENTE') return true;
    return this.horasHastaInicio(detalle.fechaTurno) >= HORAS_MINIMAS_CANCELACION_CLIENTE;
  });

  protected readonly motivoCancelar = computed(() => {
    if (this.rolDetalle() !== 'CLIENTE') {
      return this.detalleEstado() !== 'CONFIRMADO' ? 'El turno no está confirmado' : null;
    }

    const estado = this.detalleEstado();
    if (estado === null) return 'El turno no se puede cancelar';
    if (!ESTADOS_CANCELABLES_CLIENTE.includes(estado)) {
      return 'El turno no se puede cancelar en su estado actual';
    }
    // Los turnos PENDIENTE se pueden cancelar en cualquier momento.
    if (estado === 'PENDIENTE') return null;

    const detalle = this.detalle();
    if (!detalle) return 'El turno no se puede cancelar';

    const horas = this.horasHastaInicio(detalle.fechaTurno);
    if (horas < 0) return 'El turno ya comenzó y no se puede cancelar';
    if (horas < HORAS_MINIMAS_CANCELACION_CLIENTE) {
      return 'No podés cancelar este turno porque faltan menos de 6 horas para su inicio';
    }
    return null;
  });

  /**
   * El backend rechaza los turnos PENDIENTE al vencer el plazo (10 o 20 minutos).
   * El frontend replica ese límite para no ofrecer el pago cuando ya venció y sólo
   * lo muestra mientras el turno siga PENDIENTE.
   */
  protected readonly pagoVencido = computed(() => {
    if (this.rolDetalle() !== 'CLIENTE' || this.detalleEstado() !== 'PENDIENTE') return false;
    const detalle = this.detalleCliente();
    const minutos = detalle?.minutosVencimientoPago;
    if (!detalle || typeof minutos !== 'number' || minutos <= 0) return false;
    const inicio = this.timestamp(detalle.fechaReserva);
    return inicio > 0 && Date.now() >= inicio + minutos * 60_000;
  });

  protected readonly permitePagoLocalSucursal = computed(() =>
    this.rolDetalle() === 'CLIENTE'
    && this.detalleEstado() === 'PENDIENTE'
    && this.detalle()?.sucursal?.permitePagoEnLocal === true,
  );

  protected readonly fotoSucursal = computed(() => {
    const foto = this.sucursalVisible()?.fotoPerfil?.trim();
    return foto && foto !== this.fotoSucursalFallida() ? foto : null;
  });

  protected readonly categoriaSucursal = computed(() =>
    humanizarCategoria(this.sucursalVisible()?.categoria),
  );

  protected readonly puntuacionSucursal = computed(
    () => this.sucursal()?.puntuacion ?? 0,
  );

  protected readonly cantidadReseniasSucursal = computed(
    () => this.sucursal()?.cantidadPuntuaciones ?? 0,
  );

  protected readonly textoReseniasSucursal = computed(() =>
    this.cantidadReseniasSucursal() === 1
      ? '1 reseña'
      : `${this.cantidadReseniasSucursal()} reseñas`,
  );

  protected readonly abejasSucursal = computed(() => {
    const puntuacion = Math.round(this.puntuacionSucursal());
    return [1, 2, 3, 4, 5].map((posicion) => posicion <= puntuacion);
  });

  protected readonly fotoEmpleado = computed(() => {
    const foto = fotoPerfilDe(this.detalle()?.empleado);
    return foto && foto !== this.fotoEmpleadoFallida() ? foto : null;
  });

  protected readonly inicialesEmpleado = computed(() => {
    const empleado = this.detalle()?.empleado;
    const iniciales = [empleado?.nombre, empleado?.apellido]
      .map((parte) => parte?.trim().charAt(0) ?? '')
      .join('')
      .toUpperCase();
    return iniciales || '👤';
  });

  protected readonly resenia = computed(() => this.detalle()?.resenia ?? null);
  protected readonly comentarioResenia = computed(
    () => this.resenia()?.comentario?.trim() ?? '',
  );
  protected readonly reseniaLarga = computed(
    () => this.comentarioResenia().length > LIMITE_RESENIA,
  );
  protected readonly comentarioVisible = computed(() => {
    const comentario = this.comentarioResenia();
    if (!comentario) return '';
    if (!this.reseniaLarga() || this.reseniaExpandida()) return comentario;
    return `${comentario.slice(0, LIMITE_RESENIA).trimEnd()}…`;
  });
  protected readonly puntuacionResenia = computed(
    () => this.resenia()?.puntuacion ?? null,
  );
  protected readonly abejasResenia = computed(() => {
    const puntuacion = this.resenia()?.puntuacion ?? 0;
    return [1, 2, 3, 4, 5].map((posicion) => posicion <= puntuacion);
  });

  protected cerrar(): void {
    this.limpiar();
    this.close.emit();
  }

  protected reintentarDetalle(): void {
    const turno = this.turnoActual();
    if (!turno || this.detalleCargando() || this.detalleReintentando()) return;
    this.detalleReintentando.set(true);
    this.cargarDetalle(turno.id, this.revision);
  }

  protected reintentarSucursalActual(): void {
    if (this.sucursalCargando()) return;
    this.reintentarSucursal.emit();
  }

  /**
   * Crea la preferencia de Mercado Pago para el turno PENDIENTE y abre el link
   * que devuelve el backend. El plazo se valida antes de llamar para respetar la
   * regla de vencimiento del backend.
   */
  protected async confirmarPagoEnLocal(): Promise<void> {
    const turno = this.turnoActual();
    if (!turno || !this.permitePagoLocalSucursal() || this.confirmandoPagoLocal() || this.pagando()) return;
    if (this.plazoPagoVencidoAhora()) {
      this.pagoLocalError.set('El plazo para pagar este turno venció.');
      return;
    }
    this.confirmandoPagoLocal.set(true);
    this.pagoLocalError.set(null);
    try {
      await firstValueFrom(this.turnosApi.confirmarPagoEnLocal(turno.id));
      // Reusar pantalla de resultado existente.
      this.guardarContextoPago(turno.id);
      window.location.assign(`/pago/resultado?turnoId=${turno.id}&status=approved&modo=local`);
    } catch (error) {
      this.pagoLocalError.set(this.mensajeErrorPago(error));
    } finally {
      this.confirmandoPagoLocal.set(false);
    }
  }

  protected async pagarTurnoPendiente(): Promise<void> {
    const turno = this.turnoActual();
    if (!turno || this.rolDetalle() !== 'CLIENTE' || this.detalleEstado() !== 'PENDIENTE') return;
    if (this.pagando() || this.confirmandoPagoLocal()) return;

    if (this.plazoPagoVencidoAhora()) {
      this.pagoError.set('El plazo para pagar este turno venció.');
      return;
    }

    this.pagando.set(true);
    this.pagoError.set(null);

    try {
      const url = await firstValueFrom(this.pagosApi.crearPreferencia(turno.id));
      if (!url?.trim()) {
        throw new Error('No pudimos obtener el enlace de pago.');
      }

      this.guardarContextoPago(turno.id);
      window.open(url, '_blank', 'noopener,noreferrer');
      // Lleva a la página de consulta de estado del pago (igual que pago en sucursal),
      // manteniendo la pestaña de Mercado Pago abierta.
      const sucursalId = this.detalle()?.sucursal?.id;
      const qs = new URLSearchParams({ turnoId: String(turno.id) });
      if (sucursalId) qs.set('sucursalId', String(sucursalId));
      window.location.assign(`/pago/resultado?${qs.toString()}`);
    } catch (error) {
      this.pagoError.set(this.mensajeErrorPago(error));
    } finally {
      this.pagando.set(false);
    }
  }

  protected alternarResenia(): void {
    this.reseniaExpandida.update((expandida) => !expandida);
  }

  protected abrirResenia(): void {
    if (!this.puedeReseniar()) return;
    this.pasoResenia.set('formulario');
  }

  protected cancelarResenia(): void {
    this.pasoResenia.set(null);
    this.puntuacionNueva.set(null);
    this.comentarioNuevo.set('');
    this.incluirEmpleado.set(false);
    this.reseniaIntentada.set(false);
    this.reseniaEnviando.set(false);
    this.errorResenia.set(null);
  }

  protected revisarResenia(formulario: HTMLFormElement): void {
    this.reseniaIntentada.set(true);
    if (this.errorPuntuacion()) {
      formulario.querySelector<HTMLInputElement>('input[name="resenia-puntuacion"]')?.focus();
    } else if (this.errorComentario()) {
      formulario.querySelector('textarea')?.focus();
    } else {
      this.pasoResenia.set('confirmacion');
    }
  }

  protected editarResenia(): void {
    this.errorResenia.set(null);
    this.pasoResenia.set('formulario');
  }

  protected publicarResenia(): void {
    const turno = this.turnoActual();
    const puntuacion = this.puntuacionNueva();
    if (!turno || !this.puedeReseniar() || this.pasoResenia() !== 'confirmacion'
      || this.reseniaEnviando() || puntuacion === null) return;

    const revision = this.revision;
    this.reseniaEnviando.set(true);
    this.errorResenia.set(null);
    this.reseniasApi.crearParaTurno(turno.id, {
      puntuacion,
      comentario: this.comentarioReseniaNuevo() || null,
      incluirEmpleado: this.incluirEmpleado(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (revision !== this.revision) return;
        this.cancelarResenia();
        this.reseniaPublicada.set(true);
        this.recargarDetalle();
      },
      error: (error: HttpErrorResponse) => {
        if (revision !== this.revision) return;
        this.reseniaEnviando.set(false);
        switch (error.status) {
          case 0:
            this.errorResenia.set('No pudimos conectarnos. Revisá tu conexión e intentá nuevamente.');
            break;
          case 400:
            this.errorResenia.set('Revisá la puntuación y el comentario ingresados.');
            break;
          case 403:
            this.errorResenia.set('No tenés permisos para publicar esta reseña.');
            break;
          case 404:
            this.errorResenia.set('No encontramos el turno para publicar la reseña.');
            break;
          case 409:
            this.errorResenia.set('El turno ya fue reseñado o todavía no está realizado.');
            this.recargarDetalle();
            break;
          default:
            this.errorResenia.set('No pudimos publicar tu reseña. Probá de nuevo.');
        }
      },
    });
  }

  protected solicitarFinalizar(): void {
    if (
      !this.puedeFinalizar() ||
      this.procesandoAccion() ||
      this.detalleCargando()
    )
      return;
    this.errorAccion.set(null);
    this.exitoAccion.set(null);
    this.confirmacion.set('finalizar');
  }

  protected solicitarCancelar(): void {
    if (
      !this.puedeCancelar() ||
      this.procesandoAccion() ||
      this.detalleCargando()
    )
      return;
    this.errorAccion.set(null);
    this.exitoAccion.set(null);
    this.confirmacion.set('cancelar');
  }

  protected cancelarConfirmacion(): void {
    if (this.procesandoAccion()) return;
    this.confirmacion.set(null);
  }

  protected confirmarAccion(): void {
    const accion = this.confirmacion();
    const detalle = this.detalle();
    if (!accion || !detalle || this.procesandoAccion()) return;

    this.procesandoAccion.set(true);
    this.accionEnCurso.set(accion);
    this.errorAccion.set(null);

    const request$ =
      accion === 'finalizar'
        ? this.turnosApi.finalizarTurno(detalle.id)
        : this.turnosApi.cancelarTurno(detalle.id);

    request$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (respuesta) => {
          this.procesandoAccion.set(false);
          this.accionEnCurso.set(null);
          this.confirmacion.set(null);
          this.exitoAccion.set(
            typeof respuesta === 'string' && respuesta.trim() !== ''
              ? respuesta
              : accion === 'finalizar'
                ? 'Turno finalizado correctamente.'
                : 'Turno cancelado correctamente.',
          );
          if (accion === 'cancelar') {
            this.turnoActualizado.emit({ id: detalle.id, estadoTurno: 'CANCELADO' });
          }
          this.recargarDetalle();
        },
        error: (error: unknown) => {
          this.procesandoAccion.set(false);
          this.accionEnCurso.set(null);
          this.confirmacion.set(null);
          this.errorAccion.set(this.mensajeErrorAccion(error));
        },
      });
  }

  private recargarDetalle(): void {
    const turno = this.turnoActual();
    if (!turno) return;
    this.detalleCargando.set(true);
    this.detalleError.set(null);
    this.cargarDetalle(turno.id, this.revision);
  }

  private mensajeErrorAccion(error: unknown): string {
    const status =
      error instanceof HttpErrorResponse
        ? error.status
        : (error as { status?: number } | null)?.status;
    const cuerpo =
      error instanceof HttpErrorResponse
        ? error.error
        : (error as { error?: unknown } | null)?.error;

    if (typeof cuerpo === 'string' && cuerpo.trim() !== '') return cuerpo;
    if (status === 0)
      return 'No pudimos conectarnos. Revisá tu conexión e intentá nuevamente.';
    if (status === 403) return 'No tenés permisos para realizar esta acción.';
    if (status === 404) return 'No encontramos el turno.';
    if (status === 409)
      return typeof cuerpo === 'string' && cuerpo.trim() !== ''
        ? cuerpo
        : 'No se pudo completar la acción.';
    return 'No pudimos completar la acción. Probá de nuevo en unos segundos.';
  }

  protected etiquetaEstado(estado: EstadoTurno | null | undefined): string {
    return estado ? ETIQUETAS_ESTADO[estado] : 'Sin estado';
  }

  protected claseEstado(estado: EstadoTurno | null | undefined): string {
    return estado ? estado.toLowerCase().replaceAll('_', '-') : 'desconocido';
  }

  protected formatearFecha(valor: string | null | undefined): string {
    const partes = this.partesFecha(valor);
    if (!partes) return '—';
    return `${this.dosDigitos(partes.dia)}/${this.dosDigitos(partes.mes)}/${partes.anio}`;
  }

  protected formatearFechaHora(valor: string | null | undefined): string {
    const partes = this.partesFecha(valor);
    if (!partes) return '—';
    return `${this.formatearFecha(valor)} · ${this.dosDigitos(partes.hora)}:${this.dosDigitos(partes.minuto)}`;
  }

  protected formatearPrecio(valor: number | string | null | undefined): string {
    if (valor === null || valor === undefined || valor === '') return 'A consultar';
    const numero = typeof valor === 'string' ? Number(valor.replace(',', '.')) : valor;
    return Number.isFinite(numero) ? this.formatoMoneda.format(numero) : 'A consultar';
  }

  protected onFotoSucursalError(foto: string): void {
    this.fotoSucursalFallida.set(foto);
  }

  protected onFotoEmpleadoError(foto: string): void {
    this.fotoEmpleadoFallida.set(foto);
  }

  private abrir(turno: TurnoMiniDTO): void {
    this.detalleSub?.unsubscribe();
    const revision = ++this.revision;

    this.cancelarResenia();
    this.reseniaPublicada.set(false);
    this.detalle.set(null);
    this.detalleError.set(null);
    this.detalleCargando.set(true);
    this.detalleReintentando.set(false);
    this.reseniaExpandida.set(false);
    this.fotoEmpleadoFallida.set(null);
    this.procesandoAccion.set(false);
    this.accionEnCurso.set(null);
    this.confirmacion.set(null);
    this.errorAccion.set(null);
    this.exitoAccion.set(null);
    this.accesoChat.set(null);
    this.abriendoChat.set(false);
    this.pagando.set(false);
    this.pagoError.set(null);
    this.detalleCliente.set(null);
    this.cancelarSeguimientoPago();

    this.cargarDetalle(turno.id, revision);
    this.cargarAccesoChat(turno.id, revision);
  }

  /** Consulta al backend la conversación del turno y la pertenencia del usuario. */
  private cargarAccesoChat(turnoId: number, revision: number): void {
    this.chatApi
      .accesoDesdeTurno(turnoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (acceso) => {
          if (revision === this.revision) this.accesoChat.set(acceso);
        },
        // El acceso es opcional: si falla, simplemente no se ofrece la acción.
        error: () => {
          if (revision === this.revision) this.accesoChat.set(null);
        },
      });
  }

  /** Demo 1: abre el hilo con la otra parte desde el detalle del turno. */
  protected irAlChat(): void {
    const acceso = this.accesoChat();
    const turno = this.turnoActual();
    if (!acceso?.puedeAcceder || !turno || this.abriendoChat()) return;

    if (acceso.conversacionId != null) {
      this.abrirWidget(acceso.conversacionId);
      return;
    }

    // El alta es idempotente: el turno ya tiene permiso, todavía no tiene chat.
    this.abriendoChat.set(true);
    this.errorAccion.set(null);
    this.chatApi
      .crear(turno.id)
      .pipe(
        finalize(() => this.abriendoChat.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detalle) => this.abrirWidget(detalle.id),
        error: () => this.errorAccion.set('No pudimos abrir el chat de este turno. Probá de nuevo.'),
      });
  }

  private abrirWidget(conversacionId: number): void {
    this.widget.abrirConversacion(conversacionId);
    this.close.emit();
  }

  private limpiar(): void {
    this.cancelarDetalle();
    this.cancelarResenia();
    this.reseniaPublicada.set(false);
    this.detalle.set(null);
    this.detalleError.set(null);
    this.detalleCargando.set(false);
    this.detalleReintentando.set(false);
    this.reseniaExpandida.set(false);
    this.fotoEmpleadoFallida.set(null);
    this.procesandoAccion.set(false);
    this.accionEnCurso.set(null);
    this.confirmacion.set(null);
    this.errorAccion.set(null);
    this.exitoAccion.set(null);
    this.accesoChat.set(null);
    this.abriendoChat.set(false);
    this.pagando.set(false);
    this.pagoError.set(null);
    this.detalleCliente.set(null);
    this.cancelarSeguimientoPago();
  }

  private cargarDetalle(id: number, revision: number): void {
    this.detalleSub?.unsubscribe();
    this.detalleError.set(null);

    const consultarPropio = () => this.turnosApi.detallePropio(id).pipe(
      tap((detalle) => this.detalleCliente.set(detalle)),
      map((detalle) => this.deClienteAVista(detalle, id)),
    );
    // Un usuario con rol de sucursal también puede ser cliente de este turno.
    const consulta = this.rol === 'CLIENTE'
      ? consultarPropio()
      : this.turnosApi.detalleDeSucursal(id).pipe(catchError((error: unknown) => {
          if (this.permitirDetallePropio() && error instanceof HttpErrorResponse && error.status === 403) {
            return consultarPropio();
          }
          return throwError(() => error);
        }));

    this.detalleSub = consulta
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detalle) => {
          if (revision !== this.revision) return;
          this.detalle.set(detalle);
          this.detalleCargando.set(false);
          this.detalleReintentando.set(false);
          this.detalleError.set(null);
          this.reseniaExpandida.set(false);
        },
        error: (error: unknown) => {
          if (revision !== this.revision) return;
          this.detalleCargando.set(false);
          this.detalleReintentando.set(false);
          this.detalleError.set(this.mensajeError(error));
        },
      });
  }

  /** Adapta el detalle del cliente a la vista compartida del modal. */
  private deClienteAVista(
    detalle: TurnoClienteDetalleDTO,
    turnoId: number,
  ): TurnoEmpleadorDetalleDTO {
    const empleado: UsuarioResponseDTO = {
      id: 0,
      nombre: detalle.empleado.nombre,
      apellido: detalle.empleado.apellido,
      email: '',
      urlFotoPerfil: null,
      fotoPerfil: null,
    };
    return {
      id: turnoId,
      fechaReserva: detalle.fechaReserva,
      fechaTurno: detalle.fechaHora,
      estadoTurno: detalle.estadoTurno,
      cliente: detalle.cliente,
      empleado,
      servicio: detalle.servicio,
      resenia: detalle.resenia,
      sucursal: detalle.sucursal,
      empleadoActivo: detalle.empleadoActivo,
      empleadoPerteneceASucursal: detalle.empleadoPerteneceASucursal,
      sucursalActiva: detalle.sucursalActiva,
    };
  }


  private mensajeError(error: unknown): string {
    const status =
      error instanceof HttpErrorResponse
        ? error.status
        : (error as { status?: number } | null)?.status;

    if (status === 0) {
      return 'No pudimos conectarnos. Revisá tu conexión e intentá nuevamente.';
    }
    if (status === 403) {
      return 'No tenés permisos para consultar esta información.';
    }
    if (status === 404) {
      return 'No encontramos el detalle de este turno.';
    }
    return 'No pudimos cargar el detalle del turno. Probá de nuevo en unos segundos.';
  }

  private sumarMinutos(valor: string, minutos: number): string {
    const partes = this.partesFecha(valor);
    if (!partes) return '—';

    const duracion = Number.isFinite(minutos) ? Math.max(0, Math.trunc(minutos)) : 0;
    const fecha = new Date(
      partes.anio,
      partes.mes - 1,
      partes.dia,
      partes.hora,
      partes.minuto,
      partes.segundo,
    );
    fecha.setMinutes(fecha.getMinutes() + duracion);

    const dia = this.dosDigitos(fecha.getDate());
    const mes = this.dosDigitos(fecha.getMonth() + 1);
    const anio = fecha.getFullYear();
    const hora = this.dosDigitos(fecha.getHours());
    const minuto = this.dosDigitos(fecha.getMinutes());
    return `${dia}/${mes}/${anio} · ${hora}:${minuto}`;
  }

  private partesFecha(valor: string | null | undefined): PartesFecha | null {
    if (!valor) return null;
    const coincidencia =
      /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(valor.trim());
    if (!coincidencia) return null;

    return {
      anio: Number(coincidencia[1]),
      mes: Number(coincidencia[2]),
      dia: Number(coincidencia[3]),
      hora: Number(coincidencia[4] ?? 0),
      minuto: Number(coincidencia[5] ?? 0),
      segundo: Number(coincidencia[6] ?? 0),
    };
  }

  private dosDigitos(valor: number): string {
    return String(valor).padStart(2, '0');
  }

  private timestamp(valor: string | null | undefined): number {
    const partes = this.partesFecha(valor);
    if (partes) {
      return new Date(
        partes.anio,
        partes.mes - 1,
        partes.dia,
        partes.hora,
        partes.minuto,
        partes.segundo,
      ).getTime();
    }
    const fecha = valor ? Date.parse(valor) : NaN;
    return Number.isNaN(fecha) ? 0 : fecha;
  }

  /** Horas restantes hasta el inicio del turno; negativo si ya comenzó. */
  private horasHastaInicio(fechaTurno: string): number {
    const inicio = this.timestamp(fechaTurno);
    return (inicio - Date.now()) / MS_POR_HORA;
  }

  private plazoPagoVencidoAhora(): boolean {
    const detalle = this.detalleCliente();
    const minutos = detalle?.minutosVencimientoPago;
    if (!detalle || typeof minutos !== 'number' || minutos <= 0) return false;
    const inicio = this.timestamp(detalle.fechaReserva);
    return inicio > 0 && Date.now() >= inicio + minutos * 60_000;
  }

  private guardarContextoPago(turnoId: number): void {
    try {
      const contexto = {
        turnoId,
        sucursalId: this.detalle()?.sucursal?.id ?? null,
      };
      sessionStorage.setItem('appointmee.pago', JSON.stringify(contexto));
    } catch {
      // Ignorar errores de almacenamiento; no deben interrumpir el pago.
    }
  }

  /**
   * Consulta el detalle cada 5 segundos para reflejar la confirmación del webhook.
   * Se detiene al cambiar el estado del turno, al cerrar el modal o a los 5 minutos.
   */
  private iniciarSeguimientoPago(turnoId: number): void {
    this.cancelarSeguimientoPago();
    const revision = ++this.pagoRevision;
    const consultar = (intentosRestantes: number): void => {
      if (revision !== this.pagoRevision) return;
      if (this.turnoActual()?.id !== turnoId) return;
      const estadoActual = this.detalleEstado();
      if (estadoActual && estadoActual !== 'PENDIENTE') return;
      if (intentosRestantes <= 0) return;

      this.pagoTimer = setTimeout(() => {
        if (revision !== this.pagoRevision) return;
        if (this.turnoActual()?.id !== turnoId) return;
        this.pagoSub?.unsubscribe();
        this.pagoSub = this.turnosApi
          .detallePropio(turnoId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (detalle) => {
              if (revision !== this.pagoRevision) return;
              if (this.turnoActual()?.id !== turnoId) return;
              if (detalle.estadoTurno !== 'PENDIENTE') {
                this.detalleCliente.set(detalle);
                this.detalle.set(this.deClienteAVista(detalle, turnoId));
                this.detalleCargando.set(false);
                this.detalleError.set(null);
                this.turnoActualizado.emit({
                  id: turnoId,
                  estadoTurno: detalle.estadoTurno,
                });
                this.cancelarSeguimientoPago();
                return;
              }
              consultar(intentosRestantes - 1);
            },
            error: () => {
              if (revision !== this.pagoRevision) return;
              consultar(intentosRestantes - 1);
            },
          });
      }, 5000);
    };
    consultar(60);
  }

  private cancelarSeguimientoPago(): void {
    this.pagoRevision++;
    if (this.pagoTimer) {
      clearTimeout(this.pagoTimer);
      this.pagoTimer = undefined;
    }
    this.pagoSub?.unsubscribe();
    this.pagoSub = undefined;
  }

  private mensajeErrorPago(error: unknown): string {
    const status =
      error instanceof HttpErrorResponse
        ? error.status
        : (error as { status?: number } | null)?.status;
    const cuerpo =
      error instanceof HttpErrorResponse
        ? error.error
        : (error as { error?: unknown } | null)?.error;

    if (typeof cuerpo === 'string' && cuerpo.trim() !== '') return cuerpo;

    const cuerpoObjeto =
      cuerpo && typeof cuerpo === 'object'
        ? (cuerpo as { mensaje?: unknown; message?: unknown })
        : null;
    const mensajeBackend =
      typeof cuerpoObjeto?.mensaje === 'string'
        ? cuerpoObjeto.mensaje
        : typeof cuerpoObjeto?.message === 'string'
          ? cuerpoObjeto.message
          : '';
    if (mensajeBackend.trim() !== '') return mensajeBackend;

    if (status === 0) {
      return 'No pudimos conectarnos. Revisá tu conexión e intentá nuevamente.';
    }
    if (status === 401) {
      return 'Tu sesión expiró. Iniciá sesión nuevamente.';
    }
    if (status === 403) {
      return 'No tenés permisos para pagar este turno.';
    }
    if (status === 404) {
      return 'No encontramos el turno para iniciar el pago.';
    }
    if (status === 409) {
      return 'Este turno ya no está disponible para pagar.';
    }
    return 'No pudimos iniciar el pago. Probá de nuevo en unos segundos.';
  }

  private cancelarDetalle(): void {
    this.detalleSub?.unsubscribe();
    this.detalleSub = undefined;
    this.revision++;
  }
}
