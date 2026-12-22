// Pruebas de las funciones PURAS de src/ui/cronica.ts (etapa 6, UI1; docs/contratos.md → "Pantalla
// final con crónica"): escala del eje y (0 al máximo, sin negativos, 3–4 marcas sobre el 0), marcas del
// eje x, el texto del SVG con 0, 1 y n fotos, la línea del turno decisivo, el resaltado y qué pueblos
// se dibujan. No usan DOM: `svgGrafica` devuelve texto (no se llama a crearGraficaCronica).
import { describe, expect, it } from 'vitest';
import {
  ALTO_SVG,
  ANCHO_SVG,
  distanciaColor,
  escalaY,
  otroTono,
  UMBRAL_PARECIDO,
  marcasX,
  pasoRedondo,
  pueblosVisibles,
  seriesCronica,
  svgGrafica,
  VARIABLES_GRAFICA,
  type DatosGrafica,
  type SerieGrafica,
} from '../src/ui/cronica.ts';
import type { EstadoJuego } from '../src/engine/types.ts';
import { copia, motor } from './utiles/partidas.ts';
import { configIA } from './utiles/ia.ts';
import { jugarTurno } from '../src/engine/ai/index.ts';

const serie = (id: string, valores: (number | null)[], extra: Partial<SerieGrafica> = {}): SerieGrafica => ({
  id,
  nombre: id,
  color: '#336699',
  mia: false,
  valores,
  ...extra,
}) as SerieGrafica; // cast: con exactOptionalPropertyTypes, Partial admite undefined en los opcionales
const grafica = (turnos: number[], series: SerieGrafica[]): DatosGrafica => ({ turnos, series });

/** Las polilíneas del SVG: atributos que interesan y sus puntos como números. */
function polilineas(svg: string) {
  return [...svg.matchAll(/<polyline [^>]*points="([^"]*)"[^>]*stroke="([^"]*)" stroke-width="([^"]*)"[^>]*opacity="([^"]*)"/g)].map((m) => ({
    puntos: m[1]!.split(' ').map((p) => p.split(',').map(Number) as [number, number]),
    color: m[2]!,
    grosor: Number(m[3]),
    opacidad: Number(m[4]),
  }));
}

// -----------------------------------------------------------------------------
// Escala
// -----------------------------------------------------------------------------

describe('escalaY', () => {
  const maximos = [0, 0.4, 1, 3, 7, 10, 12.5, 37, 99, 100, 101, 250, 1234, 9999, 48_000];

  it.each(maximos)('máximo %d: de 0 a un tope ≥ máximo, pasos iguales, 1–4 marcas sobre el 0', (max) => {
    const { tope, marcas } = escalaY(max);
    expect(marcas[0]).toBe(0);
    expect(marcas.at(-1)).toBeCloseTo(tope, 9);
    expect(tope).toBeGreaterThanOrEqual(max);
    expect(tope).toBeGreaterThan(0); // nunca un eje de alto 0 (dividir por 0 en el dibujo)
    expect(marcas.length - 1).toBeGreaterThanOrEqual(1);
    expect(marcas.length - 1).toBeLessThanOrEqual(4);
    const paso = marcas[1]! - marcas[0]!;
    marcas.forEach((m, i) => expect(m).toBeCloseTo(i * paso, 6));
    // Ajustado: el tope no sobra un paso entero.
    if (max > 0) expect(tope - max).toBeLessThan(paso);
  });

  it('pasos redondos (1, 2, 2,5 o 5 × 10^k) y nunca menores que 1', () => {
    for (const max of maximos) {
      const { marcas } = escalaY(max);
      const paso = marcas[1]!;
      expect(paso).toBeGreaterThanOrEqual(1);
      const mantisa = paso / 10 ** Math.floor(Math.log10(paso));
      expect([1, 2, 2.5, 5].some((m) => Math.abs(m - mantisa) < 1e-9), `paso ${paso}`).toBe(true);
    }
  });

  it('valores negativos o 0 → eje 0..1 (sin números negativos)', () => {
    expect(escalaY(0)).toEqual({ tope: 1, marcas: [0, 1] });
    expect(escalaY(-25)).toEqual({ tope: 1, marcas: [0, 1] });
    expect(escalaY(-25).marcas.every((m) => m >= 0)).toBe(true);
  });

  it('casos concretos', () => {
    expect(escalaY(7)).toEqual({ tope: 8, marcas: [0, 2, 4, 6, 8] });
    expect(escalaY(100)).toEqual({ tope: 100, marcas: [0, 25, 50, 75, 100] });
    expect(escalaY(1234)).toEqual({ tope: 1500, marcas: [0, 500, 1000, 1500] });
    expect(pasoRedondo(0)).toBe(1);
    expect(pasoRedondo(Number.NaN)).toBe(1);
  });
});

