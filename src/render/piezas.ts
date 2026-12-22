// Figuras low-poly hechas con código: unidades (una silueta por clase), barcos, detalles de cada
// pueblo (casco, pañuelo, plumas), casas de ciudad y banderas con emblema.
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
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ClaseUnidad, DefUnidad, SoloLectura } from '../engine/types.ts';

/** Siluetas que existen. Los barcos tienen tres según su tamaño (canoa, barca, velero). */
export type Silueta = 'colono' | 'explorador' | 'guerrero' | 'arquero' | 'jinete' | 'canoa' | 'barca' | 'velero';

/** Qué silueta usa cada clase de unidad (Record: si la unión crece, tsc avisa aquí). */
export const SILUETA_POR_CLASE: Record<ClaseUnidad, Silueta> = {
  civil: 'colono',
  exploracion: 'explorador',
  'cuerpo-a-cuerpo': 'guerrero',
  distancia: 'arquero',
  montada: 'jinete',
  naval: 'barca', // ver siluetaDeUnidad: canoa / barca / velero
};

export const SILUETAS: readonly Silueta[] = ['colono', 'explorador', 'guerrero', 'arquero', 'jinete', 'canoa', 'barca', 'velero'];

/** Barcos: no llevan ficha ni detalle de pueblo (su vela ya va con el color del dueño). */
export function esBarco(s: Silueta): boolean {
  return s === 'canoa' || s === 'barca' || s === 'velero';
}

/**
 * Silueta de un tipo de unidad. Los barcos se eligen por nombre y era: "canoa…" = canoa;
 * aldeas o caminos = barca; velas o engranajes = velero. Si el tipo no existe, guerrero.
 */
export function siluetaDeUnidad(def: SoloLectura<DefUnidad> | undefined): Silueta {
  if (def === undefined) return 'guerrero';
  if (def.clase !== 'naval') return SILUETA_POR_CLASE[def.clase];
  if (def.id.includes('canoa')) return 'canoa';
  return def.era === 'aldeas' || def.era === 'caminos' ? 'barca' : 'velero';
}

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
    case 'jinete':
      // Caballo de cajas (cuerpo, cuello, cabeza y 4 patas) con el jinete encima.
      return {
        dueno: juntar([
          new CylinderGeometry(0.07, 0.09, 0.2, 7).translate(0, 0.42, 0), // torso del jinete
          new IcosahedronGeometry(0.07, 0).translate(0, 0.59, 0), // cabeza
          new BoxGeometry(0.2, 0.03, 0.26).translate(0, 0.3, 0), // manta de montar
        ]),
        equipo: juntar([
          new BoxGeometry(0.16, 0.13, 0.4).translate(0, 0.24, 0), // cuerpo del caballo
          new BoxGeometry(0.08, 0.16, 0.08).rotateX(-0.5).translate(0, 0.34, 0.2), // cuello
          new BoxGeometry(0.08, 0.08, 0.15).translate(0, 0.42, 0.27), // cabeza
          ...[-0.06, 0.06].flatMap((x) => [-0.14, 0.14].map((z) => new BoxGeometry(0.04, 0.18, 0.04).translate(x, 0.09, z))), // patas
          new CylinderGeometry(0.012, 0.012, 0.6, 5).rotateX(0.5).translate(0.12, 0.5, 0.08), // lanza
        ]),
      };
    case 'canoa':
      // Casco largo y fino con un flotador al costado (balancín) y un banderín del dueño.
      return {
        dueno: juntar([
          new BoxGeometry(0.07, 0.03, 0.5).translate(0, 0.06, 0), // franja del borde
          new BoxGeometry(0.012, 0.12, 0.16).translate(0, 0.25, -0.08), // banderín
        ]),
        equipo: juntar([
          new CylinderGeometry(0.085, 0.05, 0.66, 6).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(0, 0.045, 0), // casco
          new CylinderGeometry(0.025, 0.025, 0.42, 5).rotateX(Math.PI / 2).translate(0.24, 0.02, 0), // flotador
          new BoxGeometry(0.26, 0.015, 0.025).translate(0.12, 0.07, 0.1), // brazos del balancín
          new BoxGeometry(0.26, 0.015, 0.025).translate(0.12, 0.07, -0.1),
          new CylinderGeometry(0.008, 0.008, 0.22, 4).translate(0, 0.2, 0), // palo
        ]),
      };
    case 'barca':
      // Casco ancho, un mástil y una vela cuadrada del color del dueño.
      return {
        dueno: new BoxGeometry(0.3, 0.26, 0.012).translate(0, 0.36, 0.02),
        equipo: juntar([
          new BoxGeometry(0.24, 0.1, 0.52).translate(0, 0.05, 0), // casco
          new ConeGeometry(0.12, 0.16, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.6, 1).translate(0, 0.07, 0.33), // proa
          new CylinderGeometry(0.012, 0.012, 0.5, 5).translate(0, 0.33, 0), // mástil
        ]),
      };
    case 'velero':
      // Casco largo, dos mástiles y dos velas triangulares del dueño: se lee "barco grande".
      return {
        dueno: juntar([
          new ConeGeometry(0.17, 0.42, 3).scale(1, 1, 0.08).translate(0.02, 0.42, 0.1), // vela de proa
          new ConeGeometry(0.13, 0.32, 3).scale(1, 1, 0.08).translate(0.02, 0.36, -0.17), // vela de popa
        ]),
        equipo: juntar([
          new BoxGeometry(0.26, 0.12, 0.66).translate(0, 0.06, 0), // casco
          new BoxGeometry(0.22, 0.06, 0.16).translate(0, 0.15, -0.24), // castillo de popa
          new ConeGeometry(0.13, 0.18, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.6, 1).translate(0, 0.08, 0.41), // proa
          new CylinderGeometry(0.012, 0.012, 0.62, 5).translate(0, 0.42, 0.1), // mástil mayor
          new CylinderGeometry(0.01, 0.01, 0.46, 5).translate(0, 0.34, -0.17), // mástil de popa
        ]),
      };
  }
}

