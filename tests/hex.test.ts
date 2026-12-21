// Geometría hexagonal (src/engine/hex.ts) contra el contrato ApiHex de types.ts.
// Coordenadas axiales {q, r}; mapa rectangular "odd-r" (docs/contratos.md, "Detalles que importan").
import { describe, expect, it } from 'vitest';
import * as hex from '../src/engine/hex.ts';
import type { ApiHex, Hex, Punto2D } from '../src/engine/types.ts';
import { aleatorio, rngDesdeSemilla } from '../src/engine/aleatorio.ts';

// Comprobación del contrato en tiempo de compilación: si hex.ts no exporta exactamente estas
// firmas, `npx tsc --noEmit` marca error aquí (como un Protocol de Python revisado por mypy).
const revisar: ApiHex = hex;

const { vecinos, vecinosEnMapa, distancia, anillo, hexesEnRadio, igualHex, dentroDelMapa, indiceDeHex, hexDeIndice, hexAPixel, pixelAHex } =
  revisar;

const ORIGEN: Hex = { q: 0, r: 0 };
/** Texto "q,r" para comparar listas de hexes sin importar el orden (o para buscar repetidos). */
const clave = (h: Hex): string => `${h.q},${h.r}`;

describe('vecinos', () => {
  it('orden E, NE, NO, O, SO, SE', () => {
    expect(vecinos(ORIGEN)).toEqual([
      { q: 1, r: 0 },
      { q: 1, r: -1 },
      { q: 0, r: -1 },
      { q: -1, r: 0 },
      { q: -1, r: 1 },
      { q: 0, r: 1 },
    ]);
  });

  it('se trasladan con el centro y están todos a distancia 1', () => {
    const c = { q: 5, r: -3 };
    const vs = vecinos(c);
    expect(vs).toHaveLength(6);
    vs.forEach((v, k) => {
      const base = vecinos(ORIGEN)[k]!;
      expect(v).toEqual({ q: c.q + base.q, r: c.r + base.r });
      expect(distancia(c, v)).toBe(1);
    });
  });

  it('no muta el hex que recibe', () => {
    const c = Object.freeze({ q: 2, r: 2 }); // congelado: si alguien lo modifica, lanza error
    vecinos(c);
    expect(c).toEqual({ q: 2, r: 2 });
  });
});

describe('distancia', () => {
  it('casos conocidos', () => {
    expect(distancia(ORIGEN, ORIGEN)).toBe(0);
    expect(distancia(ORIGEN, { q: 3, r: 0 })).toBe(3);
    expect(distancia(ORIGEN, { q: 0, r: -4 })).toBe(4);
    expect(distancia(ORIGEN, { q: 2, r: -2 })).toBe(2); // diagonal "recta" NE
    expect(distancia(ORIGEN, { q: 2, r: 1 })).toBe(3); // |2| + |1| + |-3| = 6 → 3
    expect(distancia({ q: -2, r: 5 }, { q: 3, r: -1 })).toBe(6);
  });

  it('es simétrica y vale 0 solo en la misma casilla', () => {
    const muestra = hexesEnRadio({ q: 1, r: -1 }, 3);
    for (const a of muestra) {
      for (const b of muestra) {
        expect(distancia(a, b)).toBe(distancia(b, a));
        expect(distancia(a, b) === 0).toBe(igualHex(a, b));
      }
    }
  });

  it('cumple la desigualdad triangular d(a,c) ≤ d(a,b) + d(b,c)', () => {
    // Casos escritos a mano: uno con igualdad (b en el camino) y uno con desigualdad estricta.
    expect(distancia(ORIGEN, { q: 4, r: 0 })).toBe(distancia(ORIGEN, { q: 2, r: 0 }) + distancia({ q: 2, r: 0 }, { q: 4, r: 0 }));
    expect(distancia(ORIGEN, { q: 2, r: 0 })).toBeLessThan(distancia(ORIGEN, { q: 1, r: 3 }) + distancia({ q: 1, r: 3 }, { q: 2, r: 0 }));
    // Todas las ternas de un disco de radio 2 (19³ = 6859 casos).
    const disco = hexesEnRadio(ORIGEN, 2);
    let fallas = 0;
    for (const a of disco) for (const b of disco) for (const c of disco) {
      if (distancia(a, c) > distancia(a, b) + distancia(b, c)) fallas++;
    }
    expect(fallas).toBe(0);
  });
});

