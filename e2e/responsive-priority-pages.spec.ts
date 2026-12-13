import { expect, test, type Page } from '@playwright/test';

const api = 'http://localhost:8080';
const ANCHO = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440];

const perfil = (roles: string[]) => ({
  id: 4, nombre: 'Ana', apellido: 'Pérez', roles, email: 'ana@example.com', fotoPerfil: null,
});

const sucursalMini = {
  id: 1,
  nombre: 'Barber House Centro',
  direccion: 'Av. Corrientes 1234',
  telefono: '1134567890',
  categoria: 'PELUQUERIA',
  descripcion: 'Sucursal de demostración',
  horaApertura: '09:00',
  horaCierre: '18:00',
  diasApertura: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
  puntuacion: 4.5,
  cantidadPuntuaciones: 26,
  fotoPerfil: null,
  fechaCreacion: '2025-01-01',
};

const turno = (hora: string, id: number) => ({
  id,
  nombreServicio: 'Corte de cabello y barba',
  duracionMinutos: 45,
  fechaHora: `2026-12-12T${hora}:00`,
  estadoTurno: 'CONFIRMADO',
  empleadoNombre: 'Ana',
  empleadoApellido: 'Pérez',
  empleadoId: 7,
  clienteNombre: 'Carlos',
  clienteApellido: 'Gómez',
});

const empleados = [
  { id: 7, nombre: 'Ana', apellido: 'Pérez', urlFotoPerfil: null },
  { id: 8, nombre: 'Bruno', apellido: 'Díaz', urlFotoPerfil: null },
];

const pagina = (content: unknown[], size = 10) => ({
  content, totalElements: content.length, totalPages: 1, number: 0, size,
});

async function autenticarComo(page: Page, roles: string[]): Promise<void> {
  await page.addInitScript((usuario) => {
    localStorage.setItem('token', 'token-e2e');
    localStorage.setItem('refreshToken', 'refresh-e2e');
    localStorage.setItem('email', usuario.email);
    localStorage.setItem('appointmee.sesion-iniciada-en', String(Date.now()));
    localStorage.setItem('appointmee.perfil-e2e', JSON.stringify(usuario));
  }, perfil(roles));
}