// --- Detalle de cada pueblo en sus unidades (DefPueblo.aspecto.detalleUnidad) --------------

/** Detalles que existen. Lo desconocido no pone nada. */
export type DetalleUnidad = 'casco' | 'panuelo' | 'plumas';
export const DETALLES: readonly DetalleUnidad[] = ['casco', 'panuelo', 'plumas'];

export function detalleUnidad(texto: string | undefined): DetalleUnidad | null {
  return DETALLES.find((d) => d === texto) ?? null;
}

/** Color fijo de cada detalle (contrasta con el color del pueblo, que va en el cuerpo). */
export const COLOR_DETALLE: Record<DetalleUnidad, string> = {
  casco: '#d7d9dc', // metal claro
  panuelo: '#2a9fd6', // azul de mar
  plumas: '#2fbf6a', // verde de selva
};

/** Altura del centro de la cabeza de cada silueta de persona (null = no lleva detalle). */
const CABEZA: Record<Silueta, number | null> = {
  colono: 0.41,
  explorador: 0.43,
  guerrero: 0.43,
  arquero: 0.43,
  jinete: 0.59,
  canoa: null,
  barca: null,
  velero: null,
};

function crearDetalle(d: DetalleUnidad, y: number): BufferGeometry {
  switch (d) {
    case 'casco':
      // Media esfera sobre la cabeza con una cresta: se ve de lejos.
      return juntar([
        new SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, y + 0.005, 0),
        new BoxGeometry(0.025, 0.06, 0.16).translate(0, y + 0.1, 0),
      ]);
    case 'panuelo':
      // Anillo en el cuello y una punta que cae a la espalda.
      return juntar([
        new TorusGeometry(0.075, 0.03, 4, 8).rotateX(Math.PI / 2).translate(0, y - 0.09, 0),
        new ConeGeometry(0.06, 0.14, 4).rotateX(Math.PI).translate(0, y - 0.17, -0.07),
      ]);
    case 'plumas':
      // Tres plumas (conos finos) abiertas en abanico detrás de la cabeza.
      return juntar(
        [-0.35, 0, 0.35].map((a) => new ConeGeometry(0.025, 0.2, 4).translate(0, 0.1, 0).rotateZ(a).rotateX(-0.3).translate(0, y + 0.05, -0.03)),
      );
  }
}

/**
 * Detalle de pueblo para cualquier figura: la cabeza en (0, y, z) y su tamaño relativo a la de las
 * figuras de código (los personajes horneados tienen la cabeza más grande). Geometría nueva: la
 * cachea quien la pide.
 */
export function detalleEn(d: DetalleUnidad, y: number, escala: number, z = 0): BufferGeometry {
  return crearDetalle(d, 0).scale(escala, escala, escala).translate(0, y, z);
}

