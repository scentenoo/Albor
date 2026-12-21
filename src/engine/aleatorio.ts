// Generador aleatorio con semilla (mulberry32), puro. Cumple `ApiAleatorio` de types.ts.
// El estado del generador es un entero sin signo de 32 bits que vive en EstadoJuego.rng.
// Cada sorteo devuelve { valor, rng } con el rng NUEVO; quien llama lo guarda y lo pasa al
// siguiente sorteo (en Python sería como devolver una tupla (valor, rng) en vez de usar
// random.random(), que esconde el estado dentro del módulo).
import type { EstadoAleatorio, Sorteo } from './types.ts';

/** Paso de mulberry32 (constante del algoritmo publicado, no es un número de reglas). */
const INCREMENTO = 0x6d2b79f5;
const DOS_A_LA_32 = 4294967296;

export function rngDesdeSemilla(semilla: number): EstadoAleatorio {
  if (!Number.isFinite(semilla)) throw new Error(`Semilla inválida: ${semilla}.`);
  // `>>> 0` convierte a entero sin signo de 32 bits (como `semilla % 2**32` en Python).
  return Math.trunc(semilla) >>> 0;
}

export function aleatorio(rng: EstadoAleatorio): Sorteo {
  // El nuevo estado es el anterior + INCREMENTO (mod 2^32); el valor sale de "mezclar" sus bits.
  const nuevo = (rng + INCREMENTO) >>> 0;
  let t = nuevo;
  // Math.imul = multiplicación entera de 32 bits (en JS los números son float64; esto evita
  // perder precisión). `^` es XOR y `>>>` corrimiento sin signo, igual que en Python con máscara.
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const valor = ((t ^ (t >>> 14)) >>> 0) / DOS_A_LA_32;
  return { valor, rng: nuevo };
}

export function enteroAleatorio(rng: EstadoAleatorio, min: number, max: number): Sorteo {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
    throw new Error(`Rango de sorteo inválido: [${min}, ${max}].`);
  }
  const s = aleatorio(rng);
  return { valor: min + Math.floor(s.valor * (max - min + 1)), rng: s.rng };
}
