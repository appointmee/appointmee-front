# Infraestructura y operación

## Lo comprobable en este checkout

| Área | Configuración encontrada | Implicación para frontend |
|---|---|---|
| Build | Angular CLI 22, builder `@angular/build:application` | Salida estática SPA |
| Runtime local | `npm start` ejecuta `ng serve --host localhost --port 4200` | Desarrollo local en `http://localhost:4200` |
| API | `http://localhost:8080` en local; `https://appointmee-back-yvem.vercel.app` en otros hosts | Requiere CORS habilitado para el host del frontend |
| Hosting | `vercel.json` reescribe cualquier ruta a `/index.html` | Habilita deep links de Angular Router |
| Assets | `public/` se copia al build; fuentes Geist y logo | Assets estáticos del cliente |
| CI/CD, backend, datos | No hay workflows, Dockerfile, compose, Terraform, Helm, manifiestos de cloud ni migraciones en este checkout | Topología, escalado, secretos y persistencia no pueden documentarse aquí |

## Despliegue frontend

El hosting es estático en Vercel (`vercel.json`):

- `installCommand`: `npm ci`.
- `buildCommand`: `npm run build:vercel`, que genera `src/environments/environment.local.ts` desde la variable `GOOGLE_MAPS_API_KEY` y compila con la configuración `production-local`.
- `outputDirectory`: `dist/appointmee/browser` (builder `@angular/build:application`).
- `rewrites`: cualquier ruta a `/index.html` para los deep links de Angular Router.
- `headers`: CSP, `nosniff`, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy`.

La variable `GOOGLE_MAPS_API_KEY` se define en Vercel (Project Settings → Environment Variables) para Production y Preview. Es una clave pública por naturaleza (viaja al navegador), así que debe restringirse en Google Cloud por referrers HTTP y por APIs.

La URL del API está centralizada en `src/app/services/backend-service.ts` (`https://appointmee-back-yvem.vercel.app` fuera de localhost). El backend debe permitir CORS desde el dominio de Vercel y sus previews, y `wss://` para el canal en tiempo real. `vercel.json` no hace proxy a la API.

## Topología lógica esperada

```text
Navegador
  ├── archivos estáticos SPA (hosting; Vercel rewrite observado)
  └── HTTPS JSON ──> API backend (origen, infraestructura y dependencias no presentes)
```

No inferir base de datos, colas, proveedor de correo, almacenamiento de fotos, proveedor de identidad, balanceadores ni servicios cloud: el frontend solo expone indicios de email, tokens e imágenes en DTOs.

## Lista necesaria para completar infraestructura

- Inventario del backend y diagrama de despliegue (servicios, redes, ingress, puertos y dependencias).
- Ambientes, dominios, DNS, TLS/renovación de certificados, CORS y política CSP.
- Provisionamiento como código y configuración reproducible; Docker/compose para desarrollo si aplica.
- CI/CD: build, lint/verificación, pruebas, artefactos, previews y reglas de promoción/rollback.
- Configuración de frontend por ambiente, sin secretos en bundle; gestión de secretos de backend.
- Logs estructurados, métricas, trazas, alertas, IDs de correlación y políticas de retención.
- Backups/restauración y recuperación ante desastres para cualquier almacenamiento persistente del backend.
- Límites de tasa y protección contra abuso, especialmente login, recuperación y verificación por código.
- SLO, health/readiness checks, estrategia de mantenimiento y proceso de incidentes.
- Política de seguridad de dependencias, actualizaciones, análisis de artefactos y respuesta a vulnerabilidades.