async function mockApi(page: Page, roles: string[]): Promise<void> {
  await page.route(`${api}/**`, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const json = (body: unknown, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': 'http://127.0.0.1:4200' },
      body: JSON.stringify(body),
    });

    if (method === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': 'http://127.0.0.1:4200',
          'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'access-control-allow-headers': 'authorization, content-type, x-verification-token',
        },
      });
    }

    if (path === '/usuarios/me') return json(perfil(roles));
    if (path === '/usuarios/4') return json(perfil(roles));
    if (path === '/notificaciones/no-leidas') return json({ noLeidas: 0 });
    if (path === '/conversaciones/no-leidos') return json(0);
    if (path === '/conversaciones') return json(pagina([]));
    if (path === '/notificaciones') {
      return json({
        contenido: [
          { id: 1, titulo: 'Turno confirmado', mensaje: 'Tu turno fue confirmado.', fecha: '2026-12-12T09:00:00', leida: false, tipo: 'TURNO' },
          { id: 2, titulo: 'Nuevo turno', mensaje: 'Recibiste un nuevo turno en tu sucursal.', fecha: '2026-12-11T18:00:00', leida: true, tipo: 'TURNO' },
          { id: 3, titulo: 'Reseña recibida', mensaje: 'Un cliente dejó una reseña de tu atención.', fecha: '2026-12-10T11:30:00', leida: false, tipo: 'RESENIA' },
          { id: 4, titulo: 'Solicitud de empleo', mensaje: 'Recibiste una nueva solicitud para unirte al equipo.', fecha: '2026-12-09T16:15:00', leida: true, tipo: 'SOLICITUD' },
        ],
        pagina: 0, tamano: 10, totalElementos: 24, totalPaginas: 3, noLeidas: 2,
      });
    }
    if (path === '/sucursales/categorias') return json(['PELUQUERIA', 'BARBERIA']);
    if (path === '/sucursales/listar/como-empleado') return json([sucursalMini]);
    if (path === '/sucursales/listar/propias') return json([sucursalMini]);
    if (path === '/sucursales/listar/paginado/admin') return json(pagina([sucursalMini]));
    if (path === '/sucursales/listar/paginado') return json(pagina([sucursalMini]));
    if (path === '/sucursales/recomendaciones') {
      return json({ mejores: [], masDemandadas: [], nuevas: [], vistasRecientes: [], paraVos: [], todas: [] });
    }
    if (path === '/sucursales/1/cierres-excepcionales') return json({ fechas: [] });
    if (path === '/sucursales/1/empleados') return json(empleados);
    if (path === '/sucursales/1') return json({ ...sucursalMini, latitud: null, longitud: null });
    if (path === '/servicios/listar/sucursal/1') {
      return json([
        { id: 3, nombre: 'Corte de cabello', descripcion: 'Corte clásico', duracion: 30, precio: 12000, fotoPerfil: null },
        { id: 4, nombre: 'Color y peinado', descripcion: 'Color completo', duracion: 90, precio: 32000, fotoPerfil: null },
      ]);
    }
    if (path === '/servicios/3/empleados-asignaciones') return json(empleados);
    if (path === '/servicios/4/empleados-asignaciones') return json(empleados);
    if (path === '/turnos/propios/agenda-dias') return json(['2026-12-12', '2026-12-15']);
    if (path === '/turnos/propios/agenda-dia') return json([turno('09:00', 1), turno('10:30', 2)]);
    if (path === '/turnos/de-sucursal/1/agenda-dias') return json(['2026-12-12', '2026-12-15']);
    if (path === '/turnos/de-sucursal/1/agenda-dia-empleados') {
      return json({ empleados, turnos: [turno('09:00', 1), turno('10:30', 2)] });
    }
    if (path === '/turnos/de-sucursal/1/agenda-dia') {
      return json({ empleados, turnos: [turno('09:00', 1), turno('10:30', 2)] });
    }
    if (path === '/solicitudes-empleador/listar') return json(pagina([]));
    if (path === '/solicitudes-empleador/propias/paginado') return json(pagina([]));
    if (path === '/usuarios/listar/paginado') return json(pagina([]));
    if (path === '/usuarios/listar') return json([]);

    return json([]);
  });
}

async function preparar(page: Page, roles: string[]): Promise<void> {
  await autenticarComo(page, roles);
  await mockApi(page, roles);
}

const casos = [
  { nombre: 'admin', ruta: '/admin', roles: ['ADMINISTRADOR'], listo: '.admin__inner' },
  { nombre: 'notificaciones', ruta: '/notificaciones', roles: ['CLIENTE'], listo: '.notificaciones' },
  { nombre: 'mis-turnos', ruta: '/mis-turnos', roles: ['CLIENTE'], listo: '.agenda__toolbar' },
  { nombre: 'turnos-asignados', ruta: '/turnos-asignados', roles: ['EMPLEADO'], listo: '.asignados' },
  { nombre: 'historial-sucursal', ruta: '/mis-sucursales/1/turnos', roles: ['EMPLEADOR'], listo: '.agenda__toolbar' },
  { nombre: 'servicios-sucursal', ruta: '/mis-sucursales/1/servicios', roles: ['EMPLEADOR'], listo: '.servicios__inner' },
];

for (const caso of casos) {
  for (const width of ANCHO) {
    test(`${caso.nombre} @ ${width}px no desborda`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await preparar(page, caso.roles);
      await page.goto(caso.ruta);
      await expect(page.locator(caso.listo).first()).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(400);

      const desbordes = await page.evaluate(() => Array.from(document.querySelectorAll('body *'))
        .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 10)
        .map((element) => `${element.tagName}.${element.className}: ${Math.round(element.getBoundingClientRect().right)}`));
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        JSON.stringify(desbordes),
      ).toBe(true);

      await page.screenshot({ path: `test-results/responsive-audit/${caso.nombre}-${width}.png`, fullPage: false });
    });
  }
}

