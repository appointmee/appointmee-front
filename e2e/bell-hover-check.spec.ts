import { expect, test, type Locator } from '@playwright/test';

const api = 'http://localhost:8080';
const clipIzquierdoInicial = 'inset(0px 100% 0px 0px)';
const clipDerechoInicial = 'inset(0px 0px 0px 100%)';
const clipIzquierdoCompleto = 'inset(0px calc(50% - 0.5px) 0px 0px)';
const clipDerechoCompleto = 'inset(0px 0px 0px calc(50% - 0.5px))';
const sinGlowVisible = /^(none|drop-shadow\(rgba\(0, 0, 0, 0\) 0px 0px 0px\))$/;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('token', 'token-e2e');
    localStorage.setItem('refreshToken', 'refresh-e2e');
    localStorage.setItem('email', 'ana@example.com');
    localStorage.setItem('appointmee.sesion-iniciada-en', String(Date.now()));
  });

  await page.route(`${api}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({
      status: 200,
      json: body,
      headers: { 'access-control-allow-origin': 'http://127.0.0.1:4200' },
    });

    if (path === '/usuarios/me') {
      return json({ id: 4, nombre: 'Ana', apellido: 'Pérez', roles: ['CLIENTE'], email: 'ana@example.com', fotoPerfil: null });
    }
    if (path === '/notificaciones/no-leidas') return json({ noLeidas: 0 });
    if (path === '/notificaciones') return json({ contenido: [], totalElementos: 0, totalPaginas: 0 });
    if (path === '/conversaciones/no-leidos') return json(0);
    if (path === '/sucursales/recomendaciones') {
      return json({ mejores: [], masDemandadas: [], nuevas: [], vistasRecientes: [], paraVos: [], todas: [] });
    }
    if (path === '/sucursales/categorias') return json(['PELUQUERIA']);
    return json([]);
  });

  await page.goto('/');
});

function partes(campana: Locator) {
  return {
    icono: campana.locator('.notificaciones__icono-envoltura'),
    izquierda: campana.locator('.notificaciones__icono--izq'),
    derecha: campana.locator('.notificaciones__icono--der'),
  };
}

// Inspecciona el mismo instante de cada transición sin depender de esperas reales.
async function fijarInstante(icono: Locator, milisegundos: number) {
  await icono.evaluate((elemento, tiempo) => {
    for (const transicion of elemento.getAnimations({ subtree: true })) {
      transicion.pause();
      transicion.currentTime = tiempo;
    }
  }, milisegundos);
}

async function finalizarTransiciones(icono: Locator) {
  await icono.evaluate((elemento) => {
    for (const transicion of elemento.getAnimations({ subtree: true })) transicion.finish();
  });
}

test('la campana se rellena desde ambos lados, brilla al completar y revierte', async ({ page }, testInfo) => {
  const campana = page.getByRole('button', { name: /^Notificaciones/ });
  const { icono, izquierda, derecha } = partes(campana);
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoInicial);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoInicial);
  await expect(icono).toHaveCSS('filter', 'none');
  await expect(izquierda).toHaveCSS('fill', 'rgb(247, 198, 90)');

  const pathOriginal = await campana.locator('svg:not(.notificaciones__icono--relleno) path').getAttribute('d');
  expect(pathOriginal).toBeTruthy();
  await expect(izquierda.locator('path')).toHaveAttribute('d', pathOriginal!);
  await expect(derecha.locator('path')).toHaveAttribute('d', pathOriginal!);
  const caja = (await campana.boundingBox())!;
  expect(await icono.boundingBox()).toMatchObject({ width: 20, height: 20 });

  const reposo = await campana.screenshot({ path: testInfo.outputPath('1-reposo.png'), scale: 'css' });

  await campana.hover();
  await fijarInstante(icono, 225);
  const clipIzquierdoParcial = /^inset\(0px calc\([\d.]+% - [\d.]+px\) 0px 0px\)$/;
  const clipDerechoParcial = /^inset\(0px 0px 0px calc\([\d.]+% - [\d.]+px\)\)$/;
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoParcial);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoParcial);
  await expect(izquierda).not.toHaveCSS('clip-path', clipIzquierdoCompleto);
  await expect(derecha).not.toHaveCSS('clip-path', clipDerechoCompleto);
  await expect(icono).toHaveCSS('filter', sinGlowVisible);
  await campana.screenshot({ path: testInfo.outputPath('2-relleno.png'), scale: 'css' });

  await fijarInstante(icono, 360);
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoCompleto);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoCompleto);
  await expect(icono).toHaveCSS('filter', sinGlowVisible);
  await fijarInstante(icono, 450);
  await expect(icono).not.toHaveCSS('filter', sinGlowVisible);
  await finalizarTransiciones(icono);
  await campana.screenshot({ path: testInfo.outputPath('3-glow.png'), scale: 'css' });
  expect(await campana.boundingBox()).toMatchObject({ x: caja.x, width: caja.width, height: caja.height });

  await page.mouse.move(0, 0);
  await fijarInstante(icono, 135);
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoParcial);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoParcial);
  await expect(icono).not.toHaveCSS('filter', sinGlowVisible);
  await campana.screenshot({ path: testInfo.outputPath('4-reversion.png'), scale: 'css' });
  await finalizarTransiciones(icono);
  await expect(icono).toHaveCSS('filter', 'none');
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoInicial);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoInicial);
  const final = await campana.screenshot({
    path: testInfo.outputPath('5-reposo-restaurado.png'),
    animations: 'disabled',
    scale: 'css',
  });
  expect(final.equals(reposo)).toBe(true);

  await campana.click();
  await expect(campana).toHaveAttribute('aria-expanded', 'true');
  const panel = page.getByRole('dialog', { name: 'Centro de notificaciones' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('No tenés notificaciones.', { exact: true })).toBeVisible();

  await page.mouse.move(0, 0);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(campana).toBeFocused();
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoInicial);
});

test('con movimiento reducido el hover cambia de estado sin animar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const campana = page.getByRole('button', { name: /^Notificaciones/ });
  const { icono, izquierda, derecha } = partes(campana);
  await expect(izquierda).toHaveCSS('transition-duration', '0s');
  await expect(derecha).toHaveCSS('transition-duration', '0s');
  await expect(icono).toHaveCSS('transition-duration', '0s');

  await campana.hover();
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoCompleto);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoCompleto);
  await expect(icono).toHaveCSS('filter', /^drop-shadow\(/);

  await page.mouse.move(0, 0);
  await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoInicial);
  await expect(derecha).toHaveCSS('clip-path', clipDerechoInicial);
  await expect(icono).toHaveCSS('filter', 'none');
});

test.describe('en una pantalla táctil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('el toque abre el centro sin activar el efecto', async ({ page }) => {
    const campana = page.getByRole('button', { name: /^Notificaciones/ });
    const { icono, izquierda, derecha } = partes(campana);
    await campana.tap();
    await expect(page.getByRole('dialog', { name: 'Centro de notificaciones' })).toBeVisible();
    await expect(izquierda).toHaveCSS('clip-path', clipIzquierdoInicial);
    await expect(derecha).toHaveCSS('clip-path', clipDerechoInicial);
    await expect(icono).toHaveCSS('filter', 'none');
  });
});
