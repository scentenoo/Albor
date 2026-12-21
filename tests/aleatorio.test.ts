// Generador aleatorio con semilla (src/engine/aleatorio.ts, mulberry32) contra ApiAleatorio.
// El rng es un número que se pasa de mano en mano: cada sorteo devuelve { valor, rng nuevo }.
import { describe, expect, it } from 'vitest';
import * as aleatorioMod from '../src/engine/aleatorio.ts';
import type { ApiAleatorio, EstadoAleatorio } from '../src/engine/types.ts';

// Si aleatorio.ts no calza con el contrato, `npx tsc --noEmit` falla aquí.
const revisar: ApiAleatorio = aleatorioMod;
const { rngDesdeSemilla, aleatorio, enteroAleatorio } = revisar;

/** Saca `n` valores seguidos con `aleatorio` (como una lista por comprensión que arrastra el rng). */
function secuencia(semilla: number, n: number): number[] {
  let rng = rngDesdeSemilla(semilla);
  const salida: number[] = [];
  for (let k = 0; k < n; k++) {
    const s = aleatorio(rng);
    salida.push(s.valor);
    rng = s.rng;
  }
  return salida;
}

/** n enteros en [min, max] seguidos. */
function enteros(semilla: number, n: number, min: number, max: number): number[] {
  let rng = rngDesdeSemilla(semilla);
  const salida: number[] = [];
  for (let k = 0; k < n; k++) {
    const s = enteroAleatorio(rng, min, max);
    salida.push(s.valor);
    rng = s.rng;
  }
  return salida;
}

/** Estadístico chi-cuadrado de Pearson: Σ (observado − esperado)² / esperado. */
function chiCuadrado(conteos: number[], esperado: number): number {
  return conteos.reduce((suma, o) => suma + (o - esperado) ** 2 / esperado, 0);
}

describe('rngDesdeSemilla', () => {
  it('da un entero sin signo de 32 bits, igual para la misma semilla', () => {
    for (const semilla of [0, 1, 42, 4294967295]) {
      const rng = rngDesdeSemilla(semilla);
      expect(Number.isInteger(rng)).toBe(true);
      expect(rng).toBeGreaterThanOrEqual(0);
      expect(rng).toBeLessThan(2 ** 32);
      expect(rngDesdeSemilla(semilla)).toBe(rng);
    }
  });
});

describe('aleatorio', () => {
  it('misma semilla = misma secuencia; otra semilla = otra secuencia', () => {
    expect(secuencia(42, 200)).toEqual(secuencia(42, 200));
    expect(secuencia(42, 200)).not.toEqual(secuencia(43, 200));
  });

  it('valores en [0, 1) y rng siempre entero de 32 bits', () => {
    let rng: EstadoAleatorio = rngDesdeSemilla(7);
    for (let k = 0; k < 20000; k++) {
      const s = aleatorio(rng);
      expect(s.valor >= 0 && s.valor < 1).toBe(true);
      expect(Number.isInteger(s.rng) && s.rng >= 0 && s.rng < 2 ** 32).toBe(true);
      rng = s.rng;
    }
  });

  it('es pura: el mismo rng da siempre el mismo resultado (no guarda nada por dentro)', () => {
    const rng = rngDesdeSemilla(123);
    const a = aleatorio(rng);
    aleatorio(rng + 1); // un sorteo con otro rng en medio no debe afectar
    const b = aleatorio(rng);
    expect(b).toEqual(a);
    expect(a.rng).not.toBe(rng); // el rng avanza
  });

  it('el resultado sobrevive a JSON (va dentro del estado)', () => {
    const s = aleatorio(rngDesdeSemilla(9));
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('distribución uniforme razonable en 10 intervalos (semilla fija)', () => {
    const n = 50000;
    const conteos = new Array<number>(10).fill(0);
    for (const v of secuencia(2026, n)) conteos[Math.floor(v * 10)]!++;
    // Prueba chi-cuadrado de bondad de ajuste a la uniforme: 9 g.l.; valor crítico al 0,1 % = 27,88.
    expect(chiCuadrado(conteos, n / 10)).toBeLessThan(27.88);
    // Media cerca de 1/2 (error estándar = √(1/12/n) ≈ 0,0013; se acepta ±0,01).
    const media = secuencia(2026, n).reduce((a, b) => a + b, 0) / n;
    expect(Math.abs(media - 0.5)).toBeLessThan(0.01);
  });
});

describe('enteroAleatorio', () => {
  it('queda en [min, max] y salen los dos extremos', () => {
    const dados = enteros(1, 5000, 1, 6);
    expect(dados.every((v) => Number.isInteger(v) && v >= 1 && v <= 6)).toBe(true);
    expect(dados).toContain(1);
    expect(dados).toContain(6);
    const negativos = enteros(5, 5000, -3, 3);
    expect(Math.min(...negativos)).toBe(-3);
    expect(Math.max(...negativos)).toBe(3);
  });

  it('min = max devuelve ese valor y avanza el rng', () => {
    const rng = rngDesdeSemilla(3);
    const s = enteroAleatorio(rng, 4, 4);
    expect(s.valor).toBe(4);
    expect(s.rng).toBe(aleatorio(rng).rng);
  });

  it('misma semilla = mismos enteros; es pura', () => {
    expect(enteros(99, 100, 0, 9)).toEqual(enteros(99, 100, 0, 9));
    const rng = rngDesdeSemilla(11);
    expect(enteroAleatorio(rng, 0, 100)).toEqual(enteroAleatorio(rng, 0, 100));
  });

  it('rango inválido lanza Error', () => {
    const rng = rngDesdeSemilla(1);
    expect(() => enteroAleatorio(rng, 5, 2)).toThrow(Error);
    expect(() => enteroAleatorio(rng, 0.5, 2)).toThrow(Error);
    expect(() => enteroAleatorio(rng, 0, Number.NaN)).toThrow(Error);
  });

  it('distribución de un dado razonable (semilla fija)', () => {
    const n = 60000;
    const conteos = new Array<number>(6).fill(0);
    for (const v of enteros(2027, n, 1, 6)) conteos[v - 1]!++;
    // Prueba chi-cuadrado de bondad de ajuste a la uniforme discreta: 5 g.l.; crítico al 0,1 % = 20,52.
    expect(chiCuadrado(conteos, n / 6)).toBeLessThan(20.52);
  });
});