for (const width of ANCHO) {
  test(`primitivas del design system @ ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route(`${api}/**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto('/design-system');

    const select = page.locator('ds-select select').first();
    const checkbox = page.locator('ds-checkbox input').first();
    const paginator = page.locator('ds-pagination').first();
    await expect(select).toBeVisible();
    await expect(paginator).toBeVisible();

    const selectAlto = await select.evaluate((el) => el.getBoundingClientRect().height);
    const checkboxAlto = await checkbox.evaluate((el) => el.getBoundingClientRect().height);
    const botonAlto = await paginator.locator('button').first().evaluate((el) => el.getBoundingClientRect().height);
    expect(selectAlto).toBeGreaterThanOrEqual(43);
    expect(checkboxAlto).toBeGreaterThanOrEqual(16);
    expect(botonAlto).toBeGreaterThanOrEqual(43);

    await checkbox.check();
    const fondo = await checkbox.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fondo).not.toBe('rgba(0, 0, 0, 0)');

    const siguiente = paginator.getByRole('button', { name: /siguiente/i }).first();
    await siguiente.focus();
    const outline = await siguiente.evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth));
    expect(outline).toBeGreaterThanOrEqual(2);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/responsive-audit/design-system-${width}.png`, fullPage: false });
  });
}

const angostos = [320, 390, 768];

function estiloControl(control: HTMLElement) {
  const estilo = getComputedStyle(control);
  return {
    fondo: estilo.backgroundColor,
    borde: estilo.borderColor,
    radio: estilo.borderRadius,
    fuente: estilo.fontSize,
    padding: estilo.padding,
    alto: control.getBoundingClientRect().height,
  };
}

for (const width of [320, 1280]) {
  test(`filtros del mapa @ ${width}px reutilizan el estilo de administración`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await preparar(page, ['ADMINISTRADOR']);
    await page.route(`${api}/sucursales/listar`, (route) => route.fulfill({
      json: [{ ...sucursalMini, latitud: -34.6, longitud: -58.4 }],
      headers: { 'access-control-allow-origin': 'http://127.0.0.1:4200' },
    }));
    await page.goto('/admin');
    await page.getByRole('button', { name: /^Sucursales activas/ }).click();
    const filtrosAdmin = page.locator('.sucursales-admin__filtros');
    const busquedaAdmin = filtrosAdmin.getByRole('searchbox');
    const categoriaAdmin = filtrosAdmin.getByRole('combobox');
    await expect(categoriaAdmin).toBeVisible();
    const estiloBusqueda = await busquedaAdmin.evaluate(estiloControl);
    const estiloCategoria = await categoriaAdmin.evaluate(estiloControl);
    const estiloBoton = await page.getByRole('button', { name: /^Ver detalle de sucursal/ }).evaluate(estiloControl);
    await filtrosAdmin.screenshot({ path: testInfo.outputPath('sucursales-admin.png') });

    await page.getByRole('button', { name: /^Usuarios/ }).click();
    const filtrosUsuarios = page.locator('.usuarios-filtros');
    await expect(filtrosUsuarios).toBeVisible();
    expect(await filtrosUsuarios.getByRole('textbox', { name: 'Nombre', exact: true }).evaluate(estiloControl)).toEqual(estiloBusqueda);
    await filtrosUsuarios.screenshot({ path: testInfo.outputPath('usuarios-admin.png') });

    await page.goto('/mapa-sucursales');
    const filtros = page.getByRole('search', { name: /Buscar y filtrar sucursales/ });
    const busqueda = filtros.getByRole('searchbox');
    const categoria = filtros.getByRole('combobox', { name: 'Categoría' });
    const limpiarBusqueda = filtros.getByRole('button', { name: 'Limpiar búsqueda' });
    const limpiarFiltros = filtros.getByRole('button', { name: 'Limpiar filtros' });
    await expect(categoria).toBeVisible();
    await page.mouse.move(0, 0);
    expect(await busqueda.evaluate(estiloControl)).toEqual(estiloBusqueda);
    expect(await categoria.evaluate(estiloControl)).toEqual(estiloCategoria);
    expect(await limpiarFiltros.evaluate(estiloControl)).toEqual(estiloBoton);

    const cajaBusqueda = (await busqueda.boundingBox())!;
    const cajaCategoria = (await categoria.boundingBox())!;
    if (width === 320) {
      expect(cajaCategoria.x).toBe(cajaBusqueda.x);
      expect(cajaCategoria.y).toBeGreaterThan(cajaBusqueda.y + cajaBusqueda.height);
    } else {
      expect(cajaCategoria.y).toBeCloseTo(cajaBusqueda.y, 0);
      expect(cajaCategoria.x - cajaBusqueda.x - cajaBusqueda.width).toBeCloseTo(16, 0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await expect(page.getByText(/1 sucursales con ubicación registrada/)).toBeAttached();
    await busqueda.fill('Otro nombre');
    await busqueda.press('Enter');
    await expect(page.getByText(/0 sucursales con ubicación registrada/)).toBeAttached();
    await expect(busqueda).toHaveCSS('outline-width', '2px');
    await limpiarFiltros.hover();
    await expect(limpiarFiltros).not.toHaveCSS('background-color', estiloBoton.fondo);
    await filtros.screenshot({ path: testInfo.outputPath('mapa-filtros.png') });

    await limpiarBusqueda.click();
    await expect(busqueda).toBeFocused();
    await expect(page.getByText(/1 sucursales con ubicación registrada/)).toBeAttached();
    await categoria.selectOption('BARBERIA');
    await expect(page.getByText(/0 sucursales con ubicación registrada/)).toBeAttached();
    await limpiarFiltros.click();
    await expect(categoria).toHaveValue('');
    await expect(page.getByText(/1 sucursales con ubicación registrada/)).toBeAttached();
  });
}

for (const width of angostos) {
  test(`formulario de sucursal @ ${width}px mantiene controles táctiles`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await preparar(page, ['EMPLEADOR']);
    await page.goto('/mis-sucursales/nueva');
    await expect(page.locator('.sucursal-form').first()).toBeVisible({ timeout: 20_000 });

    const dias = page.locator('.dia-cuadrado');
    expect(await dias.count()).toBeGreaterThanOrEqual(7);
    const dia = await dias.first().evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return { ancho: rect.width, alto: rect.height };
    });
    expect(dia.ancho).toBeGreaterThanOrEqual(43);
    expect(dia.alto).toBeGreaterThanOrEqual(43);

    await dias.nth(1).click();
    expect(await dias.nth(1).evaluate((el) => el.classList.contains('dia-cuadrado--activo'))).toBe(true);

    const selectTall = await page.locator('.sucursal-form select').first()
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(selectTall).toBeGreaterThanOrEqual(43);

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('body *'))
        .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 8)
        .map((element) => `${element.tagName}.${element.className}`))),
    ).toBe(true);

    await page.screenshot({ path: `test-results/responsive-audit/crear-sucursal-${width}.png` });
  });
}

for (const width of angostos) {
  test(`modal de servicio @ ${width}px cabe y bloquea el fondo`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await preparar(page, ['EMPLEADOR']);
    await page.goto('/mis-sucursales/1/servicios');
    await expect(page.locator('.servicios__inner').first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: /crear servicio/i }).first().click();
    const dialogo = page.locator('.ds-modal').first();
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toHaveAttribute('role', 'dialog');
    await expect(dialogo).toHaveAttribute('aria-modal', 'true');

    const caja = await dialogo.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    });
    expect(caja.left).toBeGreaterThanOrEqual(0);
    expect(caja.right).toBeLessThanOrEqual(width + 1);
    expect(caja.top).toBeGreaterThanOrEqual(0);
    expect(caja.bottom).toBeLessThanOrEqual(901);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.screenshot({ path: `test-results/responsive-audit/modal-servicio-${width}.png` });

    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
  });
}

for (const width of angostos) {
  test(`notificaciones con paginador @ ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await preparar(page, ['CLIENTE']);
    await page.goto('/notificaciones');
    const paginador = page.locator('ds-pagination').first();
    await expect(paginador).toBeVisible({ timeout: 20_000 });

    const botones = paginador.locator('button');
    const alturas = await botones.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(Math.min(...alturas)).toBeGreaterThanOrEqual(43);

    const siguiente = paginador.getByRole('button', { name: /siguiente/i }).first();
    await siguiente.focus();
    expect(await siguiente.evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThanOrEqual(2);
    await siguiente.click();
    await expect(page.locator('.notificaciones').first()).toBeVisible();

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/responsive-audit/notificaciones-paginador-${width}.png` });
  });
}
