import { RouterLink } from '@angular/router';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { SucursalMiniDTO } from '../../models/sucursal';

/**
 * Carrusel horizontal reutilizable para las secciones de descubrimiento.
 * La rueda (deltaY o deltaX), las flechas y el teclado comparten mover(): cada
 * giro avanza una página de tarjetas con scroll suave y snap. El gesto táctil
 * nativo no se intercepta. El ancho de cada tarjeta y el paso salen de las
 * variables CSS del riel.
 */
@Component({
  selector: 'app-carrusel-sucursales',
  imports: [RouterLink],
  templateUrl: './carrusel-sucursales.html',
  styleUrl: './carrusel-sucursales.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * CarruselSucursales: clase del frontend de AppointMee.
 * 
 * Centraliza la l?gica y el estado necesarios para su responsabilidad dentro de la aplicaci?n.
 */
export class CarruselSucursales implements AfterViewInit, OnDestroy {
  private readonly trackRef = viewChild<ElementRef<HTMLElement>>('track');
  private readonly bloqueoRuedaMs = 450;
  private ultimoAvanceRueda = 0;
  private ultimaDireccionRueda: 1 | -1 | 0 = 0;
  private resizeObserver?: ResizeObserver;
  private readonly cardsPorVista = signal(4);

  readonly id = input.required<string>();
  readonly titulo = input.required<string>();
  readonly descripcion = input<string>('');
  readonly sucursales = input.required<readonly SucursalMiniDTO[]>();
  readonly verTodas = input(false);
  readonly etiquetaVerTodas = input('Ver todas las sucursales');
  readonly rutaVerTodas = input('/listado-sucursales');

  protected readonly placeholderImage = `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#1a1f2b"/><g fill="none" stroke="#98a2b3" stroke-width="2"><rect x="120" y="80" width="160" height="120" rx="12"/><circle cx="160" cy="120" r="18"/><path d="M120 180l45-40 35 30 30-25 70 60"/></g><text x="200" y="215" text-anchor="middle" fill="#98a2b3" font-size="14" font-family="sans-serif">Sin imagen</text></svg>',
  )}`;

  protected readonly puedeAnterior = signal(false);
  protected readonly puedeSiguiente = signal(false);
  protected readonly mostrarFlechas = computed(
    () => this.sucursales().length > this.cardsPorVista(),
  );
  protected readonly ariaLabel = computed(() => `Listado horizontal: ${this.titulo()}`);

  constructor() {
    effect(() => {
      this.sucursales();
      // El riel aún no existe en el primer render; se mide justo después.
      queueMicrotask(() => this.actualizarControles());
    });
  }

  ngAfterViewInit(): void {
    this.actualizarControles();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const track = this.trackRef()?.nativeElement;
    if (!track) {
      return;
    }
    this.resizeObserver = new ResizeObserver(() => this.actualizarControles());
    this.resizeObserver.observe(track);
    const carrusel = track.closest('.carrusel');
    if (carrusel && carrusel !== track) {
      this.resizeObserver.observe(carrusel);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  @HostListener('window:resize')
  protected alRedimensionar(): void {
    this.actualizarControles();
  }

  protected onWheel(event: WheelEvent): void {
    const track = this.trackRef()?.nativeElement;
    if (!track) {
      return;
    }

    const desplazamiento = event.deltaX !== 0 ? event.deltaX : event.deltaY;
    if (desplazamiento === 0) {
      return;
    }

    const maximo = track.scrollWidth - track.clientWidth;
    if (maximo <= 1) {
      return;
    }

    const direccion: 1 | -1 = desplazamiento > 0 ? 1 : -1;
    const alFinal = direccion === 1 && track.scrollLeft >= maximo - 1;
    const alInicio = direccion === -1 && track.scrollLeft <= 1;
    if (alFinal || alInicio) {
      return;
    }

    event.preventDefault();

    // Un giro con inercia emite muchos eventos: sólo el primero mueve el riel.
    // Cambiar de dirección sí puede avanzar de inmediato.
    const ahora = Date.now();
    if (
      direccion === this.ultimaDireccionRueda &&
      ahora - this.ultimoAvanceRueda < this.bloqueoRuedaMs
    ) {
      return;
    }
    this.ultimoAvanceRueda = ahora;
    this.ultimaDireccionRueda = direccion;
    this.mover(direccion);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    this.mover(event.key === 'ArrowRight' ? 1 : -1);
  }

  protected mover(direccion: 1 | -1): void {
    const track = this.trackRef()?.nativeElement;
    if (!track) {
      return;
    }

    const tarjeta = track.querySelector<HTMLElement>('.carrusel__card');
    if (!tarjeta) {
      return;
    }

    const porVista = this.leerCardsPorVista(track);
    const estilos = getComputedStyle(track);
    const gap =
      parseFloat(estilos.columnGap) ||
      parseFloat(estilos.getPropertyValue('--gap')) ||
      0;
    const anchoTarjeta =
      tarjeta.getBoundingClientRect().width ||
      tarjeta.offsetWidth ||
      (track.clientWidth - (porVista - 1) * gap) / porVista ||
      1;
    const paso = (anchoTarjeta + gap) * porVista;
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({
      left: direccion * paso,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
    this.actualizarControles();
  }

  protected actualizarControles(): void {
    const track = this.trackRef()?.nativeElement;
    if (!track) {
      return;
    }

    const maximo = track.scrollWidth - track.clientWidth;
    this.cardsPorVista.set(this.leerCardsPorVista(track));
    this.puedeAnterior.set(track.scrollLeft > 2);
    this.puedeSiguiente.set(maximo > 2 && track.scrollLeft < maximo - 2);
  }

  protected onImageError(event: Event): void {
    (event.target as HTMLImageElement).src = this.placeholderImage;
  }

  protected humanizeCategory(categoria: string): string {
    const texto = categoria.replaceAll('_', ' ').toLocaleLowerCase('es');
    return `${texto.charAt(0).toLocaleUpperCase('es')}${texto.slice(1)}`;
  }

  protected promedio(puntuacion: number | null): string {
    return typeof puntuacion === 'number' && Number.isFinite(puntuacion)
      ? puntuacion.toFixed(1)
      : '0.0';
  }

  protected tieneResenas(sucursal: SucursalMiniDTO): boolean {
    return (sucursal.cantidadPuntuaciones ?? 0) > 0 && sucursal.puntuacion !== null;
  }

  protected ariaTarjeta(sucursal: SucursalMiniDTO): string {
    const base = `${sucursal.nombre}, ${this.humanizeCategory(sucursal.categoria)}`;
    return this.tieneResenas(sucursal)
      ? `${base}, ${this.promedio(sucursal.puntuacion)} de 5, ${sucursal.cantidadPuntuaciones} reseñas. Ver detalle`
      : `${base}, sin reseñas. Ver detalle`;
  }

  protected trackById(_indice: number, sucursal: SucursalMiniDTO): number {
    return sucursal.id;
  }

  private leerCardsPorVista(track: HTMLElement): number {
    const valor = parseFloat(getComputedStyle(track).getPropertyValue('--cards-per-view'));
    return Number.isFinite(valor) && valor > 0 ? valor : 4;
  }
}
