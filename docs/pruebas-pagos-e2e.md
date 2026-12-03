# E2E de pagos centralizados (SCRUM-352 / US-PAGO-C10, US-PAGO-C08)

Especificación: `e2e/pagos-centralizados.spec.ts`. El backend no se inicia: todas las
respuestas HTTP se sirven con `page.route`, siguiendo el patrón de `critical-flows.spec.ts`.

| Escenario | Test | Resultado |
|---|---|---|
| Checkout centralizado | `checkout centralizado abre el init_point y muestra el resultado del turno` | ✅ `POST /pagos/{turnoId}` devuelve texto plano con el `init_point`, se stublea `window.open`, se persiste `appointmee.pago` y se navega a `/pago/resultado`. |
| Rechazo del checkout | `checkout rechazado por el backend muestra el error inline y no abre el init_point` | ✅ 409 → mensaje inline, sin apertura de URL externa. |
| Consulta de liquidación | `consulta de liquidación: cobro aprobado no implica dinero liquidado` | ✅ Vista real `/liquidaciones` (empleador): `paymentState=CAPTURED` → “Cobrado”, `settlementState=HELD_POLICY` → “Retenido”, sin afirmar que el dinero esté liquidado. |
| Resultado del pago | Parte del test de checkout centralizado | ✅ El titular es “Reserva confirmada” y debajo se muestran “Estado del cobro” y “Estado de la liquidación” como campos independientes. |

## Estados financieros en el front (US-PAGO-C08)

- `models/pago.ts` define `PagoDetalleDTO` con `paymentState` y `settlementState`, sin
  mezclarlos con `EstadoTurno` (`models/turno.ts`).
- `shared/estados-financieros.ts` centraliza etiquetas, variantes del sistema de diseño
  y la regla `dineroLiquidado()` (sólo `RELEASED`).
- `pagoService` expone `consultarEstado()`, `reintentarEstado()` (reintento manual de la
  lectura, idempotente) y `estadoPorTurno()` para correlacionar el checkout con el cobro.
- `resultado-pago` (reutilizado por `pago-resultado`) consulta en paralelo el turno y el
  pago: si el cobro está capturado pero la liquidación retenida, dice explícitamente que
  el dinero todavía no fue transferido. Nunca usa “pago aprobado” como sinónimo de
  “dinero liquidado”.
- `liquidaciones` (empleador/admin) agrupa los cobros por sucursal, muestra skeleton,
  vacío con reintento, error inline y sin conexión, y bloquea el doble clic tanto en la
  recarga del listado como en la consulta/liquidación por pago. Todo cambio se anuncia
  con `role="status"`/`aria-live="polite"`.

La CSP no se modificó: el checkout sigue abriendo el `init_point` devuelto por el
backend con `window.open` desde `pago-turno`, sin nuevas directivas ni dominios.

## Pantalla de liquidación

La vista `/liquidaciones` (modelo `models/pago.ts`, servicio `pagoService.listarMios()` y
ruta con guard de rol) muestra `paymentState` y `settlementState` como columnas separadas,
agrupadas por sucursal. Es la superficie de consulta financiera del empleador; la
gestión completa de pagos sigue siendo alcance de SCRUM-357.

## Cobertura unitaria

```bash
npx ng test --watch=false --include='src/app/pages/liquidaciones/liquidaciones.spec.ts'
npx ng test --watch=false --include='src/app/pages/resultado-pago/resultado-pago.spec.ts'
npx ng test --watch=false --include='src/app/services/pago-service.spec.ts'
npx ng test --watch=false --include='src/app/shared/estados-financieros.spec.ts'
```

Los casos nuevos cubren: estados separados, ausencia de “liquidado” cuando el dinero
está retenido, error inline y sin conexión, reintento manual, bloqueo de doble clic,
agrupación por sucursal, anuncios `aria-live` y el `init_point` como texto plano.

## Ejecución

Los 3 tests pasaron con Firefox (Chromium no estaba instalado en el entorno):

```bash
npx playwright test e2e/pagos-centralizados.spec.ts --browser=firefox --reporter=list
# 3 passed

npm run e2e:install   # una vez, instala Chromium
npm run e2e           # con el navegador por defecto del config
npx ng build
```
