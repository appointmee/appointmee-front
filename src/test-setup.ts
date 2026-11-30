/**
 * Global test setup.
 *
 * The Angular Vitest builder runs tests in jsdom without an origin, so the
 * browser `Storage` globals are not available. Several suites exercise code
 * that reads/writes `localStorage` and `sessionStorage` directly, so we install
 * a small in-memory implementation when the globals are missing.
 */

class MemoryStorage implements Storage {
  private readonly datos = new Map<string, string>();

  get length(): number {
    return this.datos.size;
  }

  clear(): void {
    this.datos.clear();
  }

  getItem(key: string): string | null {
    return this.datos.has(key) ? this.datos.get(key)! : null;
  }

  key(index: number): string | null {
    return [...this.datos.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.datos.delete(key);
  }

  setItem(key: string, value: string): void {
    this.datos.set(String(key), String(value));
  }

  [name: string]: unknown;
}

function ensureStorage(nombre: 'localStorage' | 'sessionStorage'): void {
  let existente: Storage | undefined;
  try {
    existente = globalThis[nombre] ?? undefined;
  } catch {
    // jsdom throws a SecurityError when the document has no origin.
  }

  if (existente) return;

  const almacen = new MemoryStorage();
  Object.defineProperty(globalThis, nombre, {
    configurable: true,
    enumerable: true,
    writable: true,
    value: almacen,
  });

  // In jsdom `globalThis` is a proxy over `window`; make sure both point to
  // the same instance for code that reads the storage from `window`.
  if (typeof window !== 'undefined' && window !== globalThis) {
    Object.defineProperty(window, nombre, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: almacen,
    });
  }
}

ensureStorage('localStorage');
ensureStorage('sessionStorage');