describe('marcasX', () => {
  const rangos: [number, number][] = [[1, 2], [1, 3], [1, 7], [1, 12], [1, 40], [1, 60], [3, 38], [17, 59], [1, 100]];

  it.each(rangos)('de %d a %d: empieza y termina en los extremos, enteros crecientes, ≤ 5 marcas', (a, b) => {
    const m = marcasX(a, b);
    expect(m[0]).toBe(a);
    expect(m.at(-1)).toBe(b);
    expect(m.length).toBeGreaterThanOrEqual(2);
    expect(m.length).toBeLessThanOrEqual(5);
    expect(m.every((x) => Number.isInteger(x))).toBe(true);
    m.forEach((x, i) => {
      if (i > 0) expect(x).toBeGreaterThan(m[i - 1]!);
    });
  });

  it('un solo turno (o al revés) → solo ese turno', () => {
    expect(marcasX(5, 5)).toEqual([5]);
    expect(marcasX(9, 4)).toEqual([9]);
  });

  it('casos concretos (pequeño 40, mediano 60)', () => {
    expect(marcasX(1, 40)).toEqual([1, 10, 20, 30, 40]);
    expect(marcasX(1, 60)[0]).toBe(1);
    expect(marcasX(1, 60).at(-1)).toBe(60);
  });
});

// -----------------------------------------------------------------------------
// SVG
// -----------------------------------------------------------------------------

