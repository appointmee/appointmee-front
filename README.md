# 🐝 AppointMee — Frontend

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7.8-B7178C?logo=reactivex&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-4-6E9F18?logo=vitest&logoColor=white)

**Encontrá servicios, reservá turnos y administrá tu negocio desde una sola plataforma.**

[Aplicación web](https://appointmee.duckdns.org) · [Repositorio backend](https://github.com/appointmee/appointmee-back)

------------------------------------------------------------------------

## 📌 Sobre el proyecto

AppointMee es una aplicación web de gestión de turnos que conecta
clientes con establecimientos de distintos rubros. Permite descubrir
sucursales y servicios, consultar la disponibilidad de profesionales,
reservar horarios y administrar la actividad de cada establecimiento.

Este repositorio contiene la interfaz desarrollada con Angular para el
Trabajo Final Integrador de la Tecnicatura Universitaria en Programación
de la UTN, Facultad Regional Mar del Plata.

------------------------------------------------------------------------

## 🚀 Funcionalidades principales

### Clientes y visitantes

- Búsqueda de sucursales por nombre y categoría, con filtros y
  paginación.
- Descubrimiento de establecimientos populares, nuevos y recomendados.
- Consulta de servicios, profesionales, galerías y reseñas.
- Mapa global de sucursales, ubicación compartida voluntariamente e
  indicaciones para llegar.
- Reserva, consulta y cancelación de turnos.
- Consulta de agenda personal e historial de reservas.
- Publicación de reseñas sobre turnos realizados.

### Empleados

- Consulta de sucursales y turnos asignados.
- Agenda diaria y filtros por estado.
- Finalización de turnos.
- Comunicación con clientes mediante el chat asociado a la reserva.

### Empleadores

- Creación, edición y baja de sucursales, servicios e imágenes.
- Gestión de empleados, invitaciones y asignaciones a servicios.
- Configuración de días laborables, horarios y cierres excepcionales.
- Agenda de la sucursal e historial de empleados desvinculados.
- Estadísticas de actividad, demanda y cancelaciones.

### Administradores

- Gestión de usuarios y sucursales mediante listados paginados.
- Aprobación y rechazo de solicitudes de empleador.
- Consulta de estadísticas globales.

### Funciones compartidas

Registro, verificación de cuenta, inicio de sesión, recuperación de
contraseña, edición del perfil, notificaciones en tiempo real y chat
flotante. Las rutas de la aplicación se protegen según la sesión y el
rol del usuario; las validaciones definitivas se realizan en el backend.

------------------------------------------------------------------------

## 📅 Flujo de reserva

1.  Explorar sucursales y seleccionar una.
2.  Elegir un servicio disponible.
3.  Seleccionar un profesional habilitado.
4.  Consultar las fechas y horarios disponibles.
5.  Iniciar sesión o completar la verificación requerida.
6.  Registrar la reserva y consultar su estado desde **Mis turnos**.

La disponibilidad y el estado de las reservas provienen del backend. El
frontend consume esos datos y no reemplaza las validaciones de negocio
del servidor.

------------------------------------------------------------------------

## 🛠️ Tecnologías

| Tecnología                         | Uso                                            |
|------------------------------------|------------------------------------------------|
| Angular 22.1                       | Aplicación SPA y componentes standalone.       |
| TypeScript 6                       | Tipado y lógica de la interfaz.                |
| Angular Signals y RxJS 7.8         | Estado reactivo y operaciones asíncronas.      |
| Angular Router, Forms y HttpClient | Navegación, formularios y comunicación HTTP.   |
| CSS y GSAP                         | Estilos, transiciones y animaciones.           |
| Apache ECharts / ngx-echarts       | Gráficos de estadísticas.                      |
| Google Maps JavaScript API         | Mapas y funcionalidades geográficas.           |
| Google Places API (New)            | Autocompletado y selección de direcciones.     |
| Google Maps Embed API              | Mapa e indicaciones en el detalle de sucursal. |
| STOMP.js                           | Comunicación mediante WebSocket.               |
| Vitest, jsdom y Playwright         | Pruebas unitarias y E2E.                       |
| npm, Docker y Nginx                | Instalación, construcción y publicación.       |

------------------------------------------------------------------------

## 🏗️ Estructura del proyecto

```text
appointmee-front/
├── docs/                  # Documentación técnica
├── e2e/                   # Pruebas de navegador
├── public/                # Recursos estáticos
├── scripts/               # Scripts auxiliares de build
├── src/
│   ├── app/
│   │   ├── components/    # Componentes y modales
│   │   ├── guards/        # Protección de rutas
│   │   ├── http/          # Manejo de errores HTTP
│   │   ├── interceptors/  # Autenticación y tokens
│   │   ├── models/        # Contratos TypeScript
│   │   ├── pages/         # Pantallas y flujos
│   │   ├── security/      # Utilidades de seguridad
│   │   ├── services/      # API, sesión e integraciones
│   │   ├── shared/        # Utilidades y UI compartida
│   │   ├── app.config.ts
│   │   └── app.routes.ts
│   ├── environments/      # Configuración por entorno
│   └── styles.css
├── angular.json
├── package.json
└── Dockerfile
```

La aplicación utiliza componentes standalone, rutas con carga diferida,
guards, interceptores HTTP y servicios para centralizar el acceso a la
API, la sesión, Google Maps/Places y la comunicación en tiempo real.

------------------------------------------------------------------------

## ⚙️ Instalación local

### 1. Requisitos

- Git.
- Node.js 22.x (versión indicada en `.nvmrc`).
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

Seguí las instrucciones del [repositorio backend](https://github.com/appointmee/appointmee-back). En desarrollo
local, la API debe estar disponible en `http://localhost:8080`.

### 4. Iniciar Angular

```bash
npm start
```

Abrí <http://localhost:4200>. El servidor de desarrollo recarga la
aplicación al detectar cambios.

------------------------------------------------------------------------

## 🗺️ Configuración de Google Maps

Google Maps se carga de forma diferida: no es necesario configurar una
API key para iniciar la aplicación ni para desarrollar las
funcionalidades que no dependen de mapas.

Para utilizar mapas, autocompletado de direcciones y mapas embebidos,
creá una API key de navegador en Google Cloud y habilitá las siguientes
APIs:

- **Maps JavaScript API**
- **Places API (New)**
- **Maps Embed API**

La clave se configura en un archivo local que no se versiona.

### Desarrollo local

Copiá el archivo de ejemplo:

**Linux / macOS:**

```bash
cp src/environments/environment.local.example.ts src/environments/environment.local.ts
```

**Windows (PowerShell):**

```powershell
Copy-Item src/environments/environment.local.example.ts src/environments/environment.local.ts
```

Editá `src/environments/environment.local.ts` y reemplazá el marcador
por tu API key:

```typescript
export const environment = {
  googleMaps: {
    apiKey: 'TU_API_KEY_DE_GOOGLE',
  },
};
```

Iniciá Angular con la configuración local que incluye Maps:

```bash
npm run start:maps
```

### Build de producción con Google Maps

Para generar una compilación optimizada que incluya la configuración
local de Maps, primero debe existir
`src/environments/environment.local.ts` con una API key válida. Luego
ejecutá:

```bash
npm run build:maps
```

El comando utiliza la configuración `production-local` de Angular y
genera el resultado en:

```text
dist/appointmee/browser/
```

Si necesitás generar el archivo local desde una variable de entorno
durante el despliegue, el repositorio incluye
`scripts/generar-environment-local.mjs`:

**Linux / macOS:**

```bash
GOOGLE_MAPS_API_KEY='TU_API_KEY_DE_GOOGLE' node scripts/generar-environment-local.mjs
npm run build:maps
```

**Windows (PowerShell):**

```powershell
$env:GOOGLE_MAPS_API_KEY = 'TU_API_KEY_DE_GOOGLE'
node scripts/generar-environment-local.mjs
npm run build:maps
```

> **Importante:** `environment.local.ts` está ignorado por Git y no debe
> subirse al repositorio. La API key se utiliza desde el navegador, por
> lo que debe restringirse en Google Cloud por sitios web (HTTP
> referrers) y por las APIs habilitadas. No guardes credenciales
> privadas del backend en el frontend.

Los comandos `npm start` y `npm run build` utilizan las configuraciones
estándar, cuyos archivos de entorno tienen la API key vacía. Para
habilitar Maps en esos escenarios, utilizá las variantes `start:maps` y
`build:maps`.

------------------------------------------------------------------------

## 🔗 Configuración de la API

La URL del backend se centraliza en
[backend-service.ts](src/app/services/backend-service.ts).

| Entorno                                      | URL base                             |
|----------------------------------------------|--------------------------------------|
| Desarrollo local (`localhost` o `127.0.0.1`) | `http://localhost:8080`              |
| Producción                                   | `https://appointmee.duckdns.org`     |

La aplicación utiliza esa URL para las solicitudes HTTP. El chat y las
notificaciones en tiempo real utilizan el endpoint WebSocket derivado de
la misma dirección.

La aplicación web publicada está disponible en
<https://appointmee.duckdns.org>. El despliegue productivo se encuentra
alojado en Google Cloud.

------------------------------------------------------------------------

## 🧪 Comandos y pruebas

| Comando                     | Descripción                                             |
|-----------------------------|---------------------------------------------------------|
| `npm start`                 | Servidor local en el puerto 4200, sin cargar Maps.      |
| `npm run start:maps`        | Servidor local con Google Maps/Places habilitado.       |
| `npm run build`             | Build de producción estándar, sin API key de Maps.      |
| `npm run build:maps`        | Build de producción con la configuración local de Maps. |
| `npm test -- --watch=false` | Ejecuta las pruebas unitarias con Vitest.               |
| `npm run e2e:install`       | Instala Chromium para Playwright.                       |
| `npm run e2e`               | Ejecuta las pruebas E2E.                                |

Para ejecutar las pruebas:

```bash
npm test -- --watch=false
npm run e2e:install
npm run e2e
```

Las pruebas unitarias cubren componentes y servicios. Las pruebas E2E
verifican flujos de navegación y funcionalidades principales utilizando
los escenarios preparados para testing; no sustituyen una validación de
todos los servicios externos en producción.

------------------------------------------------------------------------

## 📦 Despliegue

El frontend se publica como una aplicación Angular compilada. El
artefacto de producción se encuentra en `dist/appointmee/browser/` y
puede servirse mediante Nginx u otro servidor de contenido estático.

Para generar el build estándar:

```bash
npm run build
```

Para generar el build que incluye Google Maps:

```bash
npm run build:maps
```

En este último caso, prepará previamente
`src/environments/environment.local.ts` con la API key, o generalo
mediante `scripts/generar-environment-local.mjs` como se explica en la
sección de Google Maps.

El `Dockerfile` incluido ejecuta `npm run build` y sirve el resultado
mediante Nginx. Por defecto, esa imagen utiliza la compilación estándar
sin Maps. Si se necesita incluir Maps en una imagen Docker, el proceso
de construcción debe preparar el archivo de entorno local y ejecutar
`npm run build:maps`.

------------------------------------------------------------------------

## 📚 Documentación

- [Arquitectura del frontend](docs/arquitectura.md)
- [Contratos de API](docs/contratos-api.md)
- [Sistema de diseño](docs/design-system.md)

------------------------------------------------------------------------

## 👨‍💻 Equipo de desarrollo

- [Giovanni Morro Bai](https://github.com/giovannimb1)
- [Gonzalo Leonel López](https://github.com/gonnnza)

**Universidad Tecnológica Nacional — Facultad Regional Mar del Plata**

Tecnicatura Universitaria en Programación · Trabajo Final Integrador ·
2026
