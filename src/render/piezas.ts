// Figuras low-poly hechas con código: unidades (una silueta por clase) y casas de ciudad.
// Cada figura se arma UNA vez juntando formas simples (cilindros, conos, cajas) en una sola
// geometría; luego el mapa la repite con InstancedMesh (una llamada de dibujo por figura y parte).
// Cada figura tiene dos partes: la que va con el color del dueño y el "equipo" (madera, piedra,
// tela cruda), que va con un color neutro. Así se distinguen por silueta y por color.
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ClaseUnidad } from '../engine/types.ts';

/** Siluetas que existen. Varias clases pueden compartir una hasta que tengan la suya. */
export type Silueta = 'colono' | 'explorador' | 'guerrero' | 'arquero';

/** Qué silueta usa cada clase de unidad (Record: si la unión crece, tsc avisa aquí). */
export const SILUETA_POR_CLASE: Record<ClaseUnidad, Silueta> = {
  civil: 'colono',
  exploracion: 'explorador',
  'cuerpo-a-cuerpo': 'guerrero',
  distancia: 'arquero',
  montada: 'guerrero', // etapa 4: tendrá la suya
  naval: 'explorador', // etapa 4: barco
};

export const SILUETAS: readonly Silueta[] = ['colono', 'explorador', 'guerrero', 'arquero'];

export interface Figura {
  /** Parte que se pinta con el color del dueño. */
  readonly dueno: BufferGeometry;
  /** Parte neutra (equipo, armas, techos de paja…). */
  readonly equipo: BufferGeometry;
}

/**
 * Junta piezas ya movidas a su lugar. mergeGeometries pide que todas tengan índice o ninguna, y
 * las de caras planas (Icosahedron) vienen sin índice: se pasan todas a "sin índice" (con
 * flatShading da lo mismo y son pocas caras).
 */
function juntar(piezas: BufferGeometry[]): BufferGeometry {
  const sinIndice = piezas.map((p) => (p.index !== null ? p.toNonIndexed() : p));
  const g = mergeGeometries(sinIndice, false);
  for (const p of [...piezas, ...sinIndice]) p.dispose();
  if (g === null) throw new Error('No pude armar una figura 3D.');
  return g;
}

/** Cuerpo + cabeza: la base de toda figura humana (alto total ≈ 0.48). */
function cuerpo(radioArriba: number, radioAbajo: number, alto: number): BufferGeometry[] {
  return [
    new CylinderGeometry(radioArriba, radioAbajo, alto, 7).translate(0, alto / 2 + 0.05, 0),
    new IcosahedronGeometry(0.085, 0).translate(0, alto + 0.05 + 0.08, 0),
  ];
}

function crearFigura(s: Silueta): Figura {
  switch (s) {
    case 'colono':
      // Ancho y encorvado, con un gran atado a la espalda y un cántaro: el que lleva la casa.
      return {
        dueno: juntar(cuerpo(0.1, 0.15, 0.28)),
        equipo: juntar([
          new BoxGeometry(0.2, 0.2, 0.13).translate(0, 0.27, -0.13), // atado
          new CylinderGeometry(0.05, 0.05, 0.05, 6).translate(0, 0.4, -0.13), // rollo encima
          new CylinderGeometry(0.06, 0.045, 0.11, 6).translate(0.13, 0.13, 0.05), // cántaro
        ]),
      };
    case 'explorador':
      // Delgado y alto, sombrero de ala ancha y bastón largo.
      return {
        dueno: juntar(cuerpo(0.07, 0.1, 0.3)),
        equipo: juntar([
          new CylinderGeometry(0.15, 0.15, 0.018, 10).translate(0, 0.48, 0), // ala del sombrero
          new ConeGeometry(0.075, 0.1, 8).translate(0, 0.54, 0), // copa
          new CylinderGeometry(0.014, 0.014, 0.62, 5).translate(0.13, 0.33, 0.02), // bastón
        ]),
      };
    case 'guerrero':
      // Robusto, escudo redondo al frente y lanza alta.
      return {
        dueno: juntar(cuerpo(0.11, 0.15, 0.3)),
        equipo: juntar([
          new CylinderGeometry(0.13, 0.13, 0.03, 10).rotateX(Math.PI / 2).translate(-0.07, 0.22, 0.14), // escudo
          new CylinderGeometry(0.015, 0.015, 0.7, 5).translate(0.15, 0.37, 0), // asta
          new ConeGeometry(0.04, 0.1, 4).translate(0.15, 0.77, 0), // punta
        ]),
      };
    case 'arquero':
      // Capucha en punta, arco grande de lado y aljaba a la espalda.
      return {
        dueno: juntar([
          ...cuerpo(0.08, 0.12, 0.3),
          new ConeGeometry(0.095, 0.16, 7).translate(0, 0.53, -0.01), // capucha
        ]),
        equipo: juntar([
          new TorusGeometry(0.2, 0.014, 4, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.13, 0.3, 0.02), // arco
          new CylinderGeometry(0.035, 0.03, 0.24, 6).rotateX(0.35).translate(-0.04, 0.3, -0.12), // aljaba
        ]),
      };
  }
}