describe('anillo', () => {
  it('radio 0 es solo el centro', () => {
    expect(anillo({ q: 3, r: 4 }, 0)).toEqual([{ q: 3, r: 4 }]);
  });

  it('radio 1: empieza en centro + SO y recorre E, NE, NO, O, SO, SE', () => {
    expect(anillo(ORIGEN, 1)).toEqual([
      { q: -1, r: 1 }, // centro + 1·SO
      { q: 0, r: 1 }, // + E
      { q: 1, r: 0 }, // + NE
      { q: 1, r: -1 }, // + NO
      { q: 0, r: -1 }, // + O
      { q: -1, r: 0 }, // + SO
    ]);
  });

  it.each([1, 2, 3, 5])('radio %i: 6·r casillas distintas, todas a distancia r, contiguas', (r) => {
    const centro = { q: 2, r: 3 };
    const a = anillo(centro, r);
    expect(a).toHaveLength(6 * r);
    expect(new Set(a.map(clave)).size).toBe(6 * r);
    expect(a[0]).toEqual({ q: centro.q - r, r: centro.r + r }); // centro + r·SO
    a.forEach((h, k) => {
      expect(distancia(h, centro)).toBe(r);
      // Cada casilla es vecina de la siguiente (y la última de la primera): el anillo es un camino cerrado.
      expect(distancia(h, a[(k + 1) % a.length]!)).toBe(1);
    });
  });

  it('no produce -0 (JSON lo guarda como 0 y rompería comparaciones con Object.is)', () => {
    for (const h of hexesEnRadio(ORIGEN, 3)) {
      expect(Object.is(h.q, -0) || Object.is(h.r, -0)).toBe(false);
    }
  });
});

describe('hexesEnRadio', () => {
  it.each([0, 1, 2, 3, 4])('radio %i: 1 + 3r(r+1) casillas, sin repetir, a distancia ≤ r', (r) => {
    const centro = { q: -1, r: 2 };
    const todos = hexesEnRadio(centro, r);
    expect(todos).toHaveLength(1 + 3 * r * (r + 1));
    expect(new Set(todos.map(clave)).size).toBe(todos.length);
    for (const h of todos) expect(distancia(h, centro)).toBeLessThanOrEqual(r);
  });

  it('es la concatenación de los anillos 0..r en orden', () => {
    const esperado = [0, 1, 2, 3].flatMap((k) => anillo(ORIGEN, k)); // flatMap ≈ lista aplanada
    expect(hexesEnRadio(ORIGEN, 3)).toEqual(esperado);
  });
});

describe('igualHex', () => {
  it('compara por valor, no por referencia', () => {
    expect(igualHex({ q: 1, r: 2 }, { q: 1, r: 2 })).toBe(true);
    expect(igualHex({ q: 1, r: 2 }, { q: 2, r: 1 })).toBe(false);
  });
});

