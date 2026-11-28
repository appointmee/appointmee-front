import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SucursalMiniDTO } from '../../models/sucursal';
import { CarruselSucursales } from './carrusel-sucursales';

const SUCURSAL: SucursalMiniDTO = {
  id: 8,
  nombre: 'Peluquería Flores',
  categoria: 'PELUQUERIA',
  fotoPerfil: null,
  puntuacion: 4.6,
  cantidadPuntuaciones: 12,
};

describe('CarruselSucursales', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CarruselSucursales],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  function crear(verTodas = false, cantidad = 1) {
    const fixture = TestBed.createComponent(CarruselSucursales);
    fixture.componentRef.setInput('id', 'mejores');
    fixture.componentRef.setInput('titulo', 'Las mejores de AppointMee');
    fixture.componentRef.setInput(
      'sucursales',
      Array.from({ length: cantidad }, (_, indice) =>
        indice === 0 ? SUCURSAL : { ...SUCURSAL, id: indice + 1 },
      ),
    );
    fixture.componentRef.setInput('verTodas', verTodas);
    fixture.detectChanges();
    return fixture;
  }

  function prepararRiel(fixture: ReturnType<typeof crear>, ancho = 300, total = 1200) {
    const track = fixture.nativeElement.querySelector('.carrusel__track') as HTMLElement;
    let scrollLeft = 0;
    Object.defineProperty(track, 'scrollLeft', {
      get: () => scrollLeft,
      set: (valor: number) => (scrollLeft = valor),
      configurable: true,
    });
    Object.defineProperty(track, 'scrollWidth', { value: total, configurable: true });
    Object.defineProperty(track, 'clientWidth', { value: ancho, configurable: true });
    return track;
  }

  function prepararPagina(fixture: ReturnType<typeof crear>, ancho = 300, total = 1200) {
    const track = prepararRiel(fixture, ancho, total);
    const scrollBy = vi.fn((options: ScrollToOptions) => {
      const maximo = track.scrollWidth - track.clientWidth;
      track.scrollLeft = Math.max(0, Math.min(maximo, track.scrollLeft + (options.left ?? 0)));
    });
    Object.defineProperty(track, 'scrollBy', { value: scrollBy, configurable: true });
    const card = fixture.nativeElement.querySelector('.carrusel__card') as HTMLElement;
    Object.defineProperty(card, 'getBoundingClientRect', {
      value: () => ({ width: 200 }),
      configurable: true,
    });
    track.style.setProperty('--gap', '16px');
    track.style.columnGap = '16px';
    return { track, scrollBy, paso: (200 + 16) * 4 };
  }

  function rueda(valor: number, eje: 'x' | 'y' = 'y') {
    const evento = new Event('wheel', { cancelable: true, bubbles: true });
    Object.defineProperty(evento, 'deltaX', { value: eje === 'x' ? valor : 0 });
    Object.defineProperty(evento, 'deltaY', { value: eje === 'y' ? valor : 0 });
    Object.defineProperty(evento, 'shiftKey', { value: false });
    return evento;
  }

  it('renderiza una región accesible con tarjeta enlazada al detalle', () => {
    const fixture = crear();
    const region = fixture.nativeElement.querySelector('.carrusel__track') as HTMLElement;
    const card = fixture.nativeElement.querySelector('.carrusel__card') as HTMLAnchorElement;

    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.getAttribute('aria-label')).toContain('Las mejores de AppointMee');
    expect(card.getAttribute('href')).toBe('/sucursal/8');
    expect(card.getAttribute('aria-label')).toContain('4.6 de 5');
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toContain(
      'data:image/svg+xml',
    );
  });

  it('muestra «Ver todas» sólo cuando se habilita y apunta al listado completo', () => {
    const fixture = crear(true);
    const enlace = fixture.nativeElement.querySelector('.carrusel__ver-todas') as HTMLAnchorElement;

    expect(enlace.getAttribute('href')).toBe('/listado-sucursales');
    expect(enlace.textContent).toContain('Ver todas las sucursales');
  });

  it('permite personalizar la ruta de «Ver todas»', () => {
    const fixture = TestBed.createComponent(CarruselSucursales);
    fixture.componentRef.setInput('id', 'mejores');
    fixture.componentRef.setInput('titulo', 'Las mejores de AppointMee');
    fixture.componentRef.setInput('sucursales', [SUCURSAL]);
    fixture.componentRef.setInput('verTodas', true);
    fixture.componentRef.setInput('rutaVerTodas', '/sucursales');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('.carrusel__ver-todas').getAttribute('href'),
    ).toBe('/sucursales');
  });

  it('desplaza el riel con las flechas y actualiza su estado disabled', () => {
    const fixture = crear();
    const track = fixture.nativeElement.querySelector('.carrusel__track') as HTMLElement;
    const scrollBy = vi.fn();
    Object.defineProperty(track, 'scrollBy', { value: scrollBy, configurable: true });
    Object.defineProperty(track, 'scrollWidth', { value: 1200, configurable: true });
    Object.defineProperty(track, 'clientWidth', { value: 300, configurable: true });
    track.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    const anterior = fixture.nativeElement.querySelector(
      '.ds-pagination__prev, .carrusel__flecha:first-child',
    ) as HTMLButtonElement;
    const siguiente = fixture.nativeElement.querySelector(
      '.carrusel__flecha:last-child',
    ) as HTMLButtonElement;
    expect(anterior.disabled).toBe(true);
    expect(siguiente.disabled).toBe(false);

    siguiente.click();
    expect(scrollBy).toHaveBeenCalledOnce();
    expect(scrollBy.mock.calls[0][0].left).toBeGreaterThan(0);

    Object.defineProperty(track, 'scrollLeft', { value: 900, configurable: true, writable: true });
    track.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(anterior.disabled).toBe(false);
    expect(siguiente.disabled).toBe(true);
  });

  it('mueve el riel con las flechas del teclado', () => {
    const fixture = crear();
    const track = fixture.nativeElement.querySelector('.carrusel__track') as HTMLElement;
    const scrollBy = vi.fn();
    Object.defineProperty(track, 'scrollBy', { value: scrollBy, configurable: true });

    const evento = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
    track.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBe(true);
    expect(scrollBy).toHaveBeenCalledOnce();
  });

  it('la rueda sobre una tarjeta mueve una página como la flecha y bloquea giros seguidos', () => {
    const ahora = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const fixture = crear(false, 5);
    const { track, scrollBy, paso } = prepararPagina(fixture);
    const tarjeta = fixture.nativeElement.querySelector('.carrusel__card') as HTMLElement;

    const abajo = rueda(100);
    tarjeta.dispatchEvent(abajo);
    expect(abajo.defaultPrevented).toBe(true);
    expect(scrollBy).toHaveBeenCalledOnce();
    expect(scrollBy.mock.calls[0][0]).toEqual({ left: paso, behavior: 'smooth' });

    const inercia = rueda(120);
    tarjeta.dispatchEvent(inercia);
    expect(inercia.defaultPrevented).toBe(true);
    expect(scrollBy).toHaveBeenCalledOnce();

    ahora.mockReturnValue(1500);
    const otroGiro = rueda(100);
    track.dispatchEvent(otroGiro);
    expect(scrollBy).toHaveBeenCalledTimes(2);
    expect(scrollBy.mock.calls[1][0]).toEqual({ left: paso, behavior: 'smooth' });

    const reversa = rueda(-100);
    track.dispatchEvent(reversa);
    expect(scrollBy).toHaveBeenCalledTimes(3);
    expect(scrollBy.mock.calls[2][0]).toEqual({ left: -paso, behavior: 'smooth' });
  });

  it('la rueda horizontal usa la misma página y dirección que el delta vertical', () => {
    const ahora = vi.spyOn(Date, 'now').mockReturnValue(2000);
    const fixture = crear(false, 10);
    const { track, scrollBy, paso } = prepararPagina(fixture);

    const derecha = rueda(40, 'x');
    track.dispatchEvent(derecha);
    expect(derecha.defaultPrevented).toBe(true);
    expect(scrollBy.mock.calls[0][0].left).toBe(paso);

    ahora.mockReturnValue(2500);
    const izquierda = rueda(-40, 'x');
    track.dispatchEvent(izquierda);
    expect(izquierda.defaultPrevented).toBe(true);
    expect(scrollBy.mock.calls[1][0].left).toBe(-paso);
  });

  it('deja scrollear la página en los bordes y cuando no hay desbordamiento', () => {
    const fixture = crear(false, 10);
    const { track, scrollBy } = prepararPagina(fixture);

    Object.defineProperty(track, 'scrollLeft', { value: 900, configurable: true, writable: true });
    const alFinal = rueda(100);
    track.dispatchEvent(alFinal);
    expect(alFinal.defaultPrevented).toBe(false);
    expect(scrollBy).not.toHaveBeenCalled();

    Object.defineProperty(track, 'scrollLeft', { value: 0, configurable: true, writable: true });
    const alInicio = rueda(-100);
    track.dispatchEvent(alInicio);
    expect(alInicio.defaultPrevented).toBe(false);
    expect(scrollBy).not.toHaveBeenCalled();

    const sinDesbordamiento = prepararRiel(crear(false, 5), 300, 300);
    const evento = rueda(100);
    sinDesbordamiento.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
  });

  it('avanza de a una página de tarjetas con el gap del CSS', () => {
    const fixture = crear();
    const track = prepararRiel(fixture);
    const scrollBy = vi.fn();
    Object.defineProperty(track, 'scrollBy', { value: scrollBy, configurable: true });
    const card = fixture.nativeElement.querySelector('.carrusel__card') as HTMLElement;
    Object.defineProperty(card, 'getBoundingClientRect', {
      value: () => ({ width: 200 }),
      configurable: true,
    });
    track.style.setProperty('--gap', '16px');
    track.style.columnGap = '16px';
    const gap = parseFloat(getComputedStyle(track).columnGap || '16') || 16;
    track.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.carrusel__flecha:last-child') as HTMLButtonElement).click();

    expect(scrollBy).toHaveBeenCalledOnce();
    expect(scrollBy.mock.calls[0][0]).toEqual({ left: (200 + gap) * 4, behavior: 'smooth' });
  });

  it('oculta las flechas con 4 tarjetas o menos y las muestra con 5', () => {
    const cuatro = crear(false, 4);
    expect(
      cuatro.nativeElement.querySelector('.carrusel').classList.contains('carrusel--sin-flechas'),
    ).toBe(true);

    const cinco = crear(false, 5);
    expect(
      cinco.nativeElement.querySelector('.carrusel').classList.contains('carrusel--sin-flechas'),
    ).toBe(false);
    expect(cinco.nativeElement.querySelectorAll('.carrusel__card').length).toBe(5);
  });

  it('etiqueta las flechas como Anterior y Siguiente y las vincula al riel', () => {
    const fixture = crear(false, 10);
    const [anterior, siguiente] = fixture.nativeElement.querySelectorAll('.carrusel__flecha');

    expect(anterior.getAttribute('aria-label')).toBe('Anterior');
    expect(siguiente.getAttribute('aria-label')).toBe('Siguiente');
    expect(anterior.getAttribute('aria-controls')).toBe('mejores-riel');
    expect(siguiente.getAttribute('aria-describedby')).toBe('mejores-titulo');
    expect(fixture.nativeElement.querySelector('#mejores-riel')).not.toBeNull();
  });
});
