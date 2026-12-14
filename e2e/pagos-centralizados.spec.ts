import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * E2E del pago con Mercado Pago (SCRUM-389) con backend mockeado.
 * Cubre el checkout desde el enlace de pago y el rechazo inline.
 * No se inicia el backend: todas las respuestas se sirven con `page.route`,
 * igual que en `critical-flows.spec.ts`.
 */
const api = 'http://localhost:8080';
const initPoint = 'https://sandbox.mercadopago.com/checkout/init';
const usuario = { id: 4, roles: ['CLIENTE'], fotoPerfil: null };

const cabecerasCors = {
  'access-control-allow-origin': 'http://127.0.0.1:4200',
  'access-control-allow-methods': 'GET, POST, OPTIONS, PATCH',
  'access-control-allow-headers': 'authorization, content-type, x-verification-token',
};

async function texto(route: Route, status: number, body: string): Promise<void> {
  await route.fulfill({ status, contentType: 'text/plain', headers: cabecerasCors, body });
}

async function json(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: cabecerasCors,
    body: JSON.stringify(body),
  });
}

/** Sesión sembrada en localStorage; `/usuarios/me` se mockea aparte. */
async function sesion(page: Page, roles: string[], email: string): Promise<void> {
  await page.addInitScript(({ roles: rolesInyectados, email: emailInyectado }) => {
    localStorage.setItem('token', 'access-e2e-only');
    localStorage.setItem('refreshToken', 'refresh-e2e-only');
    localStorage.setItem('email', emailInyectado);
    localStorage.setItem('appointmee.sesion-iniciada-en', String(Date.now()));
    (window as unknown as { __roles?: string[] }).__roles = rolesInyectados;
  }, { roles, email });
}

async function sesionCliente(page: Page): Promise<void> {
  await sesion(page, ['CLIENTE'], 'ana@example.com');
}

const turnoConfirmado = {
  fechaReserva: '2030-11-20T09:00:00',
  fechaHora: '2030-12-20T09:00:00',
  estadoTurno: 'CONFIRMADO',
  empleado: { nombre: 'Ana', apellido: 'Pérez' },
  cliente: { nombre: 'Gonzalo', apellido: 'López' },
  servicio: { id: 3, nombre: 'Corte de cabello', precio: '12000.00', duracion: 30 },
  resenia: null,
  sucursal: { id: 1, nombre: 'Sucursal Demo', direccion: 'Av. Siempre Viva 123' },
  empleadoActivo: true,
  empleadoPerteneceASucursal: true,
  sucursalActiva: true,
  minutosVencimientoPago: 0,
};

async function mockearApi(
  page: Page,
  estadoCrearPreferencia: number | null = null,
  roles: string[] = ['CLIENTE'],
): Promise<void> {
  await page.route(`${api}/**`, async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cabecerasCors, body: '' });
    }
    if (path === '/usuarios/me') return json(route, 200, { ...usuario, roles });
    if (path === '/pagos/55' && request.method() === 'POST') {
      if (estadoCrearPreferencia) return texto(route, estadoCrearPreferencia, 'Conflicto');
      return texto(route, 200, initPoint);
    }
    if (path === '/turnos/propios/detalles/55') return json(route, 200, turnoConfirmado);
    if (path === '/notificaciones/no-leidas') return json(route, 200, { noLeidas: 0 });
    if (path === '/notificaciones') {
      return json(route, 200, {
        contenido: [], pagina: 0, tamano: 20, totalElementos: 0, totalPaginas: 0, noLeidas: 0,
      });
    }
    if (path === '/conversaciones/no-leidos') return json(route, 200, 0);
    if (path === '/conversaciones') {
      return json(route, 200, { content: [], totalElements: 0, totalPages: 0, number: 0, size: 5 });
    }
    if (path.endsWith('/acceso')) {
      return json(route, 200, {
        conversacionId: null, puedeAcceder: false, tieneConversacion: false,
        mensajesNoLeidos: 0, interlocutor: null, rol: null,
      });
    }
    if (request.method() === 'GET') return json(route, 200, []);
    return json(route, 200, {});
  });
}

test('el checkout recién reservado abre una sola pestaña y muestra el resultado del turno', async ({ page, context }) => {
  await sesionCliente(page);
  await mockearApi(page);
  await context.route(initPoint, (route) => route.fulfill({ body: 'Checkout simulado' }));
  await page.route(`${api}/servicios/listar/sucursal/1`, (route) =>
    json(route, 200, [turnoConfirmado.servicio]));
  let registros = 0;
  let busquedas = 0;
  let preferencias = 0;
  await page.route(`${api}/turnos/registrar`, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    registros++;
    return texto(route, 200, 'Turno registrado');
  });
  await page.route(`${api}/turnos/propios`, (route) => {
    busquedas++;
    if (busquedas === 1) return json(route, 200, []);
    return json(route, 200, [{
      id: 55,
      fechaTurno: turnoConfirmado.fechaHora,
      nombreServicio: turnoConfirmado.servicio.nombre,
      estadoTurno: 'PENDIENTE',
    }]);
  });
  let liberarPreferencia!: () => void;
  const esperaPreferencia = new Promise<void>((resolve) => { liberarPreferencia = resolve; });
  await page.route(`${api}/pagos/55`, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    preferencias++;
    await esperaPreferencia;
    return texto(route, 200, initPoint);
  });

  await page.goto(
    '/sucursal/1/servicios/3/turnos/pago?empleadoId=7&fecha=2030-12-20&hora=09%3A00%3A00',
  );
  const pagar = page.getByRole('button', { name: /Pagar con Mercado Pago/ });
  await pagar.click();
  await expect(page.getByRole('alert')).toContainText('no se pudo identificar');

  const nuevaPestana = context.waitForEvent('page');
  await pagar.dblclick();
  const checkout = await nuevaPestana;
  try {
    expect(checkout.url()).toBe('about:blank');
    expect(await checkout.evaluate(() => window.opener)).toBeNull();
    expect(registros).toBe(1);
    await expect.poll(() => preferencias).toBe(1);
    expect(context.pages()).toHaveLength(2);
  } finally {
    liberarPreferencia();
  }
  await expect(checkout).toHaveURL(initPoint);
  await expect(checkout.getByText('Checkout simulado')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('appointmee.pago'))).toContain('55');
  await expect(page).toHaveURL(/\/pago\/resultado\?turnoId=55&sucursalId=1/);
  await expect(page.getByRole('heading', { name: /Pago aprobado/ })).toBeVisible();
  await expect(page.getByText('Confirmado', { exact: true })).toBeVisible();
});

test('checkout rechazado por el backend muestra el error inline y cierra la pestaña provisional', async ({ page, context }) => {
  await sesionCliente(page);
  await mockearApi(page, 409);

  await page.goto(
    '/sucursal/1/servicios/3/turnos/pago?turnoId=55&fecha=2030-12-20&hora=09%3A00%3A00',
  );
  await page.getByRole('button', { name: /Pagar con Mercado Pago/ }).click();

  await expect(page.getByRole('alert')).toContainText('El turno ya no está disponible para pagar.');
  await expect.poll(() => context.pages().length).toBe(1);
});
