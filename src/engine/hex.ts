// Geometría hexagonal pura (coordenadas axiales {q, r}). Cumple `ApiHex` de types.ts.
// Ninguna función guarda nada ni toca el estado: reciben valores y devuelven valores nuevos.
// Mapa rectangular "odd-r": fila = r, columna = q + floor(r/2), índice = fila*ancho + columna.
//
// Viniendo de Python: `export function f(...)` ≈ una función de módulo que otros importan con
// `import { f } from './hex.ts'`. `import type` trae solo tipos (desaparece al correr).
import type { DimensionesMapa, Hex, Punto2D } from './types.ts';

/** Direcciones en el orden del contrato: E, NE, NO, O, SO, SE. `as const` = tupla fija de solo lectura. */
const DIRECCIONES = [
  { q: 1, r: 0 }, // E
  { q: 1, r: -1 }, // NE
  { q: 0, r: -1 }, // NO
  { q: -1, r: 0 }, // O
  { q: -1, r: 1 }, // SO
  { q: 0, r: 1 }, // SE
] as const;

function sumar(a: Hex, b: Hex): Hex {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function vecinos(h: Hex): Hex[] {
  return DIRECCIONES.map((d) => sumar(h, d));
}

export function vecinosEnMapa(dim: DimensionesMapa, h: Hex): Hex[] {
  return vecinos(h).filter((v) => dentroDelMapa(dim, v));
}

export function distancia(a: Hex, b: Hex): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  // s = -q - r, así que ds = -(dq + dr).
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function anillo(centro: Hex, radio: number): Hex[] {
  if (radio <= 0) return [{ q: centro.q, r: centro.r }];
  // Esquina de partida: centro + radio·SO = (q - radio, r + radio). Se escribe con resta y suma
  // (no con radio * -1) para no producir -0, que JSON guarda como 0 y rompería comparaciones.
  let actual: Hex = { q: centro.q - radio, r: centro.r + radio };
  const salida: Hex[] = [];
  for (const d of DIRECCIONES) {
    for (let paso = 0; paso < radio; paso++) {
      salida.push(actual);
      actual = sumar(actual, d);
    }
  }
  return salida;
}

export function hexesEnRadio(centro: Hex, radio: number): Hex[] {
  const salida: Hex[] = [];
  for (let k = 0; k <= radio; k++) salida.push(...anillo(centro, k));
  return salida;
}

export function igualHex(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

/** Columna odd-r de una casilla (puede caer fuera del mapa). */
function columna(h: Hex): number {
  return h.q + Math.floor(h.r / 2);
}

export function dentroDelMapa(dim: DimensionesMapa, h: Hex): boolean {
  const col = columna(h);
  return h.r >= 0 && h.r < dim.alto && col >= 0 && col < dim.ancho;
}

export function indiceDeHex(dim: DimensionesMapa, h: Hex): number | null {
  if (!Number.isInteger(h.q) || !Number.isInteger(h.r) || !dentroDelMapa(dim, h)) return null;
  return h.r * dim.ancho + columna(h);
}

export function hexDeIndice(dim: DimensionesMapa, indice: number): Hex {
  if (!Number.isInteger(indice) || indice < 0 || indice >= dim.ancho * dim.alto) {
    throw new Error(`Índice de casilla fuera del mapa: ${indice} (mapa de ${dim.ancho}×${dim.alto}).`);
  }
  const r = Math.floor(indice / dim.ancho);
  const col = indice % dim.ancho;
  return { q: col - Math.floor(r / 2), r };
}

const RAIZ_3 = Math.sqrt(3);

export function hexAPixel(h: Hex, tamano: number): Punto2D {
  return { x: tamano * RAIZ_3 * (h.q + h.r / 2), y: tamano * 1.5 * h.r };
}

/** Convierte -0 en 0 (en JS, -0 + 0 da 0). JSON guarda -0 como 0 y Object.is(-0, 0) es false. */
function sinMenosCero(n: number): number {
  return n + 0;
}

/**
 * Inversa de hexAPixel: qué casilla contiene el punto `p` (no revisa si está dentro del mapa).
 *
 * Redondeo cúbico: un hex axial (q, r) también se escribe como cubo (q, r, s) con q + r + s = 0.
 * El punto da q, r, s con decimales; si redondeamos cada una por separado (como round() de Python)
 * a veces ya no suman 0. Arreglo: la coordenada que más cambió al redondear es la menos confiable,
 * así que se recalcula a partir de las otras dos. Eso da siempre la casilla más cercana.
 * Math.round de JS redondea los .5 hacia arriba (Python redondea al par), y es fijo: el mismo
 * punto en un borde da siempre la misma casilla. Los empates entre diferencias usan un orden fijo.
 */
export function pixelAHex(p: Punto2D, tamano: number): Hex {
  const qf = ((RAIZ_3 / 3) * p.x - p.y / 3) / tamano;
  const rf = ((2 / 3) * p.y) / tamano;
  const sf = -qf - rf;

  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);

  if (dq > dr && dq > ds) {
    q = -r - s;
  } else if (dr > ds) {
    r = -q - s;
  }
  // Si s fue la que más cambió no hace falta nada: Hex solo guarda q y r.

  return { q: sinMenosCero(q), r: sinMenosCero(r) };
}
