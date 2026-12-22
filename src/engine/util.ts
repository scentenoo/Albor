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
  // El número de cada id se calcula UNA vez (antes se repetía la expresión regular en cada comparación).
  // Mismo criterio de orden que antes: número y, si empata, el texto.
  const pares = Object.keys(obj).map((id) => ({ id, n: numeroDeId(id) }));
  pares.sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return pares.map((p) => p.id);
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

/**
 * Copia para aplicarAccion (etapa 5, rendimiento): igual de modificable que `clonar` en todo lo que
 * las reglas cambian, pero sin copiar en profundidad las dos partes grandes (≈ 85 % del tiempo de
 * structuredClone en un mediano avanzado):
 * - Mundos: objeto nuevo por mundo, arreglo `casillas` nuevo con CADA casilla copiada por encima
 *   (`{ ...c }`, como `dict(c)` en Python) y cada arreglo de niebla copiado con `slice()`. Lo de
 *   adentro de una casilla (`hex`, `vestigio`, `asentamiento`) se comparte con el estado de entrada:
 *   las reglas nunca lo cambian por dentro, solo lo reemplazan (`cas.vestigio = null`).
 * - Crónica: arreglos `turnos` e `hitos` nuevos (se les agrega al final), con sus elementos
 *   compartidos: un registro o hito ya escrito no se vuelve a tocar.
 * Todo lo demás (jugadores, ciudades, unidades, diplomacia, …) se copia en profundidad como antes.
 * Compartir es seguro porque nadie modifica un estado ya devuelto (son SoloLectura); la prueba
 * `comprobarCopiaLigera` (copia-ligera.ts) congela cada estado y compara contra `clonar`.
 */
export function clonarParaAccion(estado: Estado): EstadoJuego {
  // Desestructurar con "...resto" ≈ sacar dos claves de un dict y quedarse con lo demás.
  const { mundos, cronica, ...resto } = estado;
  const e = structuredClone(resto) as Omit<EstadoJuego, 'mundos' | 'cronica'>;
  const mundosCopia: EstadoJuego['mundos'] = {};
  for (const id of Object.keys(mundos)) {
    const m = mundos[id]!;
    const niebla: EstadoJuego['mundos'][string]['niebla'] = {};
    for (const j of Object.keys(m.niebla)) niebla[j] = m.niebla[j]!.slice();
    // Los `as` quitan el "readonly" de lo compartido; ver arriba por qué no se modifica.
    mundosCopia[id] = { ...m, casillas: m.casillas.map((c) => ({ ...c })), niebla } as EstadoJuego['mundos'][string];
  }
  const cronicaCopia = { ...cronica, turnos: cronica.turnos.slice(), hitos: cronica.hitos.slice() } as EstadoJuego['cronica'];
  // `{ ...estado, ...e }` conserva el orden de las claves de la entrada (así el JSON sale igual que con
  // `clonar`); luego se pisan las dos partes grandes, que siguen en su lugar.
  return { ...estado, ...e, mundos: mundosCopia, cronica: cronicaCopia } as EstadoJuego;
}
