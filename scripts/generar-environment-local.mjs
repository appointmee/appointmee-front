#!/usr/bin/env node
/**
 * Genera src/environments/environment.local.ts a partir de la variable de
 * entorno GOOGLE_MAPS_API_KEY.
 *
 * Se usa en CI/despliegue (Vercel) porque environment.local.ts está ignorado
 * por Git y contiene la clave real. En local se puede seguir usando el archivo
 * generado a mano.
 *
 * Uso:
 *   GOOGLE_MAPS_API_KEY=... node scripts/generar-environment-local.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destino = resolve(raiz, 'src/environments/environment.local.ts');
const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();

if (!apiKey) {
  console.error(
    'Falta la variable GOOGLE_MAPS_API_KEY. Definila en Vercel (Project Settings → Environment Variables) o en el entorno antes de compilar.',
  );
  process.exit(1);
}

const contenido = `/**
 * Archivo generado automáticamente por scripts/generar-environment-local.mjs.
 * No versionar: contiene la API key real.
 */
export const environment = {
  googleMaps: {
    apiKey: ${JSON.stringify(apiKey)},
  },
};
`;

mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, contenido, 'utf8');
console.log(`Generado ${destino}`);
