import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * E2E de la opción C (SCRUM-352 / US-PAGO-C10, extendido en US-PAGO-C08) con backend mockeado.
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
    const ventana = window as unknown as { __checkoutUrls?: string[]; __roles?: string[] };
    ventana.__checkoutUrls = [];
    ventana.__roles = rolesInyectados;
    window.open = ((url?: string | URL) => {
      ventana.__checkoutUrls?.push(String(url));
      return null;
    }) as typeof window.open;
  }, { roles, email });
}

async function sesionCliente(page: Page): Promise<void> {
  await sesion(page, ['CLIENTE'], 'ana@example.com');
}

async function sesionEmpleador(page: Page): Promise<void> {
  await sesion(page, ['EMPLEADOR'], 'empleador@example.com');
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
    if (path === '/pagos/55' && request.method() === 'GET') {
      return json(route, 200, {
        id: 55,
        turnoId: 55,
        fechaTurno: turnoConfirmado.fechaHora,
        nombreServicio: 'Corte de cabello',
        sucursalId: 1,
        nombreSucursal: 'Sucursal Demo',
        monto: '12000.00',
        moneda: 'ARS',
        paymentState: 'CAPTURED',
        settlementState: 'HELD_POLICY',
        externalReference: 'EXT-55',
        createdAt: '2030-11-20T09:00:00',
        capturedAt: '2030-11-20T09:05:00',
      });
    }
    if (path === '/pagos/mios') {
      return json(route, 200, [{
        id: 55,
        turnoId: 55,
        fechaTurno: turnoConfirmado.fechaHora,
        nombreServicio: 'Corte de cabello',
        sucursalId: 1,
        nombreSucursal: 'Sucursal Demo',
        monto: '12000.00',
        moneda: 'ARS',
        paymentState: 'CAPTURED',
        settlementState: 'HELD_POLICY',
        providerPaymentId: 'MP-55',
        externalReference: 'EXT-55',
        createdAt: '2030-11-20T09:00:00',
        capturedAt: '2030-11-20T09:05:00',
      }]);
    }
    if (path === '/turnos/propios/detalles/55') return json(route, 200, turnoConfirmado);
    if (path === '/notificaciones/no-leidas') return json(route, 200, { noLeidas: 0 });
    if (path === '/notificaciones') {
      return json(route, 200, {
        contenido: [], pagina: 0, tamano: 20, totalElementos: 0, totalPaginas: 0, noLeidas: 0,
      });
    }
    if (path === '/conversaciones') return json(route, 200, []);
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

test('checkout centralizado abre el init_point y muestra el resultado del turno', async ({ page }) => {
  await sesionCliente(page);
  await mockearApi(page);

  await page.goto(
    '/sucursal/1/servicios/3/turnos/pago?turnoId=55&fecha=2030-12-20&hora=09%3A00%3A00',
  );
  await expect(page.getByRole('heading', { name: 'Enlace de pago' })).toBeVisible();

  await page.getByRole('button', { name: /Pagar con Mercado Pago/ }).click();

  await expect.poll(() =>
    page.evaluate(() => (window as unknown as { __checkoutUrls?: string[] }).__checkoutUrls?.length ?? 0),
  ).toBe(1);
  const urls = await page.evaluate(
    () => (window as unknown as { __checkoutUrls?: string[] }).__checkoutUrls ?? [],
  );
  expect(urls[0]).toBe(initPoint);
  expect(await page.evaluate(() => sessionStorage.getItem('appointmee.pago'))).toContain('55');
  await expect(page).toHaveURL(/\/pago\/resultado\?turnoId=55&sucursalId=1/);
  await expect(page.getByRole('heading', { name: /Reserva confirmada/ })).toBeVisible();

  // El resultado separa la reserva confirmada del estado financiero real.
  await expect(page.locator('[data-case="payment-state"]')).toHaveText('Cobrado');
  await expect(page.locator('[data-case="settlement-state"]')).toHaveText('Retenido');
  await expect(page.locator('.financiero')).toContainText('el dinero todavía no fue transferido');
});

test('checkout rechazado por el backend muestra el error inline y no abre el init_point', async ({ page }) => {
  await sesionCliente(page);
  await mockearApi(page, 409);

  await page.goto(
    '/sucursal/1/servicios/3/turnos/pago?turnoId=55&fecha=2030-12-20&hora=09%3A00%3A00',
  );
  await page.getByRole('button', { name: /Pagar con Mercado Pago/ }).click();

  await expect(page.getByRole('alert')).toContainText('El turno ya no está disponible para pagar.');
  const urls = await page.evaluate(
    () => (window as unknown as { __checkoutUrls?: string[] }).__checkoutUrls ?? [],
  );
  expect(urls).toEqual([]);
});

test('consulta de liquidación: cobro aprobado no implica dinero liquidado', async ({ page }) => {
  await sesionEmpleador(page);
  await mockearApi(page, null, ['EMPLEADOR']);

  await page.goto('/liquidaciones');
  await expect(page.getByRole('heading', { name: 'Liquidaciones' })).toBeVisible();
  await expect(page.locator('.liquidaciones__lista .pago')).toHaveCount(1);

  // Estados separados: cobrado en el proveedor, pero retenido para la sucursal.
  await expect(page.locator('[data-case="payment-state"]')).toHaveText('Cobrado');
  await expect(page.locator('[data-case="settlement-state"]')).toHaveText('Retenido');
  await expect(page.getByText(/no significa que el dinero ya esté liquidado/i)).toBeVisible();
});
