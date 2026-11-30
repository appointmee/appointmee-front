# E2E de pagos centralizados (SCRUM-352 / US-PAGO-C10)

Especificación: `e2e/pagos-centralizados.spec.ts`. El backend no se inicia: todas las
respuestas HTTP se sirven con `page.route`, siguiendo el patrón de `critical-flows.spec.ts`.

| Escenario | Test | Resultado |
|---|---|---|
| Checkout centralizado | `checkout centralizado abre el init_point y muestra el resultado del turno` | ✅ `POST /pagos/{turnoId}` devuelve texto plano con el `init_point`, se stublea `window.open`, se persiste `appointmee.pago` y se navega a `/pago/resultado`. |
| Rechazo del checkout | `checkout rechazado por el backend muestra el error inline y no abre el init_point` | ✅ 409 → mensaje inline, sin apertura de URL externa. |
| Consulta del estado financiero | `consulta del estado financiero: cobro aprobado no implica dinero liquidado` | ✅ Contrato con `paymentState=CAPTURED` y `settlementState=HELD_POLICY` separados; la vista no afirma que el dinero esté liquidado. |

## Limitación documentada

No existe hoy una pantalla de liquidación del empleador (`SettlementState`, `PagoResponseDTO`):
pertenece a **SCRUM-357**, que sigue pendiente. Por eso la "consulta de liquidación" se
verifica en este E2E a nivel de contrato HTTP y de no-regresión del mensaje de resultado,
no sobre una UI inexistente. Cuando SCRUM-357 se implemente, este test debe ampliarse con
la vista real (`/pagos/mios`, `/pagos/{id}`, `/payout`, `/refund`).

## Ejecución

Los 3 tests pasaron con Firefox (Chromium no estaba instalado en el entorno):

```bash
npx playwright test e2e/pagos-centralizados.spec.ts --browser=firefox --reporter=list
# 3 passed

npm run e2e:install   # una vez, instala Chromium
npm run e2e           # con el navegador por defecto del config
npx ng build
```