describe('svgGrafica', () => {
  const MARGEN = { izq: 52, der: 14, arriba: 14, abajo: 34 }; // los del archivo (para comprobar los límites)
  const ABAJO = ALTO_SVG - MARGEN.abajo;

  it('con 0 o 1 foto → null (la UI muestra "Todavía no hay turnos para graficar.")', () => {
    expect(svgGrafica(grafica([], []))).toBeNull();
    expect(svgGrafica(grafica([], [serie('j0', [])]))).toBeNull();
    expect(svgGrafica(grafica([1], [serie('j0', [5]), serie('j1', [3])]))).toBeNull();
  });

  it('con n fotos: SVG con viewBox y ancho 100 %, una línea por pueblo con n puntos, todo dentro del dibujo', () => {
    const turnos = Array.from({ length: 40 }, (_, k) => k + 1);
    const d = grafica(turnos, [
      serie('j0', turnos.map((t) => t * 3), { mia: true, color: '#aa0000' }),
      serie('j1', turnos.map((t) => 120 - t), { color: '#00aa00' }),
      serie('j2', turnos.map(() => 0), { color: '#0000aa' }),
    ]);
    const svg = svgGrafica(d)!;
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain(`viewBox="0 0 ${ANCHO_SVG} ${ALTO_SVG}"`);
    expect(svg).toContain('width="100%"');
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    const lineas = polilineas(svg);
    expect(lineas).toHaveLength(3);
    for (const l of lineas) {
      expect(l.puntos).toHaveLength(40);
      for (const [x, y] of l.puntos) {
        expect(x).toBeGreaterThanOrEqual(MARGEN.izq - 0.05);
        expect(x).toBeLessThanOrEqual(ANCHO_SVG - MARGEN.der + 0.05);
        expect(y).toBeGreaterThanOrEqual(MARGEN.arriba - 0.05);
        expect(y).toBeLessThanOrEqual(ABAJO + 0.05);
      }
      // x crece con el turno; el primero en el borde izquierdo, el último en el derecho.
      expect(l.puntos[0]![0]).toBeCloseTo(MARGEN.izq, 1);
      expect(l.puntos.at(-1)![0]).toBeCloseTo(ANCHO_SVG - MARGEN.der, 1);
    }
    // La línea en 0 va pegada abajo; el máximo (120) cae en la escala 0..tope.
    const ceros = lineas.find((l) => l.color === '#0000aa')!;
    expect(ceros.puntos.every(([, y]) => Math.abs(y - ABAJO) < 0.05)).toBe(true);
    const { tope } = escalaY(120);
    const alto = ABAJO - MARGEN.arriba;
    const j0 = lineas.find((l) => l.color === '#aa0000')!;
    expect(j0.puntos.at(-1)![1]).toBeCloseTo(ABAJO - (120 / tope) * alto, 1);
    // La tuya, más gruesa y dibujada después de las otras (queda encima).
    expect(j0.grosor).toBeGreaterThan(lineas.find((l) => l.color === '#00aa00')!.grosor);
    expect(lineas.at(-1)!.color).toBe('#aa0000');
    // Marcas del eje y: los números de escalaY(120) como texto.
    for (const m of escalaY(120).marcas) expect(svg).toContain(`>${String(m).replace('.', ',')}</text>`);
  });

  it('con 2 fotos ya dibuja (el mínimo para una línea)', () => {
    const svg = svgGrafica(grafica([1, 2], [serie('j0', [1, 2])]))!;
    expect(polilineas(svg)[0]!.puntos).toHaveLength(2);
  });

  it('todo en 0 o negativo: dibuja sin NaN, pegado abajo', () => {
    const svg = svgGrafica(grafica([1, 2, 3], [serie('j0', [0, 0, 0]), serie('j1', [-4, -1, 0])]))!;
    expect(svg).not.toMatch(/NaN|Infinity/);
    for (const l of polilineas(svg)) for (const [, y] of l.puntos) expect(y).toBeCloseTo(ABAJO, 1);
  });

  it('un dato que falta (null) corta la línea en dos tramos', () => {
    const svg = svgGrafica(grafica([1, 2, 3, 4, 5], [serie('j0', [1, 2, null, 4, 5])]))!;
    const l = polilineas(svg);
    expect(l).toHaveLength(2);
    expect(l.map((x) => x.puntos.length)).toEqual([2, 2]);
  });

  it('turno decisivo: una línea punteada si cae dentro de los turnos; ninguna si no o si es null', () => {
    const d = grafica([1, 2, 3, 4], [serie('j0', [1, 2, 3, 4])]);
    const cuenta = (svg: string): number => (svg.match(/class="grafica-decisivo"/g) ?? []).length;
    const con = svgGrafica(d, { turnoMarcado: 3 })!;
    expect(cuenta(con)).toBe(1);
    expect(con).toMatch(/class="grafica-decisivo"[^>]*stroke-dasharray/);
    expect(cuenta(svgGrafica(d, { turnoMarcado: null })!)).toBe(0);
    expect(cuenta(svgGrafica(d)!)).toBe(0);
    expect(cuenta(svgGrafica(d, { turnoMarcado: 9 })!)).toBe(0);
    expect(cuenta(svgGrafica(d, { turnoMarcado: 0 })!)).toBe(0);
  });

  it('resaltado: esa línea más gruesa, encima y opaca; las otras tenues', () => {
    const d = grafica([1, 2, 3], [serie('j0', [1, 2, 3], { mia: true, color: '#111111' }), serie('j1', [3, 2, 1], { color: '#222222' }), serie('j2', [2, 2, 2], { color: '#333333' })]);
    const l = polilineas(svgGrafica(d, { resaltado: 'j1' })!);
    expect(l.at(-1)!.color).toBe('#222222');
    expect(l.at(-1)!.opacidad).toBe(1);
    expect(l.at(-1)!.grosor).toBeGreaterThan(Math.max(...l.slice(0, -1).map((x) => x.grosor)));
    expect(l.slice(0, -1).every((x) => x.opacidad < 1)).toBe(true);
    // Sin resaltado, todas opacas.
    expect(polilineas(svgGrafica(d)!).every((x) => x.opacidad === 1)).toBe(true);
  });

  it('un color raro del estado no se mete en el SVG (se cambia por uno fijo)', () => {
    const svg = svgGrafica(grafica([1, 2], [serie('j0', [1, 2], { color: '"/><script>alert(1)</script>' })]))!;
    expect(svg).not.toContain('<script');
    expect(polilineas(svg)[0]!.color).toMatch(/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/);
  });

  it('es pura: mismos datos → mismo texto, y no cambia los datos', () => {
    const d = grafica([1, 2, 3], [serie('j0', [4, 5, 6])]);
    const antes = JSON.stringify(d);
    expect(svgGrafica(d, { turnoMarcado: 2 })).toBe(svgGrafica(d, { turnoMarcado: 2 }));
    expect(JSON.stringify(d)).toBe(antes);
  });
});