describe('índice ↔ hex (odd-r)', () => {
  const DIMS = [
    { ancho: 16, alto: 16 },
    { ancho: 24, alto: 24 },
    { ancho: 7, alto: 5 },
  ];

  it.each(DIMS)('ida y vuelta en todo el mapa $ancho×$alto', (dim) => {
    for (let i = 0; i < dim.ancho * dim.alto; i++) {
      const h = hexDeIndice(dim, i);
      expect(dentroDelMapa(dim, h)).toBe(true);
      expect(indiceDeHex(dim, h)).toBe(i);
      // Fórmula del contrato: fila = r, columna = q + floor(r/2), índice = fila*ancho + columna.
      expect(h.r * dim.ancho + h.q + Math.floor(h.r / 2)).toBe(i);
    }
  });

  it('casos conocidos en 16×16', () => {
    const dim = { ancho: 16, alto: 16 };
    expect(hexDeIndice(dim, 0)).toEqual({ q: 0, r: 0 });
    expect(hexDeIndice(dim, 15)).toEqual({ q: 15, r: 0 });
    expect(hexDeIndice(dim, 16)).toEqual({ q: 0, r: 1 }); // floor(1/2) = 0
    expect(hexDeIndice(dim, 32)).toEqual({ q: -1, r: 2 }); // floor(2/2) = 1 → q = 0 - 1
    expect(hexDeIndice(dim, 255)).toEqual({ q: 8, r: 15 }); // columna 15 - floor(15/2) = 8
  });

  it('fuera del mapa: indiceDeHex da null y dentroDelMapa false', () => {
    const dim = { ancho: 7, alto: 5 };
    const fuera: Hex[] = [
      { q: -1, r: 0 }, // columna -1
      { q: 7, r: 0 }, // columna 7 = ancho
      { q: 0, r: -1 }, // fila -1
      { q: 0, r: 5 }, // fila 5 = alto
      { q: -2, r: 1 }, // columna -2
      { q: 6, r: 2 }, // columna 6 + 1 = 7
    ];
    for (const h of fuera) {
      expect(indiceDeHex(dim, h)).toBeNull();
      expect(dentroDelMapa(dim, h)).toBe(false);
    }
    expect(indiceDeHex(dim, { q: 0.5, r: 1 })).toBeNull(); // no entero
  });

  it('hexDeIndice lanza Error con índices fuera de 0..ancho*alto-1', () => {
    const dim = { ancho: 7, alto: 5 };
    expect(() => hexDeIndice(dim, -1)).toThrow(Error);
    expect(() => hexDeIndice(dim, 35)).toThrow(Error);
    expect(() => hexDeIndice(dim, 1.5)).toThrow(Error);
    expect(() => hexDeIndice(dim, Number.NaN)).toThrow(Error);
  });
});

describe('vecinosEnMapa', () => {
  // Mapa 5×4. Índices de las esquinas: 0 (arriba izq.), 4 (arriba der.), 15 (abajo izq.), 19 (abajo der.).
  const dim = { ancho: 5, alto: 4 };

  it('esquinas, con el orden de vecinos', () => {
    expect(vecinosEnMapa(dim, hexDeIndice(dim, 0))).toEqual([{ q: 1, r: 0 }, { q: 0, r: 1 }]); // E, SE
    expect(vecinosEnMapa(dim, hexDeIndice(dim, 4))).toEqual([{ q: 3, r: 0 }, { q: 3, r: 1 }, { q: 4, r: 1 }]); // O, SO, SE
    expect(vecinosEnMapa(dim, hexDeIndice(dim, 15))).toEqual([{ q: 0, r: 3 }, { q: 0, r: 2 }, { q: -1, r: 2 }]); // E, NE, NO
    expect(vecinosEnMapa(dim, hexDeIndice(dim, 19))).toEqual([{ q: 3, r: 2 }, { q: 2, r: 3 }]); // NO, O
  });

  it('en todo el mapa = vecinos filtrados por dentroDelMapa; casillas interiores tienen 6', () => {
    for (let i = 0; i < dim.ancho * dim.alto; i++) {
      const h = hexDeIndice(dim, i);
      expect(vecinosEnMapa(dim, h)).toEqual(vecinos(h).filter((v) => dentroDelMapa(dim, v)));
    }
    expect(vecinosEnMapa(dim, hexDeIndice(dim, 7))).toHaveLength(6); // fila 1, columna 2
  });
});

