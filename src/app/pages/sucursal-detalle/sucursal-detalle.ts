import { DsButtonComponent } from '../../shared/ui/button/button.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subject, catchError, map, of, startWith, switchMap, tap } from 'rxjs';

import { ErrorPage } from '../error/error';
import { EquipoSucursal } from '../../components/equipo-sucursal/equipo-sucursal';
import { MapaSucursal } from '../../components/mapa-sucursal/mapa-sucursal';
import { ReseniasSucursal } from '../../components/resenias-sucursal/resenias-sucursal';
import { apiErrorsService } from '../../http/api-errors-service';
import { authService } from '../../services/auth-service';
import { reservaContextoService } from '../../services/reserva-contexto-service';
import { SucursalDetalleDTO } from '../../models/sucursal';
import { sucursalService } from '../../services/sucursal-service';
import { formatearDireccionResumida } from '../../shared/direccion';

/**
 * Tipo `CargaResultado` utilizado para tipar datos del frontend.
 */
type CargaResultado =
  | { readonly estado: 'ok'; readonly sucursal: SucursalDetalleDTO }
  | { readonly estado: 'no-encontrada' }
  | { readonly estado: 'sin-conexion' }
  | { readonly estado: 'error'; readonly mensaje: string };

const NOMBRES_DIAS: Readonly<Record<string, string>> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
  SATURDAY: 'Sábado',
  SUNDAY: 'Domingo',
};

const HORA_VALIDA = /^([01]\d|2[0-3]):[0-5]\d$/;
const LARGO_DESCRIPCION_COLGADA = 280;