// -----------------------------------------------------------------------------
// Series desde un estado real
// -----------------------------------------------------------------------------

describe('seriesCronica y pueblosVisibles (estado real de IA)', () => {
  // 12 turnos de jugador en pequeño con 3 IA: 4 rondas, 4 fotos.
  let e = motor.crearPartida(configIA(4, 'pequeno', 3)) as Parameters<typeof seriesCronica>[0];
  for (let k = 0; k < 12; k++) e = jugarTurno(motor, e, e.jugadorActivo).estado;

  it('las 5 variables: eje x = turnos de las fotos y una serie por pueblo visible con sus valores', () => {
    expect(VARIABLES_GRAFICA.map((v) => v.id)).toEqual(['poblacion', 'ciencia', 'oro', 'territorio', 'fuerzaMilitar']);
    for (const { id: variable } of VARIABLES_GRAFICA) {
      const d = seriesCronica(e, 'j0', variable);
      expect(d.turnos).toEqual(e.cronica.turnos.map((f) => f.turno));
      expect(d.series.map((s) => s.id)).toEqual(pueblosVisibles(e, 'j0'));
      for (const s of d.series) {
        expect(s.valores).toEqual(e.cronica.turnos.map((f) => f.porJugador[s.id]![variable]));
        expect(s.mia).toBe(s.id === 'j0');
      }
    }
  });

  it('en curso: solo tú (primero) y tus conocidos; terminada: todos', () => {
    const f = copia(e);
    f.jugadores['j0']!.conocidos = ['j2'];
    expect(pueblosVisibles(f, 'j0')).toEqual(['j0', 'j2']);
    f.jugadores['j1']!.conocidos = [];
    expect(pueblosVisibles(f, 'j1')).toEqual(['j1']);
    expect(pueblosVisibles(f, 'j2')[0]).toBe('j2');
    (f as EstadoJuego).final = { estado: 'terminada', ganador: 'j1', via: 'puntuacion', turno: 4 };
    expect(new Set(pueblosVisibles(f, 'j1'))).toEqual(new Set(f.ordenJugadores));
    expect(pueblosVisibles(f, 'j1')[0]).toBe('j1');
  });

  it('el SVG de un estado real se arma sin NaN y no cambia el estado', () => {
    const antes = JSON.stringify(e);
    for (const { id } of VARIABLES_GRAFICA) {
      const svg = svgGrafica(seriesCronica(e, 'j0', id), { resaltado: 'j1', turnoMarcado: 2 });
      expect(svg).not.toBeNull();
      expect(svg!).not.toMatch(/NaN|Infinity|undefined/);
    }
    expect(JSON.stringify(e)).toBe(antes);
  });
});