const detalles = new Map<string, BufferGeometry>();
/** Geometría del detalle para esa silueta (null si la silueta no lleva). Compartida toda la partida. */
export function geometriaDetalle(s: Silueta, d: DetalleUnidad): BufferGeometry | null {
  const y = CABEZA[s];
  if (y === null) return null;
  const clave = `${s}/${d}`;
  let g = detalles.get(clave);
  if (g === undefined) {
    g = crearDetalle(d, y);
    detalles.set(clave, g);
  }
  return g;
}

// --- Banderas con emblema (DefPueblo.aspecto.emblema) ---------------------------------------

/** Emblemas que existen; lo desconocido u omitido = paño liso. */
export type Emblema = 'montana' | 'ola' | 'hoja';
export const EMBLEMAS: readonly Emblema[] = ['montana', 'ola', 'hoja'];

export function emblema(texto: string | undefined): Emblema | null {
  return EMBLEMAS.find((e) => e === texto) ?? null;
}

/** Medidas de la bandera (origen en el pie del mástil). La escala de cada instancia la agranda o achica. */
const PANO_ALTO = 0.82;
const PANO_ANCHO = 0.36;

let banderaBase: Figura | null = null;
/** Mástil (equipo, color madera clara) y paño (dueño). El emblema va aparte, en color crema. */
export function bandera(): Figura {
  banderaBase ??= {
    equipo: juntar([
      new CylinderGeometry(0.022, 0.026, 0.95, 6).translate(0, 0.475, 0),
      new IcosahedronGeometry(0.035, 0).translate(0, 0.97, 0), // remate
    ]),
    dueno: new BoxGeometry(PANO_ANCHO, 0.22, 0.025).translate(PANO_ANCHO / 2 + 0.02, PANO_ALTO, 0),
  };
  return banderaBase;
}

/** Forma del emblema, plana, a los dos lados del paño (se ve desde cualquier lado de la mesa). */
function crearEmblema(e: Emblema): BufferGeometry {
  const cx = PANO_ANCHO / 2 + 0.02;
  // scale(1.3, 1.3, 1): el emblema llena casi todo el paño (se lee de lejos).
  const lados = (g: () => BufferGeometry): BufferGeometry[] => [
    g().scale(1.3, 1.3, 1).translate(cx, PANO_ALTO, 0.016),
    g().scale(1.3, 1.3, 1).translate(cx, PANO_ALTO, -0.016),
  ];
  switch (e) {
    case 'montana':
      // Dos picos: conos de 3 lados aplastados.
      return juntar(
        lados(() =>
          juntar([
            new ConeGeometry(0.075, 0.15, 3).scale(1, 1, 0.12).translate(-0.025, -0.01, 0),
            new ConeGeometry(0.05, 0.1, 3).scale(1, 1, 0.12).translate(0.06, -0.035, 0),
          ]),
        ),
      );
    case 'ola':
      // Media vuelta de toro (la cresta) sobre una franja de mar.
      return juntar(
        lados(() =>
          juntar([
            new TorusGeometry(0.05, 0.016, 3, 8, Math.PI * 1.3).scale(1, 1, 0.3).translate(0, 0.0, 0),
            new BoxGeometry(0.2, 0.025, 0.01).translate(0, -0.065, 0),
          ]),
        ),
      );
    case 'hoja':
      // Rombo alargado y girado, con el tallo.
      return juntar(
        lados(() =>
          juntar([
            new OctahedronGeometry(0.07, 0).scale(0.55, 1.15, 0.12).rotateZ(-0.7),
            new BoxGeometry(0.012, 0.06, 0.01).rotateZ(-0.7).translate(-0.06, -0.07, 0),
          ]),
        ),
      );
  }
}

const emblemas = new Map<Emblema, BufferGeometry>();
export function geometriaEmblema(e: Emblema): BufferGeometry {
  let g = emblemas.get(e);
  if (g === undefined) {
    g = crearEmblema(e);
    emblemas.set(e, g);
  }
  return g;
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

/** Alto de la torre de la capital (sin escalar): ahí arriba va la bandera del pueblo. */
export const ALTO_TORRE = 0.62;

let torreCapital: Figura | null = null;
/** Torre de la capital: cuerpo de piedra (equipo) y techo en punta con el color del dueño. */
export function torre(): Figura {
  torreCapital ??= {
    equipo: new CylinderGeometry(0.11, 0.13, 0.42, 8).translate(0, 0.21, 0),
    dueno: new ConeGeometry(0.15, 0.2, 8).translate(0, 0.52, 0),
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
