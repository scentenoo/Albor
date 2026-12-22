// Figuras de los 14 recursos (docs/biblia-arte.md §4.2): cada recurso es UNA geometría con color
// por vértice (piezas de código + modelos de KayKit/Quaternius), así cada tipo de recurso es un
// solo InstancedMesh. Todo cabe en un círculo de radio ≈ 0.2 (× ESCALA_RECURSO al dibujar) alrededor de la marca.
// Más un aro en el suelo: fino y del color de la categoría si está SIN explotar. Con su mejora, la
// escena de la mejora (mejoras3d.ts) ya muestra el recurso y la figura suelta no se dibuja; la cerca
// de estacas queda solo para una mejora nueva que todavía no tenga escena.
// Etapa 4d: hierro, carbón, piedra, seda y tintes usan piezas de KayKit Resource Bits si llegaron.
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  RingGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CategoriaRecurso } from '../engine/types.ts';
import { colocar, geometriaCargada, geometriaModelo, juntarColoreadas, juntarPartes, type Parte } from './modelos.ts';

/** Cómo se mueve la figura: quieta, "respira" (animales) o nada en círculo (peces). */
export type AnimacionRecurso = 'quieta' | 'respira' | 'nada';

export interface FiguraRecurso {
  readonly geometria: BufferGeometry;
  readonly animacion: AnimacionRecurso;
}

/** Centro de la marca del recurso dentro de la casilla (el decorado deja libre alrededor). */
export const LUGAR_RECURSO = { dx: 0.33, dz: 0.19, radio: 0.3 } as const;
/** Las figuras se arman en ~0.2 de radio y se dibujan más grandes: tienen que leerse de lejos. */
export const ESCALA_RECURSO = 1.45;

export const COLOR_CATEGORIA: Record<CategoriaRecurso, string> = {
  basico: '#f2c94c',
  estrategico: '#b8c4cc',
  lujo: '#d65db1',
  'natural-unico': '#ffffff',
};

// Formas pequeñas que se repiten.
const roca = (x: number, z: number, r: number, color: string, aplastar = 0.7): Parte => ({
  geometria: new DodecahedronGeometry(r, 0).scale(1.2, aplastar, 1).translate(x, r * aplastar * 0.55, z),
  color,
});
const cristal = (x: number, z: number, alto: number, radio: number, inclina: number, giro: number, color: string): Parte => ({
  // Prisma de 6 caras con punta: un cristal. Se inclina hacia afuera del montón.
  geometria: mergeGeometries([
    new CylinderGeometry(radio, radio, alto * 0.75, 6, 1, true).translate(0, alto * 0.375, 0),
    new ConeGeometry(radio, alto * 0.25, 6, 1, true).translate(0, alto * 0.875, 0),
  ])!
    .rotateZ(inclina)
    .rotateY(giro)
    .translate(x, 0, z),
  color,
});
const arbusto = (x: number, z: number, r: number, color: string): Parte => ({
  geometria: new DodecahedronGeometry(r, 0).scale(1, 0.8, 1).translate(x, r * 0.75, z),
  color,
});
const bolitas = (cx: number, cz: number, r: number, cuantas: number, alto: number, colores: readonly string[], tam = 0.018): Parte[] =>
  Array.from({ length: cuantas }, (_, k) => {
    const a = (k / cuantas) * Math.PI * 2 + k * 0.7;
    const rr = r * (0.55 + ((k * 37) % 10) / 22);
    return {
      geometria: new OctahedronGeometry(tam, 0).translate(cx + Math.cos(a) * rr, alto + ((k * 13) % 5) * 0.008, cz + Math.sin(a) * rr),
      color: colores[k % colores.length]!,
    };
  });
const pez = (x: number, z: number, giro: number, color: string): Parte => ({
  // (se dibuja 1.4 veces más grande que lo escrito: los peces chicos no se leían)
  // Cuerpo (octaedro estirado) + cola (cono acostado), nadando a lo largo de x.
  geometria: mergeGeometries([
    new OctahedronGeometry(0.03, 0).scale(1.8, 0.7, 0.6),
    new ConeGeometry(0.022, 0.035, 4).rotateZ(Math.PI / 2).translate(-0.065, 0, 0),
  ].map((g) => (g.index !== null ? g.toNonIndexed() : g)))!
    .scale(1.4, 1.4, 1.4)
    .rotateY(giro)
    .translate(x, 0.025, z),
  color,
});

