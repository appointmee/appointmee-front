# 🐝 AppointMee — Frontend

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white) ![RxJS](https://img.shields.io/badge/RxJS-7.8-B7178C?logo=reactivex&logoColor=white) ![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

**Encontrá servicios, reservá turnos y administrá tu negocio desde una sola plataforma.**

[Aplicación web](https://appointmee-front-production.up.railway.app) · [Repositorio backend](https://github.com/appointmee/appointmee-back)

---

## 📌 Sobre el proyecto

AppointMee es una aplicación web de gestión de turnos que conecta clientes con establecimientos de distintos rubros. Facilita la búsqueda de servicios y profesionales, la reserva de horarios y la administración de sucursales.

Este repositorio contiene la interfaz desarrollada con Angular para el Trabajo Final Integrador de la Tecnicatura Universitaria en Programación de la UTN, Facultad Regional Mar del Plata.

---

## 🚀 Funcionalidades principales

### Clientes y visitantes

- Búsqueda de sucursales por nombre y categoría, con filtros y paginación.
- Descubrimiento de establecimientos populares, nuevos y recomendados.
- Detalle de servicios, profesionales, galerías y reseñas.
- Mapa de sucursales, geolocalización voluntaria e indicaciones para llegar.
- Reserva de turnos, pago online o presencial y consulta de agenda personal.
- Cancelación de turnos y reseñas de servicios realizados.

### Empleados

- Consulta de sucursales y turnos asignados.
- Agenda diaria, filtros por estado y finalización de turnos.
- Comunicación con clientes a través del chat asociado a la reserva.

### Empleadores

- Creación, edición y baja de sucursales, servicios e imágenes.
- Gestión de empleados e invitaciones, asignación de servicios y días laborables.
- Configuración de horarios, cierres excepcionales y pago presencial.
- Agenda de la sucursal con historial de empleados actuales y desvinculados.
- Gráficos de demanda, turnos y cancelaciones.

### Administradores

- Gestión de usuarios y sucursales mediante listados paginados.
- Aprobación y rechazo de solicitudes de empleador.
- Estadísticas globales del sistema.

### Funciones compartidas

Registro, verificación de email, inicio de sesión, recuperación de contraseña, edición del perfil, notificaciones en tiempo real y chat flotante. La interfaz protege sus rutas según la sesión y los roles del usuario.

---

## 📅 Flujo de reserva

1. Explorar sucursales y seleccionar un servicio.
2. Elegir un profesional habilitado.
3. Seleccionar una fecha y un horario disponible.
4. Iniciar sesión o verificar la cuenta cuando corresponda.
5. Registrar el turno y elegir Mercado Pago o pago presencial (si está habilitado).
6. Consultar el resultado y acceder a **Mis turnos**.

La disponibilidad y el estado del turno provienen del backend. El frontend no calcula horarios libres ni confirma pagos por su cuenta.

---

## 🛠️ Tecnologías

| Tecnología | Uso |
| --- | --- |
| Angular 22.1 | SPA y componentes standalone. |
| TypeScript 6 | Tipado y lógica de la aplicación. |
| Angular Signals y RxJS 7.8 | Estado reactivo y operaciones asíncronas. |
| Angular Router, Forms y HttpClient | Navegación, formularios y API REST. |
| CSS y GSAP | Estilos y animaciones. |
| Apache ECharts / ngx-echarts | Gráficos de estadísticas. |
| Google Maps y Places | Mapas y búsqueda de direcciones. |
| STOMP.js | Comunicación mediante WebSocket. |
| Vitest, jsdom y Playwright | Pruebas unitarias y E2E. |
| npm, Docker y Nginx | Construcción y despliegue. |

---

## 🏗️ Estructura del proyecto

```text
appointmee-front/
├── docs/                 # Documentación técnica
├── e2e/                  # Pruebas de navegador
├── public/               # Recursos estáticos
├── src/
│   ├── app/
│   │   ├── components/   # Componentes y modales
│   │   ├── guards/       # Protección de rutas
│   │   ├── http/         # Manejo de errores HTTP
│   │   ├── interceptors/ # Autenticación y tokens
│   │   ├── models/       # Contratos TypeScript
│   │   ├── pages/        # Pantallas y flujos
│   │   ├── security/     # Utilidades de seguridad
│   │   ├── services/     # API y estado de sesión
│   │   ├── shared/       # Utilidades y UI compartida
│   │   ├── app.config.ts
│   │   └── app.routes.ts
│   ├── environments/     # Configuración por entorno
│   └── styles.css
├── angular.json
├── package.json
└── Dockerfile
```

Se utilizan rutas con carga diferida, componentes standalone, interceptores HTTP, renovación de tokens y guards de autenticación. Las reglas de negocio y los permisos definitivos se validan en el backend.

---

## ⚙️ Instalación local

### 1. Requisitos

- Git.
- Node.js **22.23.4** (versión indicada en `.nvmrc`).
- npm 11 (el proyecto declara `npm@11.17.0`).
- Backend de AppointMee en ejecución.

### 2. Clonar e instalar dependencias

```bash
git clone https://github.com/appointmee/appointmee-front.git
cd appointmee-front
npm ci
```

Si utilizás nvm, ejecutá `nvm use` antes de instalar las dependencias.

### 3. Iniciar el backend

Seguí las instrucciones del [repositorio backend](https://github.com/appointmee/appointmee-back) para configurar Java, PostgreSQL y los servicios externos. La API local debe estar disponible en `http://localhost:8080`.

### 4. Iniciar Angular

```bash
npm start
```

Abrí [http://localhost:4200](http://localhost:4200). La aplicación se recarga automáticamente al modificar el código.

### 5. Habilitar Google Maps (opcional)

Para utilizar mapas y autocompletado de direcciones, generá una API key de navegador en Google Cloud y habilitá:

- Maps JavaScript API.
- Places API (New).
- Maps Embed API.

Copiá la configuración de ejemplo:

**Linux / macOS:**

```bash
cp src/environments/environment.local.example.ts src/environments/environment.local.ts
```

**Windows (PowerShell):**

```powershell
Copy-Item src/environments/environment.local.example.ts src/environments/environment.local.ts
```

Editá `src/environments/environment.local.ts` y reemplazá el marcador por tu clave:

```typescript
export const environment = {
  googleMaps: {
    apiKey: 'TU_API_KEY_DE_GOOGLE',
  },
};
```

Iniciá el servidor con:

```bash
npm run start:maps
```

> **Importante:** el archivo local está ignorado por Git. La clave de Google Maps queda visible en el navegador, por lo que debe restringirse por API y referrer HTTP en Google Cloud. Sin una clave válida, los mapas y los flujos de selección de direcciones estarán limitados.

---

## 🔗 Configuración de la API

La URL de la API se define en [backend-service.ts](src/app/services/backend-service.ts).

| Entorno | Dirección |
| --- | --- |
| Desarrollo (`localhost` o `127.0.0.1`) | `http://localhost:8080` |
| Despliegue (otros hostnames) | `https://appointmee-back-yvem.vercel.app` |

El chat y las notificaciones se conectan a `/ws` mediante WebSocket/STOMP. Si cambia el dominio, revisá la URL del servicio, las políticas CSP y los orígenes permitidos en el backend.

Las credenciales privadas de PostgreSQL, Mercado Pago, Cloudinary y Resend pertenecen al backend, nunca al frontend.

---

## 🧪 Comandos y pruebas

| Comando | Descripción |
| --- | --- |
| `npm start` | Servidor local en el puerto 4200. |
| `npm run start:maps` | Desarrollo con Google Maps. |
| `npm run build` | Build de producción. |
| `npm run build:maps` | Build con Google Maps configurado. |
| `npm run build:vercel` | Build para Vercel: genera `environment.local.ts` desde `GOOGLE_MAPS_API_KEY`. |
| `npm test -- --watch=false` | Pruebas unitarias con Vitest. |
| `npm run e2e:install` | Instalación de Chromium. |
| `npm run e2e` | Pruebas E2E con Playwright. |

Para ejecutar las pruebas:

```bash
npm test -- --watch=false
npm run e2e:install
npm run e2e
```

Las pruebas cubren componentes, servicios, autenticación, navegación, búsqueda y pago. Los escenarios E2E críticos simulan respuestas de la API, por lo que no requieren servicios externos reales ni los validan de punta a punta.

---

## 📦 Despliegue

```bash
npm run build
```

El resultado se genera en `dist/appointmee/browser/`. Para incluir Google Maps, prepará `environment.local.ts` y ejecutá `npm run build:maps` en el pipeline.

### Vercel

El repositorio está preparado para Vercel (`vercel.json`): instalación con `npm ci`, build con `npm run build:vercel` y salida estática en `dist/appointmee/browser`, con rewrite a `index.html` para las rutas de Angular.

1. Importá el repositorio en Vercel.
2. En **Project Settings → Environment Variables**, agregá `GOOGLE_MAPS_API_KEY` para Production y Preview.
3. Desplegá. El build genera `src/environments/environment.local.ts` desde esa variable y compila con `production-local`.

La API se resuelve en `src/app/services/backend-service.ts`; fuera de localhost apunta a `https://appointmee-back-yvem.vercel.app`, por lo que el backend debe permitir CORS desde el dominio de Vercel y sus previews. Revisá la [documentación de infraestructura](docs/infraestructura.md) y la [integración de Google Maps](docs/google-maps.md).

### Docker

```bash
docker build -t appointmee-front .
docker run --rm -p 8081:80 appointmee-front
```

El Dockerfile compila con Node.js y sirve la aplicación con Nginx. Para usar la API local desde `http://localhost:8081`, agregá ese origen a la configuración CORS y WebSocket del backend. El Dockerfile estándar compila sin la clave local de Maps.

El repositorio también incluye `vercel.json` con reescrituras SPA y cabeceras de seguridad. Si utilizás ese despliegue, revisá la política `geolocation=()` antes de habilitar la función de compartir ubicación, además de CSP y HTTPS/WSS.

---

## 📚 Documentación

- [Índice de documentación](docs/README.md)
- [Arquitectura y rutas](docs/arquitectura.md)
- [Contratos de API](docs/contratos-api.md)
- [Google Maps](docs/google-maps.md)
- [Sistema de diseño](docs/design-system.md)
- [Seguridad](docs/security.md)

Estos documentos incluyen etapas anteriores; ante diferencias, prevalece el código vigente.

---

## 👨‍💻 Equipo de desarrollo

- [Giovanni Morro Bai](https://github.com/giovannimb1)
- [Gonzalo Leonel López](https://github.com/gonnnza)

**Universidad Tecnológica Nacional — Facultad Regional Mar del Plata**

Tecnicatura Universitaria en Programación · Trabajo Final Integrador · 2026
