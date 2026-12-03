/** Verificación en navegador del contenedor compartido y del carrusel en los
 *  breakpoints de SCRUM-370. Los datos se mockean para probar 1/4/5/10 tarjetas. */
import { expect, test } from '@playwright/test';

type Sucursal = {
  id: number;
  nombre: string;
  categoria: string;
  fotoPerfil: string | null;
  puntuacion: number;
  cantidadPuntuaciones: number;
};

function generar(cantidad: number): Sucursal[] {
  return Array.from({ length: cantidad }, (_, indice) => ({
    id: 100 + indice,
    nombre: `Sucursal ${indice + 1}`,
    categoria: 'PELUQUERIA',
    fotoPerfil: null,
    puntuacion: 4.5,
    cantidadPuntuaciones: 3,
  }));
}

async function mockear(page: import('@playwright/test').Page, cantidad: number) {
  await page.route('http://localhost:8080/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route('**/sucursales/recomendaciones*', (route) => {
    const datos = generar(cantidad);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mejores: datos,
        masDemandadas: [],
        nuevas: [],
        vistasRecientes: [],
        paraVos: [],
        todas: datos,
      }),
    });
  });
}

for (const [ancho, esperado] of [
  [1440, 4],
  [1024, 4],
  [768, 3],
  [390, 1.5],
] as const) {
  test(`layout a ${ancho}px con 10 tarjetas`, async ({ page }) => {
    await mockear(page, 10);
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto('/sucursales');
    await expect(page.locator('#mejores-riel .carrusel__card').first()).toBeVisible();

    const medicion = await page.evaluate(() => {
      const caja = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const carrusel = document.querySelector('.carrusel')!;
      const riel = document.querySelector<HTMLElement>('#mejores-riel')!;
      const tarjeta = riel.querySelector<HTMLElement>('.carrusel__card')!;
      const porVista = parseFloat(
        getComputedStyle(carrusel).getPropertyValue('--cards-per-view'),
      );
      const gap = parseFloat(getComputedStyle(riel).columnGap);
      const bordeRiel = riel.getBoundingClientRect().right;
      return {
        anchoPagina: document.documentElement.scrollWidth,
        anchoVentana: window.innerWidth,
        navbarIzq: caja('.navbar__inner').left,
        contenidoIzq: caja('.descubrir__inner').left,
        footerIzq: caja('.site-footer__inner').left,
        porVista,
        gap,
        anchoTarjeta: tarjeta.getBoundingClientRect().width,
        anchoRiel: riel.clientWidth,
        completasVisibles: Array.from(riel.querySelectorAll('.carrusel__card')).filter(
          (tarjeta) => tarjeta.getBoundingClientRect().right <= bordeRiel + 1,
        ).length,
      };
    });

    expect(medicion.anchoPagina).toBeLessThanOrEqual(ancho);
    expect(medicion.navbarIzq).toBeCloseTo(medicion.contenidoIzq, 1);
    expect(medicion.contenidoIzq).toBeCloseTo(medicion.footerIzq, 1);
    expect(medicion.porVista).toBe(esperado);
    expect(medicion.anchoTarjeta).toBeCloseTo(
      (medicion.anchoRiel - (esperado - 1) * medicion.gap) / esperado,
      1,
    );
    if (esperado === 4) {
      expect(medicion.completasVisibles).toBe(4);
    }
  });
}

for (const cantidad of [1, 4, 5, 10]) {
  test(`carrusel con ${cantidad === 1 ? '1 tarjeta' : `${cantidad} tarjetas`}`, async ({ page }) => {
    await mockear(page, cantidad);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sucursales');
    await expect(page.locator('#mejores-riel .carrusel__card').first()).toBeVisible();

    await expect(page.locator('#mejores-riel .carrusel__card')).toHaveCount(cantidad);
    const flechas = page.locator('.carrusel').first().locator('.carrusel__flechas');
    await expect(flechas).toBeVisible({ visible: cantidad > 4 });
    if (cantidad > 4) {
      await expect(page.locator('.carrusel').first().getByRole('button', { name: 'Anterior' })).toBeDisabled();
      await expect(page.locator('.carrusel').first().getByRole('button', { name: 'Siguiente' })).toBeEnabled();
      await page.locator('#mejores-riel').hover();
      await page.mouse.wheel(0, 300);
      await expect(page.locator('.carrusel').first().getByRole('button', { name: 'Anterior' })).toBeEnabled();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}

for (const cantidad of [5, 10]) {
  test(`la rueda avanza una página igual que la flecha con ${cantidad} tarjetas`, async ({ page }) => {
    await mockear(page, cantidad);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sucursales');
    const riel = page.locator('#mejores-riel');
    await expect(riel.locator('.carrusel__card').first()).toBeVisible();

    const { paso, maximo } = await riel.evaluate((elemento: HTMLElement) => {
      const tarjeta = elemento.querySelector<HTMLElement>('.carrusel__card')!;
      const gap = parseFloat(getComputedStyle(elemento).columnGap);
      return {
        paso: (tarjeta.getBoundingClientRect().width + gap) * 4,
        maximo: elemento.scrollWidth - elemento.clientWidth,
      };
    });
    const unaPagina = Math.min(paso, maximo);
    const scroll = () => riel.evaluate((elemento: HTMLElement) => elemento.scrollLeft);

    await riel.locator('.carrusel__card').first().hover();
    await page.mouse.wheel(0, 100);
    // Inercia: dos giros seguidos no suman otra página.
    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(800);
    expect(await scroll()).toBeGreaterThanOrEqual(unaPagina - 3);
    expect(await scroll()).toBeLessThanOrEqual(unaPagina + 3);

    // La flecha recorre exactamente lo mismo desde el inicio. El reset debe ser
    // instantáneo: scrollLeft respeta scroll-behavior: smooth si no se cambia.
    await riel.evaluate((elemento: HTMLElement) => {
      const anterior = elemento.style.scrollBehavior;
      elemento.style.scrollBehavior = 'auto';
      elemento.scrollLeft = 0;
      elemento.style.scrollBehavior = anterior;
    });
    await page.locator('.carrusel').first().getByRole('button', { name: 'Siguiente' }).click();
    await expect.poll(scroll).toBeGreaterThanOrEqual(unaPagina - 3);
    await page.waitForTimeout(500);

    // Rueda hacia arriba: misma distancia en sentido inverso.
    await riel.hover();
    await page.mouse.wheel(0, -100);
    await expect.poll(scroll).toBeLessThanOrEqual(3);
  });
}

test('/design-system sigue mostrando el carrusel de ejemplo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/design-system');
  await expect(page.locator('#demo-carrusel .carrusel__card').first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