/** Figura de cada recurso conocido. Los ids que no están aquí usan `generica`. */
function crearFigura(id: string, categoria: CategoriaRecurso): FiguraRecurso {
  const m = geometriaModelo;
  const quieta = (gs: BufferGeometry[]): FiguraRecurso => ({ geometria: juntarColoreadas(gs), animacion: 'quieta' });
  // Piezas de KayKit Resource Bits (etapa 4d) si ya llegaron; si no, la figura de código de siempre.
  const bits = (idModelo: string): BufferGeometry | null => geometriaCargada(idModelo);
  switch (id) {
    case 'trigo': {
      // Parche de espigas doradas + un saco.
      const espigas: Parte[] = [];
      for (let k = 0; k < 11; k++) {
        const a = k * 2.4;
        const r = 0.035 + (k % 4) * 0.035;
        const alto = 0.1 + (k % 3) * 0.02;
        espigas.push({ geometria: new ConeGeometry(0.018, alto, 4, 1, true).translate(Math.cos(a) * r - 0.02, alto / 2, Math.sin(a) * r), color: k % 2 === 0 ? '#e2b84a' : '#d4a43a' });
      }
      return quieta([juntarPartes(espigas), colocar(m('saco'), 0.12, 0.08, 0.6)]);
    }
    case 'frutos':
      return quieta([
        juntarPartes([
          arbusto(-0.05, 0, 0.075, '#3f7f3a'),
          arbusto(0.07, 0.05, 0.06, '#4a8c3e'),
          ...bolitas(-0.05, 0, 0.06, 6, 0.07, ['#e0503a', '#f08a2a']),
          ...bolitas(0.07, 0.05, 0.045, 4, 0.055, ['#e0503a', '#f08a2a']),
        ]),
      ]);
    case 'peces':
      // Cardumen que nada en círculo (el anillo de espuma va en el aro).
      return {
        geometria: juntarPartes([pez(0.1, 0, -Math.PI / 2, '#c9d8e0'), pez(-0.06, 0.08, Math.PI / 6, '#a8c0cc'), pez(-0.05, -0.09, (Math.PI * 5) / 6, '#f0a050')]),
        animacion: 'nada',
      };
    case 'madera':
      return quieta([
        colocar(m('troncos'), 0, -0.02, 0.4, 0.85),
        juntarPartes([
          { geometria: new CylinderGeometry(0.04, 0.05, 0.05, 7).translate(0.1, 0.025, 0.1), color: '#7a5232' },
          { geometria: new CylinderGeometry(0.038, 0.038, 0.004, 7).translate(0.1, 0.051, 0.1), color: '#d8b07a' },
        ]),
      ]);
    case 'piedra': {
      const piedras = bits('r-piedras');
      const bloque = bits('r-bloque');
      if (piedras !== null && bloque !== null) return quieta([colocar(piedras, -0.02, 0, 0.3, 1.2), colocar(bloque, 0.11, 0.08, 0.6, 1), colocar(bloque, 0.1, 0.08, 0.2, 0.9, undefined, 0.035)]);
      return quieta([colocar(m('bloques'), 0, 0, 0.3, 1.1), juntarPartes([{ geometria: new BoxGeometry(0.07, 0.05, 0.06).rotateY(0.5).translate(0.11, 0.025, 0.08), color: '#b0aca2' }])]);
    }
    case 'hierro': {
      // Roca oscura con pepitas de hierro y un par de lingotes ya fundidos.
      const pepitas = bits('r-pepitas');
      const lingote = bits('r-lingote');
      if (pepitas !== null && lingote !== null) {
        return quieta([
          juntarPartes([roca(-0.06, -0.03, 0.06, '#5a5660', 0.8)]),
          colocar(pepitas, 0.0, 0.0, 0.4, 1.3),
          colocar(lingote, 0.11, 0.08, 0.3, 1),
          colocar(lingote, 0.12, 0.08, 0.5, 1, undefined, 0.025),
        ]);
      }
      // Roca oscura con vetas metálicas y un pico apoyado.
      return quieta([
        juntarPartes([
          roca(-0.02, 0, 0.08, '#5a5660', 0.8),
          roca(0.06, -0.05, 0.045, '#66626c', 0.8),
          ...bolitas(-0.02, 0, 0.07, 6, 0.06, ['#d8e2ec', '#c07040'], 0.02),
          { geometria: new CylinderGeometry(0.006, 0.006, 0.14, 4).rotateZ(0.9).translate(0.11, 0.05, 0.08), color: '#7a5232' },
          { geometria: new BoxGeometry(0.07, 0.012, 0.012).rotateZ(-0.6).translate(0.16, 0.1, 0.08), color: '#8a9098' },
        ]),
      ]);
    }
    case 'caballos':
      return { geometria: juntarColoreadas([colocar(m('caballo'), -0.07, -0.07, 0.3), colocar(m('caballo'), 0.08, 0.08, 0.9, 0.9, '#d8c0a0')]), animacion: 'respira' };
    case 'salitre':
      return quieta([
        juntarPartes([
          roca(0.07, 0.04, 0.06, '#b89a6a', 0.6),
          cristal(-0.04, 0, 0.1, 0.022, 0.15, 0, '#f6f2e6'),
          cristal(0.0, -0.05, 0.08, 0.019, -0.3, 1, '#ece4d0'),
          cristal(-0.08, -0.05, 0.07, 0.017, 0.4, 2, '#fbf8ee'),
          cristal(-0.02, 0.05, 0.06, 0.016, -0.4, 3, '#ece4d0'),
        ]),
      ]);
    case 'carbon': {
      // Las pepitas de Resource Bits teñidas de negro: carbón en trozos.
      const pepitas = bits('r-pepitas');
      if (pepitas !== null) return quieta([colocar(m('carretilla'), 0.1, 0.06, -0.8, 0.9), colocar(pepitas, -0.04, 0.0, 0.2, 1.3, '#3a3a40')]);
      return quieta([
        colocar(m('carretilla'), 0.1, 0.06, -0.8, 0.9),
        juntarPartes([roca(-0.04, 0, 0.05, '#2b2b30'), roca(0.02, -0.04, 0.04, '#38383e'), roca(-0.06, 0.06, 0.035, '#24242a'), roca(-0.02, 0.02, 0.04, '#303036', 0.9)]),
      ]);
    }
    case 'especias':
      return quieta([
        juntarPartes([
          arbusto(-0.06, 0, 0.06, '#3a7a3a'),
          arbusto(0.06, -0.02, 0.055, '#467f36'),
          arbusto(0, 0.08, 0.05, '#3a7a3a'),
          ...bolitas(-0.06, 0, 0.045, 4, 0.08, ['#ff6a1a', '#e8301c']),
          ...bolitas(0.06, -0.02, 0.04, 4, 0.075, ['#ffb020', '#c0281c']),
          ...bolitas(0, 0.08, 0.035, 3, 0.07, ['#e8301c', '#ff6a1a']),
        ]),
      ]);
    case 'sal':
      return quieta([
        juntarPartes(
          [
            [-0.04, 0, 0.05, 0.2],
            [0.03, -0.03, 0.045, 0.9],
            [0.0, 0.04, 0.04, 0.5],
            [-0.01, -0.005, 0.035, 1.3],
          ].map(([x, z, l, g], k) => ({
            geometria: new BoxGeometry(l!, l!, l!).rotateY(g!).rotateX(0.3).translate(x!, l! * 0.5 + (k === 3 ? 0.04 : 0), z!),
            color: k % 2 === 0 ? '#f4f6f8' : '#e2e8ee',
          })),
        ),
        colocar(m('saco'), 0.1, 0.06, -0.4),
      ]);
    case 'tintes': {
      // Flores vivas + dos tinajas con el tinte arriba.
      const tinaja = (x: number, z: number, color: string): Parte[] => [
        { geometria: new CylinderGeometry(0.025, 0.03, 0.06, 7).translate(x, 0.03, z), color: '#b8643a' },
        { geometria: new CylinderGeometry(0.022, 0.022, 0.004, 7).translate(x, 0.062, z), color },
      ];
      return quieta([
        juntarPartes([
          ...tinaja(0.07, 0.05, '#2a4ad8'),
          ...tinaja(0.1, -0.03, '#d82a8a'),
          ...[0, 1, 2, 3, 4, 5, 6].map((k): Parte => {
            const a = k * 1.9;
            return { geometria: new CylinderGeometry(0.003, 0.003, 0.05, 3).translate(-0.05 + Math.cos(a) * 0.05, 0.025, Math.sin(a) * 0.05), color: '#4a8c3e' };
          }),
          ...bolitas(-0.05, 0, 0.05, 7, 0.05, ['#d82a8a', '#2a4ad8', '#ffc21a', '#8a2ad8'], 0.02),
        ]),
        // Una pieza de tela ya teñida junto a las tinajas.
        ...((): BufferGeometry[] => {
          const tela = bits('r-tela');
          return tela !== null ? [colocar(tela, 0.02, 0.12, 1.4, 0.8, '#e070b8')] : [];
        })(),
      ]);
    }
    case 'gemas':
      // Aquí sí va el cúmulo cristalino.
      return quieta([
        juntarPartes([
          roca(0, 0, 0.06, '#8a8478', 0.5),
          cristal(0, 0, 0.13, 0.024, 0, 0, '#9a4ae0'),
          cristal(0.03, 0.01, 0.09, 0.018, -0.45, 0.4, '#4ac8e0'),
          cristal(-0.03, 0.02, 0.1, 0.02, 0.4, 1.2, '#c04ae0'),
          cristal(0.0, -0.035, 0.08, 0.016, 0.35, 2.2, '#4ae0c0'),
        ]),
      ]);
    case 'seda':
      // Árbol claro (morera) + fardos + un banderín.
      return quieta([
        juntarPartes([
          { geometria: new CylinderGeometry(0.015, 0.022, 0.12, 5).translate(-0.05, 0.06, 0), color: '#8a6a4a' },
          { geometria: new IcosahedronGeometry(0.08, 0).scale(1, 0.85, 1).translate(-0.05, 0.16, 0), color: '#cfe0b8' },
          { geometria: new CylinderGeometry(0.004, 0.004, 0.16, 4).translate(0.12, 0.08, -0.04), color: '#6e4b30' },
          { geometria: new BoxGeometry(0.06, 0.035, 0.004).translate(0.15, 0.14, -0.04), color: '#f4e9f0' },
        ]),
        ...((): BufferGeometry[] => {
          // Fardos de tela de Resource Bits (si llegaron) en vez de las cajas.
          const tela = bits('r-tela');
          return tela !== null
            ? [colocar(tela, 0.08, 0.08, 0.4, 1.1)]
            : [colocar(m('caja'), 0.06, 0.07, 0.3, 0.9, '#f0e0e8'), colocar(m('caja'), 0.11, 0.1, 1.1, 0.7, '#f0e0e8', 0)];
        })(),
      ]);
    default:
      return generica(categoria);
  }
}