@Component({
  selector: 'app-sucursal-detalle',
  imports: [DsButtonComponent, ErrorPage, EquipoSucursal, MapaSucursal, ReseniasSucursal, RouterLink],
  templateUrl: './sucursal-detalle.html',
  styleUrl: './sucursal-detalle.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * SucursalDetalle: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class SucursalDetalle {
  private readonly service = inject(sucursalService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly apiErrors = inject(apiErrorsService);
  private readonly auth = inject(authService);
  private readonly reservaContexto = inject(reservaContextoService);
  private readonly destroyRef = inject(DestroyRef);
  /** Evita duplicar la visita al reintentar o al volver a la misma ruta. */
  private readonly visitasRegistradas = new Set<number>();

  protected readonly placeholderImage = `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="700" viewBox="0 0 1600 700"><rect width="1600" height="700" fill="#10151d"/><g fill="none" stroke="#98a2b3" stroke-width="3" opacity="0.7"><rect x="590" y="210" width="420" height="280" rx="24"/><circle cx="700" cy="290" r="36"/><path d="M590 420l110-100 90 75 70-60 150 150"/></g><text x="800" y="560" text-anchor="middle" fill="#98a2b3" font-size="30" font-family="sans-serif">Sin imagen disponible</text></svg>',
  )}`;

  protected readonly sucursal = signal<SucursalDetalleDTO | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly noEncontrada = signal(false);
  protected readonly sinConexion = signal(false);
  protected readonly reintentando = signal(false);
  protected readonly descripcionExpandida = signal(false);
  protected readonly imagenSeleccionada = signal<string | null>(null);
  private readonly imagenesFallidas = signal<ReadonlySet<string>>(new Set());
  /** Bloquea el CTA mientras el router resuelve la navegación. */
  protected readonly navegando = signal(false);
  /** Mensaje específico para una sesión autenticada sin rol CLIENTE. */
  protected readonly avisoRol = signal<string | null>(null);
  protected readonly avisoReserva = signal<string | null>(
    this.route.snapshot.queryParamMap.get('reserva') === 'cancelada'
      ? 'La reserva se canceló y limpiamos la selección temporal.'
      : null,
  );

  protected readonly ayudaReserva = 'Elegí el servicio, el profesional y el horario.';

  private readonly recargar$ = new Subject<boolean>();

  protected readonly tituloError = computed(() =>
    this.sinConexion() ? 'Sin conexión a internet' : 'No pudimos mostrar la sucursal',
  );

  protected readonly categoria = computed(() => this.humanizarCategoria(this.sucursal()?.categoria));

  protected readonly imagenesGaleria = computed(() => {
    const actual = this.sucursal();
    if (!actual) {
      return [];
    }

    const fallidas = this.imagenesFallidas();
    const adicionales = (Array.isArray(actual.imagenes) ? actual.imagenes : []).flatMap((imagen, indice) => {
      if (typeof imagen === 'string') {
        return { url: imagen, alt: `Foto ${indice + 1} de ${actual.nombre}` };
      }

      if (!imagen || typeof imagen !== 'object') {
        return [];
      }

      return {
        url: imagen.url,
        alt:
          (typeof imagen.descripcion === 'string' && imagen.descripcion.trim()) ||
          `Foto ${indice + 1} de ${actual.nombre}`,
      };
    });
    const candidatas = [
      { url: actual.fotoPerfil, alt: `Foto de perfil de ${actual.nombre}` },
      ...adicionales,
    ].flatMap(({ url, alt }) =>
      typeof url === 'string' && url.trim() ? [{ url: url.trim(), alt }] : [],
    );

    return [...new Map(candidatas.map((imagen) => [imagen.url, imagen])).values()].filter(
      (imagen) => !fallidas.has(imagen.url),
    );
  });

  protected readonly imagenPrincipal = computed(() => {
    const imagenes = this.imagenesGaleria();
    const seleccionada = this.imagenSeleccionada();
    return (
      (seleccionada && imagenes.some((imagen) => imagen.url === seleccionada)
        ? seleccionada
        : imagenes[0]?.url) ??
      this.placeholderImage
    );
  });

  protected readonly altImagenPrincipal = computed(() => {
    const principal = this.imagenPrincipal();
    if (principal === this.placeholderImage) {
      return `No hay imágenes disponibles para ${this.sucursal()?.nombre ?? 'esta sucursal'}`;
    }

    return (
      this.imagenesGaleria().find((imagen) => imagen.url === principal)?.alt ??
      `Foto de ${this.sucursal()?.nombre ?? 'la sucursal'}`
    );
  });

  protected readonly descripcion = computed(() => this.sucursal()?.descripcion?.trim() ?? '');

  protected readonly descripcionLarga = computed(
    () => this.descripcion().length > LARGO_DESCRIPCION_COLGADA,
  );

  protected readonly horario = computed(() => {
    const actual = this.sucursal();
    const apertura = actual?.horaApertura?.trim() ?? '';
    const cierre = actual?.horaCierre?.trim() ?? '';

    if (!HORA_VALIDA.test(apertura) || !HORA_VALIDA.test(cierre)) {
      return null;
    }

    return { apertura, cierre };
  });

  protected readonly dias = computed(() => {
    const nombres = this.sucursal()?.diasApertura ?? [];
    return nombres
      .map((dia) => NOMBRES_DIAS[dia?.toUpperCase?.() ?? ''] ?? null)
      .filter((dia): dia is string => !!dia);
  });

  /** Dirección resumida para el detalle; el texto completo se conserva en `title`. */
  protected readonly direccion = computed(() =>
    formatearDireccionResumida(this.sucursal()?.direccion),
  );

  protected readonly telefono = computed(() => this.sucursal()?.telefono?.trim() ?? '');

  protected readonly telefonoHref = computed(() => {
    const limpio = this.telefono()
      .replace(/[^\d+]/g, '')
      .replace(/(?!^)\+/g, '');
    return /\d/.test(limpio) ? `tel:${limpio}` : null;
  });

  protected readonly puntuacion = computed(() => {
    const valor = this.sucursal()?.puntuacion;
    return typeof valor === 'number' && Number.isFinite(valor)
      ? Math.round(Math.max(0, Math.min(5, valor)) * 10) / 10
      : 0;
  });

  protected readonly cantidadPuntuaciones = computed(() => {
    const valor = this.sucursal()?.cantidadPuntuaciones;
    return typeof valor === 'number' && Number.isFinite(valor) && valor > 0 ? valor : 0;
  });

  protected readonly hayPuntuaciones = computed(
    () => this.cantidadPuntuaciones() > 0 && this.sucursal()?.puntuacion !== null,
  );

  protected readonly abejas = computed(() =>
    [1, 2, 3, 4, 5].map((posicion) => posicion <= this.puntuacion()),
  );

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        switchMap((id) =>
          this.recargar$.pipe(
            startWith(false),
            map((esReintento) => ({ id, esReintento })),
          ),
        ),
        tap(({ esReintento }) => {
          if (esReintento) {
            this.reintentando.set(true);
          } else {
            this.reiniciarEstado();
          }
        }),
        switchMap(({ id }) => this.cargar(id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((resultado) => this.aplicarResultado(resultado));
  }

  protected reintentar(): void {
    if (this.reintentando() || !this.error()) {
      return;
    }

    this.recargar$.next(true);
  }

  /**
   * Inicia la reserva desde el detalle:
   * - cliente autenticado: va directo a elegir servicio;
   * - visitante: va al login conservando el destino;
   * - sesión sin rol CLIENTE: muestra un aviso específico en vez de un 403.
   */
  protected iniciarReserva(): void {
    if (this.navegando()) {
      return;
    }

    const sucursal = this.sucursal();
    if (!sucursal) {
      return;
    }

    this.avisoRol.set(null);

    const contexto = this.reservaContexto.obtener();
    const servicioId =
      contexto !== null && contexto.sucursalId === sucursal.id ? contexto.servicioId : null;
    this.reservaContexto.guardar(sucursal.id, servicioId);

    const destino = servicioId
      ? `/sucursal/${sucursal.id}/servicios/${servicioId}/turnos`
      : `/sucursal/${sucursal.id}/servicios`;
    this.navegando.set(true);
    const navegacion = this.router.navigateByUrl(destino);

    void navegacion.then((navego) => {
      if (!navego) {
        this.navegando.set(false);
      }
    });
  }

  protected alternarDescripcion(): void {
    this.descripcionExpandida.update((expandida) => !expandida);
  }

  protected seleccionarImagen(url: string): void {
    this.imagenSeleccionada.set(url);
  }

  protected moverGaleria(event: KeyboardEvent): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }

    const imagenes = this.imagenesGaleria().map((imagen) => imagen.url);
    if (imagenes.length < 2) {
      return;
    }

    event.preventDefault();
    const indiceActual = Math.max(0, imagenes.indexOf(this.imagenPrincipal()));
    const incremento = event.key === 'ArrowRight' ? 1 : -1;
    const siguiente = (indiceActual + incremento + imagenes.length) % imagenes.length;
    this.imagenSeleccionada.set(imagenes[siguiente]);
    const galeria = event.currentTarget as HTMLElement;
    galeria.querySelectorAll<HTMLButtonElement>('.detalle__miniatura')[siguiente]?.focus();
  }

  protected onImageError(url: string): void {
    this.imagenesFallidas.update((fallidas) => new Set([...fallidas, url]));
  }

  private cargar(idParam: string | null): Observable<CargaResultado> {
    const id = Number(idParam);

    if (!idParam || !/^\d+$/.test(idParam) || !Number.isInteger(id) || id <= 0) {
      return of<CargaResultado>({ estado: 'no-encontrada' });
    }

    return this.service.obtenerPorId(id, true).pipe(
      map((sucursal): CargaResultado => ({ estado: 'ok', sucursal })),
      tap((resultado) => {
        if (
          resultado.estado === 'ok' &&
          this.auth.autenticado() &&
          !this.visitasRegistradas.has(id)
        ) {
          this.visitasRegistradas.add(id);
          // La visita es secundaria: un fallo no debe romper la pantalla.
          this.service.registrarVisita(id)
            .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
            .subscribe();
        }
      }),
      catchError((err: HttpErrorResponse) => of(this.mapearError(err))),
    );
  }

  private mapearError(err: HttpErrorResponse): CargaResultado {
    // La pantalla muestra el error con su propio reintento: se evita el aviso global duplicado.
    this.apiErrors.dismiss();

    if (err.status === 404) {
      return { estado: 'no-encontrada' };
    }

    if (err.status === 0) {
      return { estado: 'sin-conexion' };
    }

    return {
      estado: 'error',
      mensaje: 'No pudimos cargar la información de la sucursal. Intentá de nuevo en unos segundos.',
    };
  }

  private aplicarResultado(resultado: CargaResultado): void {
    this.reintentando.set(false);

    switch (resultado.estado) {
      case 'ok':
        this.sucursal.set(resultado.sucursal);
        this.error.set(null);
        this.noEncontrada.set(false);
        this.sinConexion.set(false);
        this.title.setTitle(`AppointMee | ${resultado.sucursal.nombre}`);
        break;
      case 'no-encontrada':
        this.sucursal.set(null);
        this.error.set(null);
        this.noEncontrada.set(true);
        this.sinConexion.set(false);
        break;
      case 'sin-conexion':
        this.sucursal.set(null);
        this.error.set(
          'No pudimos conectarnos. Revisá tu conexión a internet e intentá de nuevo.',
        );
        this.noEncontrada.set(false);
        this.sinConexion.set(true);
        break;
      case 'error':
        this.sucursal.set(null);
        this.error.set(resultado.mensaje);
        this.noEncontrada.set(false);
        this.sinConexion.set(false);
        break;
    }

    this.loading.set(false);
  }

  private reiniciarEstado(): void {
    this.sucursal.set(null);
    this.error.set(null);
    this.noEncontrada.set(false);
    this.sinConexion.set(false);
    this.reintentando.set(false);
    this.descripcionExpandida.set(false);
    this.imagenSeleccionada.set(null);
    this.imagenesFallidas.set(new Set());
    this.navegando.set(false);
    this.avisoRol.set(null);
    this.loading.set(true);
  }

  private humanizarCategoria(categoria: string | null | undefined): string {
    if (!categoria) {
      return '';
    }

    return categoria
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}
