# E2E de pagos centralizados (SCRUM-352 / US-PAGO-C10)

Especificación: `e2e/pagos-centralizados.spec.ts`. El backend no se inicia: todas las
respuestas HTTP se sirven con `page.route`, siguiendo el patrón de `critical-flows.spec.ts`.

| Escenario | Test | Resultado |
|---|---|---|
| Checkout centralizado | `checkout centralizado abre el init_point y muestra el resultado del turno` | ✅ `POST /pagos/{turnoId}` devuelve texto plano con el `init_point`, se stublea `window.open`, se persiste `appointmee.pago` y se navega a `/pago/resultado`. |
| Rechazo del checkout | `checkout rechazado por el backend muestra el error inline y no abre el init_point` | ✅ 409 → mensaje inline, sin apertura de URL externa. |
| Consulta de liquidación | `consulta de liquidación: cobro aprobado no implica dinero liquidado` | ✅ Vista real `/liquidaciones` (empleador): `paymentState=CAPTURED` → “Cobrado”, `settlementState=HELD_POLICY` → “Retenido”, sin afirmar que el dinero esté liquidado. |

## Pantalla de liquidación

La vista `/liquidaciones` (modelo `models/pago.ts`, servicio `pagoService.listarMios()` y
ruta con guard de rol) muestra `paymentState` y `settlementState` como columnas separadas.
Es la superficie mínima necesaria para el E2E de consulta de liquidación; la gestión
completa de pagos sigue siendo alcance de SCRUM-357.

## Ejecución

Los 3 tests pasaron con Firefox (Chromium no estaba instalado en el entorno):

```bash
npx playwright test e2e/pagos-centralizados.spec.ts --browser=firefox --reporter=list
# 3 passed

npm run e2e:install   # una vez, instala Chromium
npm run e2e           # con el navegador por defecto del config
npx ng build
```
