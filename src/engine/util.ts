// Utilidades pequeñas que comparten todos los archivos del motor (sin reglas del juego).
import type { DatosJuego, EstadoJuego, Hex, IdMundo, Lugar, SoloLectura } from './types.ts';

/** Los datos tal como los recibe el motor (de solo lectura). */
export type Datos = SoloLectura<DatosJuego>;
/** Estado de solo lectura: lo que reciben las funciones que solo miran. */
export type Estado = SoloLectura<EstadoJuego>;

export const MUNDO_ORIGEN: IdMundo = 'origen';

/**
 * Redondeo del contrato: floor(x + 0.5). Ojo viniendo de Python: round(2.5) da 2 en Python
 * (redondeo "del banquero"); aquí da 3. `+ 0` evita devolver -0 (que JSON escribe como 0).
 */
export function redondear(x: number): number {
  return Math.floor(x + 0.5) + 0;
}

/** `Object.hasOwn` en un Record: evita que "constructor" o "toString" cuenten como ids. */
export function tiene(obj: object, clave: unknown): clave is string {
  return typeof clave === 'string' && Object.hasOwn(obj, clave);
}

/** Parte numérica de un id ("c12" → 12). */
export function numeroDeId(id: string): number {
  const n = Number(id.replace(/^\D+/, ''));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Claves de un Record de estado ordenadas por la parte numérica del id ("u2" antes que "u10").
 * No se usa el orden de Object.keys para decidir reglas (invariante 6).
 */
export function idsOrdenados(obj: object): string[] {
  return Object.keys(obj).sort((a, b) => numeroDeId(a) - numeroDeId(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/** Claves de un Record de datos en orden alfabético simple (igual en Node y Safari). */
export function clavesAlfabeticas(obj: object): string[] {
  return Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** true si `h` parece un Hex de verdad (dos enteros). Las acciones llegan de afuera: se revisan. */
export function esHex(h: unknown): h is Hex {
  if (typeof h !== 'object' || h === null) return false;
  const { q, r } = h as { q?: unknown; r?: unknown };
  return Number.isInteger(q) && Number.isInteger(r);
}

export function esLugar(l: unknown): l is Lugar {
  if (typeof l !== 'object' || l === null) return false;
  const { mundo, hex } = l as { mundo?: unknown; hex?: unknown };
  return typeof mundo === 'string' && esHex(hex);
}

/** Copia nueva de un hex (que el estado nunca comparta objetos con la acción que llegó). */
export function copiaHex(h: Hex): Hex {
  return { q: h.q + 0, r: h.r + 0 };
}

export function lugar(mundo: IdMundo, h: Hex): Lugar {
  return { mundo, hex: copiaHex(h) };
}

/**
 * Copia profunda y modificable del estado. structuredClone ≈ copy.deepcopy de Python.
 * El `as` le dice a TypeScript "esta copia sí se puede modificar": es verdad, porque es nueva.
 */
export function clonar(estado: Estado): EstadoJuego {
  return structuredClone(estado) as EstadoJuego;
}