describe('hexAPixel (punta arriba)', () => {
  const R3 = Math.sqrt(3);
  it.each([
    { h: { q: 0, r: 0 }, tamano: 1, x: 0, y: 0 },
    { h: { q: 1, r: 0 }, tamano: 1, x: R3, y: 0 },
    { h: { q: 0, r: 1 }, tamano: 1, x: R3 / 2, y: 1.5 },
    { h: { q: -1, r: 2 }, tamano: 1, x: 0, y: 3 }, // misma columna x que el origen
    { h: { q: 2, r: -1 }, tamano: 2, x: 3 * R3, y: -3 },
  ])('$h con tamaño $tamano → ($x, $y)', ({ h, tamano, x, y }) => {
    const p = hexAPixel(h, tamano);
    // toBeCloseTo: igualdad con tolerancia de redondeo (como math.isclose).
    expect(p.x).toBeCloseTo(x, 10);
    expect(p.y).toBeCloseTo(y, 10);
  });

  it('centros de casillas vecinas quedan a √3·tamaño', () => {
    const c = hexAPixel(ORIGEN, 2);
    for (const v of vecinos(ORIGEN)) {
      const p = hexAPixel(v, 2);
      expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeCloseTo(2 * R3, 10);
    }
  });
});

// -----------------------------------------------------------------------------
// pixelAHex (etapa 2): inversa de hexAPixel. Geometría "punta arriba": el radio de la casilla
// (centro → vértice) es `t`; la apotema (centro → mitad de un lado) es t·√3/2. Los vértices están
// a 30° + 60°·k y las mitades de los lados a 60°·k (el vecino E está en el ángulo 0).
// -----------------------------------------------------------------------------
describe('pixelAHex', () => {
  const R3 = Math.sqrt(3);
  const MAPA_MEDIANO = { ancho: 24, alto: 24 };
  const TAMANOS = [1, 0.5, 2, 0.1, 7.25, 37.5, 1000];
  const todosLosHex = Array.from({ length: 24 * 24 }, (_, i) => hexDeIndice(MAPA_MEDIANO, i));
  /** Punto a distancia `d` del centro de h, en el ángulo `grados`. */
  const puntoPolar = (h: Hex, t: number, grados: number, d: number): Punto2D => {
    const c = hexAPixel(h, t);
    const a = (grados * Math.PI) / 180;
    return { x: c.x + d * Math.cos(a), y: c.y + d * Math.sin(a) };
  };
  /** Object.is distingue -0 de 0 (=== no). toEqual tampoco lo distingue de forma fiable. */
  const sinMenosCero = (h: Hex): boolean => !Object.is(h.q, -0) && !Object.is(h.r, -0);

  it.each(TAMANOS)('ida y vuelta en todo el mapa 24×24 con tamaño %s', (t) => {
    const fallas = todosLosHex.filter((h) => {
      const v = pixelAHex(hexAPixel(h, t), t);
      return !igualHex(v, h) || !sinMenosCero(v);
    });
    expect(fallas.map(clave)).toEqual([]);
  });

  it('ida y vuelta también fuera del mapa (coordenadas negativas; no revisa el mapa)', () => {
    for (const h of hexesEnRadio({ q: -3, r: -4 }, 6)) {
      const v = pixelAHex(hexAPixel(h, 1.3), 1.3);
      expect(v).toEqual(h);
      expect(sinMenosCero(v)).toBe(true);
    }
  });

  it('puntos al azar (semilla fija) a < 0.85 de la apotema caen en su casilla', () => {
    // Generador del motor (mulberry32): mismos puntos en cada corrida, como np.random.default_rng(7).
    let rng = rngDesdeSemilla(7);
    const sortear = (): number => {
      const s = aleatorio(rng);
      rng = s.rng;
      return s.valor; // en [0, 1)
    };
    const fallas: string[] = [];
    for (const t of TAMANOS) {
      for (const h of todosLosHex) {
        for (let k = 0; k < 4; k++) {
          // sqrt(u) reparte los puntos parejo por área del disco; u < 1 ⇒ d < 0.85·apotema.
          const d = 0.85 * t * (R3 / 2) * Math.sqrt(sortear());
          const p = puntoPolar(h, t, 360 * sortear(), d);
          const v = pixelAHex(p, t);
          if (!igualHex(v, h) || !sinMenosCero(v)) fallas.push(`t=${t} ${clave(h)} (${p.x}, ${p.y}) → ${clave(v)}`);
        }
      }
    }
    expect(fallas).toEqual([]);
  });

  it('puntos casi en el borde pero adentro (99,9 % de la apotema y del radio) caen en su casilla', () => {
    const fallas: string[] = [];
    for (const t of [1, 37.5]) {
      for (const h of todosLosHex) {
        for (let k = 0; k < 6; k++) {
          const lado = puntoPolar(h, t, 60 * k, 0.999 * t * (R3 / 2));
          const vertice = puntoPolar(h, t, 30 + 60 * k, 0.999 * t);
          for (const p of [lado, vertice]) if (!igualHex(pixelAHex(p, t), h)) fallas.push(`t=${t} ${clave(h)} k=${k}`);
        }
      }
    }
    expect(fallas).toEqual([]);
  });

  it('puntos en bordes y vértices: siempre la misma respuesta y una de las casillas que los tocan', () => {
    const fallas: string[] = [];
    for (const t of [1, 0.5, 37.5]) {
      for (const h of todosLosHex) {
        for (let k = 0; k < 6; k++) {
          // Mitad del lado k (lo tocan h y su vecino) y vértice k (lo tocan h y dos vecinos).
          const casos: [string, Punto2D, number][] = [
            ['lado', puntoPolar(h, t, 60 * k, t * (R3 / 2)), 2],
            ['vértice', puntoPolar(h, t, 30 + 60 * k, t), 3],
          ];
          for (const [tipo, p, cuantas] of casos) {
            // Casillas que tocan el punto = las más cercanas a él (empate con tolerancia de redondeo).
            const cerca = hexesEnRadio(h, 2).map((c) => {
              const pc = hexAPixel(c, t);
              return { c, d: Math.hypot(pc.x - p.x, pc.y - p.y) };
            });
            const minimo = Math.min(...cerca.map((x) => x.d));
            const tocan = cerca.filter((x) => x.d <= minimo + 1e-9 * t).map((x) => x.c);
            if (tocan.length !== cuantas) fallas.push(`(prueba mal armada) ${tipo} ${clave(h)} k=${k}: ${tocan.length} casillas`);
            const v1 = pixelAHex(p, t);
            const v2 = pixelAHex({ x: p.x, y: p.y }, t); // otra copia del mismo punto
            if (!igualHex(v1, v2)) fallas.push(`t=${t} ${tipo} ${clave(h)} k=${k}: ${clave(v1)} y luego ${clave(v2)}`);
            if (!tocan.some((c) => igualHex(c, v1))) fallas.push(`t=${t} ${tipo} ${clave(h)} k=${k}: ${clave(v1)} no toca el punto`);
            if (!sinMenosCero(v1)) fallas.push(`t=${t} ${tipo} ${clave(h)} k=${k}: devuelve -0`);
          }
        }
      }
    }
    expect(fallas).toEqual([]);
  });

  it('nunca devuelve -0 cerca del origen (puntos con signo negativo que redondean a 0)', () => {
    const puntos: Punto2D[] = [
      { x: -0, y: -0 },
      { x: -0, y: 0 },
      { x: 0, y: -0 },
      { x: -1e-12, y: -1e-12 },
      { x: -0.1, y: 0 },
      { x: 0, y: -0.1 },
      { x: -0.3, y: -0.2 },
      { x: 0.2, y: -0.3 },
    ];
    for (const t of [1, 37.5]) {
      for (const p of puntos) {
        const v = pixelAHex({ x: p.x * t, y: p.y * t }, t);
        expect(v).toEqual({ q: 0, r: 0 });
        expect(sinMenosCero(v), `(${p.x}, ${p.y}) t=${t} → ${v.q},${v.r}`).toBe(true);
      }
    }
  });

  it('no muta el punto que recibe', () => {
    const p = Object.freeze({ x: 3.2, y: -1.7 });
    pixelAHex(p, 1);
    expect(p).toEqual({ x: 3.2, y: -1.7 });
  });
});
