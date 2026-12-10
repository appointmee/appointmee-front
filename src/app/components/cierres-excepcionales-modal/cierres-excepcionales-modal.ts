import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { catchError, distinctUntilChanged, filter, map, switchMap } from 'rxjs/operators';

import { SucursalCierresExcepcionalesDTO } from '../../models/sucursal';
import { sucursalService } from '../../services/sucursal-service';
import { DsButtonComponent } from '../../shared/ui/button/button.component';
import { DsModalComponent } from '../../shared/ui/misc/misc.component';

/**
 * Contrato de datos `DiaCalendario` utilizado por el frontend.
 */
interface DiaCalendario {
  readonly numero: number;
  readonly clave: string;
  readonly etiqueta: string;
}

/**
 * Tipo `ResultadoCarga` utilizado para tipar datos del frontend.
 */
type ResultadoCarga =
  | { readonly ok: true; readonly fechas: readonly string[] }
  | { readonly ok: false; readonly error: HttpErrorResponse };

/** Compara conjuntos de fechas sin depender del orden en que llegaron. */
function sonIguales(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((fecha) => b.has(fecha));
}

/**
 * claveValida: funci?n de soporte del frontend.
 */
function claveValida(fecha: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha);
}

/** Hoy a medianoche local: evita desplazamientos por UTC al comparar claves. */
function hoy(): Date {
  const ahora = new Date();
  return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
}

/** Suma meses preservando el día; si el mes destino es más corto, usa su último día. */
function sumarMeses(fecha: Date, meses: number): Date {
  const anio = fecha.getFullYear();
  const mes = fecha.getMonth() + meses;
  const ultimoDia = new Date(anio, mes + 1, 0).getDate();
  return new Date(anio, mes, Math.min(fecha.getDate(), ultimoDia));
}

/**
 * Configuración de cierres excepcionales de una sucursal.
 *
 * El recuadro es autosuficiente: consulta una sola vez el estado guardado al
 * abrirse y envía el conjunto completo al guardar. No consulta los días de
 * apertura porque un cierre puede cargarse cualquier día de la semana.
 */