/** Recurso nuevo que el arte todavía no conoce: un montón de piedras del color de su categoría. */
function generica(categoria: CategoriaRecurso): FiguraRecurso {
  const c = COLOR_CATEGORIA[categoria];
  return { geometria: juntarPartes([roca(-0.03, 0, 0.05, c), roca(0.04, 0.02, 0.04, c), roca(0, 0.05, 0.035, '#8a8478')]), animacion: 'quieta' };
}

const cache = new Map<string, FiguraRecurso>();

/** Figura del recurso (se arma una vez; `olvidarFiguras` la rehace cuando llegan los modelos). */
export function figuraRecurso(id: string, categoria: CategoriaRecurso): FiguraRecurso {
  let f = cache.get(id);
  if (f === undefined) cache.set(id, (f = crearFigura(id, categoria)));
  return f;
}

/** Suelta las figuras armadas con los reemplazos (al llegar los modelos se rearman). */
export function olvidarFiguras(): void {
  for (const f of cache.values()) f.geometria.dispose();
  cache.clear();
}

// --- Aro y cerca -----------------------------------------------------------------------------

/** Aro fino en el suelo (recurso sin explotar). Se pinta con el color de la categoría. */
export const G_ARO = new RingGeometry(0.17, 0.2, 18, 1).rotateX(-Math.PI / 2).translate(0, 0.012, 0);
/** Espuma alrededor de los peces (también va con el aro). */
export const G_ESPUMA_PECES = new RingGeometry(0.14, 0.2, 14, 1).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
/** Cerca de 7 estacas con su travesaño (recurso explotado: ya tiene su mejora). */
export const G_CERCA = ((): BufferGeometry => {
  const partes: BufferGeometry[] = [];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    partes.push(new BoxGeometry(0.014, 0.07, 0.014).translate(Math.cos(a) * 0.2, 0.035, Math.sin(a) * 0.2));
    // travesaño entre esta estaca y la siguiente
    const b = ((k + 0.5) / n) * Math.PI * 2;
    const largo = 2 * 0.2 * Math.sin(Math.PI / n);
    partes.push(new BoxGeometry(largo, 0.01, 0.008).rotateY(-b + Math.PI / 2).translate(Math.cos(b) * 0.2 * Math.cos(Math.PI / n), 0.05, Math.sin(b) * 0.2 * Math.cos(Math.PI / n)));
  }
  return mergeGeometries(partes)!;
})();