/** Una figura por silueta, creadas al primer uso y compartidas toda la partida. */
const figuras = new Map<Silueta, Figura>();
export function figura(s: Silueta): Figura {
  let f = figuras.get(s);
  if (f === undefined) {
    f = crearFigura(s);
    figuras.set(s, f);
  }
  return f;
}

// --- Ciudades ------------------------------------------------------------------------------

/** Formas de techo por pueblo (`DefPueblo.aspecto.techo`). Lo desconocido usa 'plano'. */
export type FormaTecho = 'plano' | 'dos-aguas' | 'conico' | 'cupula';
export const FORMAS_TECHO: readonly FormaTecho[] = ['plano', 'dos-aguas', 'conico', 'cupula'];

export function formaTecho(texto: string | undefined): FormaTecho {
  return FORMAS_TECHO.find((f) => f === texto) ?? 'plano';
}

/** Techo de una casa de 0.2 de lado, con la base en y = 0 (se pone encima de la pared). */
function crearTecho(f: FormaTecho): BufferGeometry {
  switch (f) {
    case 'plano':
      // Losa que sobresale un poco, con una chimenea: se lee como "techo plano" de lejos.
      return juntar([
        new BoxGeometry(0.25, 0.05, 0.25).translate(0, 0.025, 0),
        new BoxGeometry(0.05, 0.08, 0.05).translate(0.06, 0.09, -0.05),
      ]);
    case 'dos-aguas':
      // Prisma triangular acostado: un cilindro de 3 lados girado.
      return new CylinderGeometry(0.15, 0.15, 0.26, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 6).translate(0, 0.07, 0);
    case 'conico':
      return new ConeGeometry(0.17, 0.2, 8).translate(0, 0.1, 0);
    case 'cupula':
      return new SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  }
}

const techos = new Map<FormaTecho, BufferGeometry>();
export function techo(f: FormaTecho): BufferGeometry {
  let g = techos.get(f);
  if (g === undefined) {
    g = crearTecho(f);
    techos.set(f, g);
  }
  return g;
}

let paredCasa: BufferGeometry | null = null;
/** Pared de casa: cubo de 0.2 con la base en y = 0. */
export function pared(): BufferGeometry {
  paredCasa ??= new BoxGeometry(0.2, 0.2, 0.2).translate(0, 0.1, 0); // ??= : asigna solo si es null
  return paredCasa;
}

let torreCapital: Figura | null = null;
/** Torre de la capital: cuerpo de piedra (equipo) y techo en punta con el color del dueño. */
export function torre(): Figura {
  torreCapital ??= {
    equipo: new CylinderGeometry(0.11, 0.13, 0.42, 8).translate(0, 0.21, 0),
    dueno: juntar([
      new ConeGeometry(0.15, 0.2, 8).translate(0, 0.52, 0),
      new BoxGeometry(0.012, 0.18, 0.012).translate(0, 0.7, 0), // mástil
      new BoxGeometry(0.11, 0.06, 0.01).translate(0.06, 0.76, 0), // banderín
    ]),
  };
  return torreCapital;
}

/**
 * Lugares de las casas alrededor del centro (en radios de casilla), del más cercano al más lejano.
 * Una ciudad de nivel n muestra 2 + n casas (máx. 9): crece hacia afuera.
 */
export const LUGARES_CASAS: readonly { dx: number; dz: number }[] = [
  { dx: -0.3, dz: 0.12 },
  { dx: 0.3, dz: 0.1 },
  { dx: 0.02, dz: -0.36 },
  { dx: -0.3, dz: -0.24 },
  { dx: 0.32, dz: -0.24 },
  { dx: -0.5, dz: -0.02 },
  { dx: 0.52, dz: -0.06 },
  { dx: -0.16, dz: -0.58 },
  { dx: 0.2, dz: -0.58 },
];

export function casasPorNivel(nivel: number): number {
  return Math.min(LUGARES_CASAS.length, 2 + Math.max(0, nivel));
}