// -----------------------------------------------------------------------------
// Pueblos repetidos y colores parecidos: otro tono y otro trazo (etapa 6, ronda 2)
// -----------------------------------------------------------------------------

describe('otroTono', () => {
  /** "#rrggbb" → [r, g, b] (para comparar canal por canal). */
  const canales = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

  it('vez impar aclara hacia el blanco; vez par oscurece (cuentas a mano con #336699)', () => {
    // 0x33=51 → 51 + 204·0,45 = 142,8 → 143 (8f); 0x66=102 → 170,85 → 171 (ab); 0x99=153 → 198,9 → 199 (c7).
    expect(otroTono('#336699', 1)).toBe('#8fabc7');
    // 51·0,62 = 31,62 → 32 (20); 102·0,62 = 63,24 → 63 (3f); 153·0,62 = 94,86 → 95 (5f).
    expect(otroTono('#336699', 2)).toBe('#203f5f');
    expect(otroTono('#336699', 3)).toBe(otroTono('#336699', 1));
  });

  it('acepta "#rgb" y siempre devuelve "#rrggbb" distinto del original', () => {
    expect(otroTono('#369', 1)).toBe(otroTono('#336699', 1));
    for (const c of ['#000000', '#ffffff', '#e0b020', '#3a7bd5', '#123']) {
      for (const vez of [1, 2]) {
        const t = otroTono(c, vez);
        expect(t).toMatch(/^#[0-9a-f]{6}$/);
        const [a, b] = [canales(c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c), canales(t)];
        // Aclarar nunca baja un canal; oscurecer nunca lo sube.
        a.forEach((x, k) => (vez === 1 ? expect(b[k]!).toBeGreaterThanOrEqual(x) : expect(b[k]!).toBeLessThanOrEqual(x)));
      }
    }
    // Salvo los extremos (blanco no se aclara; negro no se oscurece), el tono cambia.
    expect(otroTono('#e0b020', 1)).not.toBe('#e0b020');
    expect(otroTono('#e0b020', 2)).not.toBe('#e0b020');
  });
});

describe('seriesCronica: trazo y tono de pueblos repetidos o de color cercano', () => {
  // Partida real (mediano: en pequeño caben 3) terminada (todos visibles) con 4 jugadores; se cambian pueblo y color a mano.
  const real = motor.crearPartida(configIA(9, 'mediano', 4));
  function con(pueblos: string[], colores: string[]): EstadoJuego {
    const f = copia(real);
    f.ordenJugadores.forEach((id, k) => {
      f.jugadores[id]!.pueblo = pueblos[k]!;
      f.jugadores[id]!.color = colores[k]!;
    });
    f.final = { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 1 };
    return f;
  }
  const trazos = (e: EstadoJuego) => seriesCronica(e, 'j0', 'poblacion').series.map((s) => [s.id, s.trazo, s.color]);

  it('la partida tiene 4 jugadores (j0 a j3)', () => {
    expect(real.ordenJugadores).toEqual(['j0', 'j1', 'j2', 'j3']);
  });

  it('pueblos distintos y colores lejanos: todas continuas con su color', () => {
    const e = con(['a', 'b', 'c', 'd'], ['#d03030', '#30a040', '#3050d0', '#e0e0e0']);
    expect(trazos(e)).toEqual([
      ['j0', 'continua', '#d03030'],
      ['j1', 'continua', '#30a040'],
      ['j2', 'continua', '#3050d0'],
      ['j3', 'continua', '#e0e0e0'],
    ]);
  });

  it('mismo pueblo 3 veces: continua, rayas (tono claro) y puntos (tono oscuro); el 4.º sigue en puntos', () => {
    const c = '#e0b020';
    const e = con(['x', 'x', 'x', 'x'], [c, c, c, c]);
    expect(trazos(e)).toEqual([
      ['j0', 'continua', c],
      ['j1', 'rayas', otroTono(c, 1)],
      ['j2', 'puntos', otroTono(c, 2)],
      ['j3', 'puntos', otroTono(c, 3)],
    ]);
  });

  it('mismo pueblo con colores distintos también cambia de trazo (cuenta la repetición del pueblo)', () => {
    const e = con(['x', 'x', 'y', 'z'], ['#d03030', '#3050d0', '#30a040', '#e0e0e0']);
    expect(trazos(e).map((t) => t[1])).toEqual(['continua', 'rayas', 'continua', 'continua']);
    expect(trazos(e)[1]![2]).toBe(otroTono('#3050d0', 1));
  });

  it('otro pueblo con color cercano (distancia < UMBRAL_PARECIDO) → rayas; justo lejos → continua', () => {
    expect(distanciaColor('#e0b020', '#e8b830')).toBeLessThan(UMBRAL_PARECIDO);
    const cerca = con(['a', 'b', 'c', 'd'], ['#e0b020', '#e8b830', '#3050d0', '#d03030']);
    expect(trazos(cerca).map((t) => t[1])).toEqual(['continua', 'rayas', 'continua', 'continua']);
    expect(trazos(cerca)[1]![2]).toBe(otroTono('#e8b830', 1));
    // Tres amarillos parecidos de pueblos distintos: el tercero se parece a dos → puntos.
    const tres = con(['a', 'b', 'c', 'd'], ['#e0b020', '#e8b830', '#d8a818', '#3050d0']);
    expect(trazos(tres).map((t) => t[1])).toEqual(['continua', 'rayas', 'puntos', 'continua']);
    // 100 de diferencia en un solo canal (más que el umbral de 70): no cuenta como parecido.
    expect(distanciaColor('#808080', '#e48080')).toBe(100);
    const lejos = con(['a', 'b', 'c', 'd'], ['#808080', '#e48080', '#3050d0', '#30a040']);
    expect(trazos(lejos).map((t) => t[1])).toEqual(['continua', 'continua', 'continua', 'continua']);
  });

  it('el SVG dibuja rayas con stroke-dasharray "12 7", puntos con "1 8" y la continua sin guiones', () => {
    const c = '#e0b020';
    // La partida recién creada tiene menos de 2 fotos: se dibujan las series con 2 turnos inventados.
    const d = seriesCronica(con(['x', 'x', 'x', 'w'], [c, c, c, '#3050d0']), 'j0', 'poblacion');
    const svg = svgGrafica(grafica([1, 2], d.series.map((s) => ({ ...s, valores: [1, 2] }))))!;
    const lineas = [...svg.matchAll(/<polyline [^>]*stroke="([^"]*)"[^>]*>/g)].map((m) => ({ color: m[1]!, guiones: /stroke-dasharray="([^"]*)"/.exec(m[0])?.[1] ?? null }));
    expect(lineas).toContainEqual({ color: c, guiones: null });
    expect(lineas).toContainEqual({ color: otroTono(c, 1), guiones: '12 7' });
    expect(lineas).toContainEqual({ color: otroTono(c, 2), guiones: '1 8' });
    expect(lineas).toContainEqual({ color: '#3050d0', guiones: null });
  });

  it('una serie sin `trazo` se dibuja continua', () => {
    const svg = svgGrafica(grafica([1, 2], [serie('a', [1, 2])]))!;
    expect(svg).not.toContain('stroke-dasharray="12 7"');
    expect(svg).not.toContain('stroke-dasharray="1 8"');
  });
});