@Component({
  selector: 'app-cierres-excepcionales-modal',
  imports: [DsModalComponent, DsButtonComponent],
  templateUrl: './cierres-excepcionales-modal.html',
  styleUrl: './cierres-excepcionales-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * CierresExcepcionalesModal: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class CierresExcepcionalesModal {
  private readonly api = inject(sucursalService);
  private readonly destroyRef = inject(DestroyRef);

  /** Define si el recuadro está visible. */
  readonly abierto = input(false);
  /** Sucursal cuyos cierres se administran. */
  readonly sucursalId = input<number | null>(null);
  /** Se emite cuando el usuario pide cerrar el recuadro. */
  readonly cerrar = output<void>();
  /** Se emite cuando el backend confirmó los cambios. */
  readonly guardado = output<void>();

  protected readonly aviso =
    'AVISO! Si se decide cerrar un dia en el que la sucursal ya tiene turnos designados, se cancelaran todos';
  protected readonly diasSemana = ['LU', 'MA', 'MI', 'JU', 'VI', 'SA', 'DO'] as const;

  /** Rango seleccionable: hoy hasta seis meses después, calculado al abrir. */
  private readonly fechaActual = hoy();
  private readonly fechaLimite = sumarMeses(this.fechaActual, 6);
  private readonly mesMinimo = new Date(
    this.fechaActual.getFullYear(),
    this.fechaActual.getMonth(),
    1,
  );
  private readonly mesMaximo = new Date(
    this.fechaLimite.getFullYear(),
    this.fechaLimite.getMonth(),
    1,
  );
  protected readonly fechaMinima = this.clave(this.fechaActual);
  protected readonly fechaMaxima = this.clave(this.fechaLimite);

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly exito = signal<string | null>(null);
  protected readonly fechasGuardadas = signal<ReadonlySet<string>>(new Set());
  protected readonly fechasSeleccionadas = signal<ReadonlySet<string>>(new Set());
  protected readonly mesVisible = signal(this.primerMes());

  protected readonly puedeRetroceder = computed(
    () => this.mesVisible().getTime() > this.mesMinimo.getTime(),
  );
  protected readonly puedeAvanzar = computed(
    () => this.mesVisible().getTime() < this.mesMaximo.getTime(),
  );

  protected readonly tituloMes = computed(() =>
    new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(this.mesVisible()),
  );

  /** El botón se habilita sólo cuando el conjunto difiere del estado guardado. */
  protected readonly cambiosPendientes = computed(
    () => !sonIguales(this.fechasGuardadas(), this.fechasSeleccionadas()),
  );

  /** Filas de siete celdas, empezando la semana en lunes. */
  protected readonly semanas = computed(() => {
    const mes = this.mesVisible();
    const anio = mes.getFullYear();
    const mesIndex = mes.getMonth();
    const desplazamiento = (new Date(anio, mesIndex, 1).getDay() + 6) % 7;
    const cantidadDias = new Date(anio, mesIndex + 1, 0).getDate();
    const celdas: (DiaCalendario | null)[] = [];

    for (let i = 0; i < desplazamiento; i += 1) celdas.push(null);
    for (let dia = 1; dia <= cantidadDias; dia += 1) {
      const fecha = new Date(anio, mesIndex, dia);
      const clave = this.clave(fecha);
      celdas.push({
        numero: dia,
        clave,
        etiqueta: new Intl.DateTimeFormat('es-AR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(fecha),
      });
    }
    while (celdas.length % 7 !== 0) celdas.push(null);

    const filas: (DiaCalendario | null)[][] = [];
    for (let i = 0; i < celdas.length; i += 7) filas.push(celdas.slice(i, i + 7));
    return filas;
  });

  constructor() {
    toObservable(this.sucursalId)
      .pipe(
        filter((id): id is number => id !== null),
        distinctUntilChanged(),
        switchMap((id) => this.cargar(id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((resultado) => {
        this.cargando.set(false);
        if (!resultado.ok) {
          this.error.set(this.mensajeError(resultado.error, 'No pudimos cargar los cierres excepcionales.'));
          return;
        }

        const guardadas = nuevoConjunto(resultado.fechas);
        this.fechasGuardadas.set(guardadas);
        this.fechasSeleccionadas.set(nuevoConjunto(resultado.fechas));
        this.error.set(null);
      });
  }

  protected solicitarCierre(): void {
    if (this.guardando()) return;
    this.cerrar.emit();
  }

  protected mesAnterior(): void {
    if (this.guardando() || !this.puedeRetroceder()) return;
    const mes = this.mesVisible();
    this.mesVisible.set(new Date(mes.getFullYear(), mes.getMonth() - 1, 1));
  }

  protected mesSiguiente(): void {
    if (this.guardando() || !this.puedeAvanzar()) return;
    const mes = this.mesVisible();
    this.mesVisible.set(new Date(mes.getFullYear(), mes.getMonth() + 1, 1));
  }

  protected seleccionado(clave: string): boolean {
    return this.fechasSeleccionadas().has(clave);
  }

  /** Sólo se puede elegir una fecha dentro de [hoy, hoy + 6 meses]. */
  protected enRango(clave: string): boolean {
    return clave >= this.fechaMinima && clave <= this.fechaMaxima;
  }

  protected alternar(clave: string): void {
    if (this.cargando() || this.guardando() || !this.enRango(clave)) return;
    const seleccionadas = new Set(this.fechasSeleccionadas());
    if (seleccionadas.has(clave)) {
      seleccionadas.delete(clave);
    } else {
      seleccionadas.add(clave);
    }
    this.fechasSeleccionadas.set(seleccionadas);
    this.error.set(null);
    this.exito.set(null);
  }

  /** Envía el estado completo una sola vez; el guard de `guardando` evita duplicados. */
  protected guardar(): void {
    const id = this.sucursalId();
    if (id === null || this.guardando() || !this.cambiosPendientes()) return;

    this.guardando.set(true);
    this.error.set(null);
    this.exito.set(null);
    const fechas = [...this.fechasSeleccionadas()].sort();
    const datos: SucursalCierresExcepcionalesDTO = { fechas };

    this.api
      .actualizarCierresExcepcionales(id, datos)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (respuesta) => {
          this.guardando.set(false);
          const guardadas = nuevoConjunto(respuesta?.fechas ?? fechas);
          this.fechasGuardadas.set(guardadas);
          this.fechasSeleccionadas.set(new Set(guardadas));
          this.exito.set('Cierres excepcionales guardados');
          this.guardado.emit();
        },
        error: (error: HttpErrorResponse) => {
          this.guardando.set(false);
          this.error.set(this.mensajeError(error, 'No pudimos guardar los cierres excepcionales. Intentá de nuevo.'));
        },
      });
  }

  private cargar(id: number) {
    this.cargando.set(true);
    this.error.set(null);
    this.exito.set(null);
    return this.api.listarCierresExcepcionales(id).pipe(
      map((respuesta): ResultadoCarga => ({ ok: true, fechas: respuesta?.fechas ?? [] })),
      catchError((error: HttpErrorResponse) => of<ResultadoCarga>({ ok: false, error })),
    );
  }

  private primerMes(): Date {
    return new Date(this.fechaActual.getFullYear(), this.fechaActual.getMonth(), 1);
  }

  private clave(fecha: Date): string {
    const anio = fecha.getFullYear();
    const mes = `${fecha.getMonth() + 1}`.padStart(2, '0');
    const dia = `${fecha.getDate()}`.padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }

  private mensajeError(error: HttpErrorResponse, respuestaGenerica: string): string {
    const motivo = this.motivoDelBackend(error);
    if (motivo && error.status >= 400 && error.status < 500) return motivo;
    if (error.status === 0) return 'No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.';
    return respuestaGenerica;
  }

  private motivoDelBackend(error: HttpErrorResponse): string {
    if (typeof error.error === 'string') return error.error.trim();
    const cuerpo = error.error as { mensaje?: unknown; message?: unknown } | null;
    if (typeof cuerpo?.mensaje === 'string') return cuerpo.mensaje.trim();
    if (typeof cuerpo?.message === 'string') return cuerpo.message.trim();
    return '';
  }
}

/**
 * nuevoConjunto: funci?n de soporte del frontend.
 */
function nuevoConjunto(fechas: readonly string[]): ReadonlySet<string> {
  return new Set(fechas.filter((fecha) => claveValida(fecha)));
}
