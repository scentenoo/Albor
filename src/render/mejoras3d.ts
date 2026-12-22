// Mejoras que transforman la casilla (etapa 4d, pedido de Samir: "solo una cerca o nada, muy feo").
// Cada mejora es una escenita low-poly que ocupa la casilla entera: la granja son surcos de trigo con
// un granero, el pastizal un corral con animales, la mina una boca con vigas, rieles y vagoneta…
// La flora de la casilla se quita (el aserradero deja dos árboles: bosque ralo).
//
// Cómo se dibuja barato: la escena NO es una geometría por casilla. Se arma con PIEZAS repetidas
// (un surco, un granero, un frutal, un tramo de cerca…); cada tipo de pieza es una sola geometría con
// color por vértice y un solo InstancedMesh para todo el mapa (una llamada de dibujo por tipo).
// Así los surcos pueden cortarse donde pasa un camino y los frutales saltarse el centro (unidades).
//
// Orientación: el hexágono tiene las puntas arriba y abajo (eje z); los caminos salen hacia el medio
// de cada lado (ángulos 0°, 60°, 120°…) y las esquinas quedan en 30°, 90°, 150°… Lo alto (granero,
// cabaña, pared de la cantera, boca de la mina) va ATRÁS (z negativa, la esquina de 270°): ahí no
// pasa ningún camino y no tapa a las unidades, porque la cámara mira desde +z.
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  type BufferGeometry,
} from 'three';
import { azarDecorativo } from './aspecto.ts';
import type { PiezaDecorado } from './decorado.ts';
import { colocar, geometriaCargada, juntarColoreadas, juntarPartes, pintar, type IdModelo, type Parte } from './modelos.ts';

/** Mejoras con escena propia (ids de src/data/mejoras.json). Las demás se dibujan con la cerca de antes. */
export const MEJORAS_3D = ['granja', 'pastizal', 'plantacion', 'pesqueria', 'aserradero', 'cantera', 'mina'] as const;
export type Mejora3d = (typeof MEJORAS_3D)[number];
export function esMejora3d(id: string): id is Mejora3d {
  return (MEJORAS_3D as readonly string[]).includes(id);
}

/** Tipos de pieza (cada uno = una geometría = un InstancedMesh). */
export const PIEZAS_MEJORA = [
  'suelo',
  'surco',
  'granero',
  'frutal',
  'fruta',
  'cerca',
  'poste',
  'bebedero',
  'cobertizo',
  'muelle',
  'barca',
  'boya',
  'cabana',
  'tocon',
  'troncos',
  'tablas',
  'cantera',
  'bloques',
  'mina',
  'riel',
  'vagoneta',
  'carga',
] as const;
export type PiezaMejora = (typeof PIEZAS_MEJORA)[number];

/**
 * Piezas que toman el color de la instancia (su geometría va en blanco): la fruta de la plantación,
 * la carga de la vagoneta (según el recurso) y las boyas (rojas y blancas alternadas).
 */
export const PIEZAS_CON_COLOR: ReadonlySet<PiezaMejora> = new Set<PiezaMejora>(['suelo', 'fruta', 'carga', 'boya']);

/**
 * Suelo propio de cada mejora: un hexágono finito sobre la tapa (tierra arada, grava de cantera,
 * tierra de mina…). Es lo que más "transforma" la casilla vista de lejos, y cuesta 24 triángulos.
 */
const SUELO: Partial<Record<Mejora3d, string>> = {
  granja: '#a07a48',
  plantacion: '#7a6640',
  aserradero: '#a88a5e',
  cantera: '#bdb5a4',
  mina: '#75655a',
};

/** Una pieza ya ubicada, relativa al centro de su casilla. */
export interface PiezaDeMejora {
  tipo: PiezaMejora;
  dx: number;
  dz: number;
  /** Altura sobre la tapa de la casilla (0 casi siempre). */
  dy?: number;
  rotY: number;
  /** Escala en x (los surcos, rieles y tramos de cerca se estiran a su largo). */
  largo?: number;
  escala?: number;
  /** Color de la instancia (solo PIEZAS_CON_COLOR). */
  color?: string;
}

/** Animal del corral (se dibuja con la fauna de Quaternius, que "respira"). */
export interface AnimalDeMejora {
  modelo: IdModelo;
  dx: number;
  dz: number;
  rotY: number;
}

export interface EscenaMejora {
  piezas: PiezaDeMejora[];
  animales: AnimalDeMejora[];
}

/** Qué sabe el dibujo de la casilla para armar la escena. */
export interface CasillaMejora {
  mejora: Mejora3d;
  indice: number;
  semilla: number;
  terreno: string;
  /** Recurso de la casilla (null = sin recurso). */
  recurso: string | null;
  /** Ángulos (rad, plano x-z, atan2(dz, dx)) de los tramos de camino o río que salen del centro (null = ninguno). */
  caminos: readonly number[] | null;
  /** Ángulo hacia la primera vecina de tierra (para el muelle); null = mar abierto. */
  haciaTierra: number | null;
}

// --- Medidas -----------------------------------------------------------------------------------

/** Radio de la tapa de la casilla (mapa3d.ts: RADIO_CASILLA). */
const R = 0.955;
const RAIZ3 = Math.sqrt(3);
/** Medio ancho del hexágono (puntas en z) a la altura z, con un margen hacia adentro. */
function medioAncho(z: number, margen: number): number {
  const r = R - margen;
  const a = Math.abs(z);
  if (a >= r) return 0;
  return a <= r / 2 ? (r * RAIZ3) / 2 : (r - a) * RAIZ3;
}
/** Radio libre del centro (ahí se para la unidad). */
const CENTRO_UNIDAD = 0.24;
/** Medio ancho de la franja de un camino (caminos3d.ts: 0.2 de ancho) más un poco de aire. */
const MEDIO_CAMINO = 0.13;

/** Distancia del punto al tramo que sale del centro con ángulo `a` (largo 0.87). */
function distanciaATramo(dx: number, dz: number, a: number): number {
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  const t = Math.max(0, Math.min(0.87, dx * ux + dz * uz));
  return Math.hypot(dx - ux * t, dz - uz * t);
}
function enCamino(dx: number, dz: number, radio: number, caminos: readonly number[] | null): boolean {
  if (caminos === null) return false;
  if (Math.hypot(dx, dz) < 0.2 + radio) return true; // placita del centro
  return caminos.some((a) => distanciaATramo(dx, dz, a) < MEDIO_CAMINO + radio);
}

// --- Colores -----------------------------------------------------------------------------------

const TIERRA_SURCO = '#8a6236';
const TRIGO = ['#e2b84a', '#d4a43a'];
const MADERA = '#8a5a34';
const MADERA_OSCURA = '#5e3e26';
const MADERA_CLARA = '#b07a48';
const TECHO = '#6b3e2a';
const PARED_GRANERO = '#b0472f';
const BLANCO = '#efe4cf';
const PIEDRA = ['#a8a090', '#b8b0a0', '#c8c0b0', '#968e80'];
const ACERO = '#b8bec6';
const HIERRO = '#5a5f66';

/** Color de la fruta de la plantación según el recurso (sin recurso: naranjas). */
const FRUTA_DE: Record<string, string> = { frutos: '#e0503a', especias: '#ff7a1a', tintes: '#c43a9a', seda: '#f4eef0' };
/** Color de la carga de la vagoneta según lo que se saca de la mina. */
const CARGA_DE: Record<string, string> = { hierro: '#9aa2ac', carbon: '#2e2e34', gemas: '#9a4ae0', sal: '#f2f4f6', salitre: '#efe8d6' };

// --- Geometrías de las piezas ---------------------------------------------------------------------

/** Prisma triangular a lo largo de x con la arista arriba (lomo de trigo, techo a dos aguas). */
function prisma(radio: number, largo: number): BufferGeometry {
  // CylinderGeometry de 3 lados = prisma; acostado en x y girado para que una arista mire arriba.
  return new CylinderGeometry(radio, radio, largo, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
}
/** Modelo horneado si llegó (Resource Bits), si no la figura de código. */
function modeloO(id: string, reemplazo: () => BufferGeometry): BufferGeometry {
  return geometriaCargada(id) ?? reemplazo();
}

function crearGeometria(t: PiezaMejora): BufferGeometry {
  switch (t) {
    case 'suelo':
      // Hexágono con las puntas en z, como la casilla (CylinderGeometry pone el vértice 0 en +z).
      return pintar(new CylinderGeometry(0.8, 0.8, 0.005, 6).translate(0, 0.0025, 0), '#ffffff');
    case 'surco':
      // Surco de largo 1 en x (se estira al ancho de la casilla): lomo de tierra + lomo de trigo.
      return juntarPartes([
        { geometria: new BoxGeometry(1, 0.02, 0.075).translate(0, 0.01, 0), color: TIERRA_SURCO },
        { geometria: prisma(0.032, 0.97).scale(1, 1.15, 1).translate(0, 0.036, 0), color: TRIGO[0]! },
      ]);
    case 'granero':
      // Granero rojo con techo a dos aguas, puerta clara y un silo con su gorro.
      return juntarPartes([
        { geometria: new BoxGeometry(0.26, 0.15, 0.17).translate(0, 0.075, 0), color: PARED_GRANERO },
        { geometria: prisma(0.13, 0.3).scale(1, 0.8, 1.4).translate(0, 0.2, 0), color: TECHO },
        { geometria: new BoxGeometry(0.08, 0.1, 0.012).translate(0, 0.05, 0.088), color: BLANCO },
        { geometria: new BoxGeometry(0.012, 0.1, 0.014).translate(0, 0.05, 0.09), color: PARED_GRANERO },
        { geometria: new CylinderGeometry(0.055, 0.055, 0.24, 7).translate(0.2, 0.12, 0.02), color: '#d8d0c0' },
        { geometria: new ConeGeometry(0.062, 0.07, 7).translate(0.2, 0.275, 0.02), color: '#8a5a3a' },
        // Un fardo de paja al lado.
        { geometria: new CylinderGeometry(0.035, 0.035, 0.07, 7).rotateZ(Math.PI / 2).translate(-0.19, 0.035, 0.06), color: '#e0c060' },
      ]);
    case 'frutal':
      return juntarPartes([
        { geometria: new CylinderGeometry(0.012, 0.017, 0.07, 4, 1, true).translate(0, 0.035, 0), color: '#6e4b30' },
        { geometria: new IcosahedronGeometry(0.062, 0).scale(1, 0.9, 1).translate(0, 0.1, 0), color: '#3f7f3a' },
      ]);
    case 'fruta':
      // Tres frutas en la copa del frutal (en blanco: toman el color del recurso).
      return pintar(
        juntarPartes(
          [
            [0.045, 0.11, 0.03],
            [-0.04, 0.085, 0.04],
            [0.0, 0.135, -0.045],
          ].map(([x, y, z]) => ({ geometria: new OctahedronGeometry(0.017, 0).translate(x!, y!, z!), color: '#ffffff' })),
        ),
        '#ffffff',
      );
    case 'cerca':
      // Tramo de cerca de largo 1 en x (dos travesaños); los postes van aparte.
      return juntarPartes([
        { geometria: new BoxGeometry(1, 0.012, 0.012).translate(0, 0.045, 0), color: MADERA_CLARA },
        { geometria: new BoxGeometry(1, 0.012, 0.012).translate(0, 0.08, 0), color: MADERA_CLARA },
      ]);
    case 'poste':
      return juntarPartes([{ geometria: new BoxGeometry(0.02, 0.1, 0.02).translate(0, 0.05, 0), color: MADERA }]);
    case 'bebedero':
      return juntarPartes([
        { geometria: new BoxGeometry(0.17, 0.045, 0.065).translate(0, 0.0225, 0), color: MADERA },
        { geometria: new BoxGeometry(0.15, 0.006, 0.047).translate(0, 0.045, 0), color: '#5aa8d8' },
        // Montón de heno al lado.
        { geometria: new DodecahedronGeometry(0.045, 0).scale(1.2, 0.6, 1).translate(0.14, 0.015, 0.02), color: '#d8b850' },
      ]);
    case 'cobertizo':
      // Techo inclinado sobre cuatro postes, con fardos debajo.
      return juntarPartes([
        ...[
          [-0.1, -0.06, 0.13],
          [0.1, -0.06, 0.13],
          [-0.1, 0.06, 0.09],
          [0.1, 0.06, 0.09],
        ].map(([x, z, alto]) => ({ geometria: new BoxGeometry(0.018, alto!, 0.018).translate(x!, alto! / 2, z!), color: MADERA_OSCURA })),
        { geometria: new BoxGeometry(0.25, 0.014, 0.17).rotateX(0.32).translate(0, 0.115, 0), color: TECHO },
        { geometria: new BoxGeometry(0.08, 0.05, 0.06).translate(-0.04, 0.025, -0.01), color: '#e0c060' },
        { geometria: new BoxGeometry(0.07, 0.05, 0.06).translate(0.05, 0.025, 0.0), color: '#d8b850' },
      ]);
    case 'muelle': {
      // Muelle de largo 0.62 en +x (desde el borde de la casilla hacia el centro): tablas, pilotes
      // que se hunden en el agua, un tendedero con la red y un cesto de pescado.
      const partes: Parte[] = [
        { geometria: new BoxGeometry(0.62, 0.025, 0.14).translate(0, 0.065, 0), color: '#9a6a3e' },
        ...[-0.2, 0.0, 0.2].map((x) => ({ geometria: new BoxGeometry(0.02, 0.028, 0.145).translate(x, 0.067, 0), color: MADERA_OSCURA })),
        ...[
          [-0.27, -0.075],
          [-0.27, 0.075],
          [0.05, -0.075],
          [0.05, 0.075],
        ].map(([x, z]) => ({ geometria: new CylinderGeometry(0.014, 0.014, 0.2, 5).translate(x!, -0.02, z!), color: MADERA_OSCURA })),
        // Tendedero: dos varas y la red colgada (más un flotador de corcho).
        { geometria: new CylinderGeometry(0.006, 0.006, 0.14, 4).translate(0.18, 0.14, -0.06), color: MADERA_OSCURA },
        { geometria: new CylinderGeometry(0.006, 0.006, 0.14, 4).translate(0.18, 0.14, 0.06), color: MADERA_OSCURA },
        { geometria: new BoxGeometry(0.006, 0.08, 0.12).translate(0.18, 0.15, 0), color: '#3e5a5a' },
        { geometria: new BoxGeometry(0.012, 0.012, 0.13).translate(0.18, 0.2, 0), color: '#c8a060' },
        { geometria: new BoxGeometry(0.055, 0.035, 0.05).translate(-0.05, 0.095, 0.035), color: '#c8a060' },
        { geometria: new BoxGeometry(0.045, 0.006, 0.04).translate(-0.05, 0.114, 0.035), color: '#b8c8d0' },
      ];
      return juntarPartes(partes);
    }
    case 'barca':
      // Barca amarrada: casco, borda oscura, proa en punta y un mástil corto.
      return juntarPartes([
        { geometria: new BoxGeometry(0.18, 0.05, 0.085).translate(0, 0.03, 0), color: '#b8643a' },
        { geometria: new ConeGeometry(0.06, 0.08, 4).rotateY(Math.PI / 4).scale(1, 1, 0.7).rotateZ(-Math.PI / 2).translate(0.13, 0.035, 0), color: '#b8643a' },
        { geometria: new BoxGeometry(0.16, 0.008, 0.065).translate(0, 0.056, 0), color: '#5e3e26' },
        { geometria: new CylinderGeometry(0.006, 0.006, 0.16, 4).translate(0.02, 0.13, 0), color: '#efe4cf' },
        { geometria: new BoxGeometry(0.004, 0.08, 0.06).translate(0.02, 0.15, 0.03).rotateY(0.3), color: '#f4ecd8' },
      ]);
    case 'boya':
      return pintar(
        juntarPartes([
          { geometria: new OctahedronGeometry(0.026, 0).scale(1, 0.9, 1).translate(0, 0.02, 0), color: '#ffffff' },
          { geometria: new CylinderGeometry(0.004, 0.004, 0.05, 3).translate(0, 0.06, 0), color: '#ffffff' },
        ]),
        '#ffffff',
      );
    case 'cabana':
      // Cabaña de troncos con techo a dos aguas y la sierra: mesa con una hoja redonda de pie.
      return juntarPartes([
        { geometria: new BoxGeometry(0.22, 0.12, 0.15).translate(0, 0.06, 0), color: '#9a6a3e' },
        ...[0.03, 0.07, 0.11].map((y) => ({ geometria: new BoxGeometry(0.226, 0.012, 0.156).translate(0, y, 0), color: MADERA_OSCURA })),
        { geometria: prisma(0.12, 0.27).scale(1, 0.75, 1.35).translate(0, 0.165, 0), color: TECHO },
        { geometria: new BoxGeometry(0.06, 0.08, 0.01).translate(0.04, 0.04, 0.078), color: '#3a2a1e' },
        { geometria: new BoxGeometry(0.16, 0.04, 0.06).translate(0.06, 0.02, 0.15), color: MADERA },
        { geometria: new CylinderGeometry(0.045, 0.045, 0.006, 10).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(0.06, 0.06, 0.15), color: '#c8ccd0' },
        { geometria: new BoxGeometry(0.1, 0.022, 0.022).translate(0.0, 0.051, 0.15), color: '#d8b07a' },
      ]);
    case 'tocon':
      return juntarPartes([
        { geometria: new CylinderGeometry(0.034, 0.04, 0.04, 6).translate(0, 0.02, 0), color: '#7a5232' },
        { geometria: new CylinderGeometry(0.032, 0.032, 0.004, 6).translate(0, 0.041, 0), color: '#d8b07a' },
      ]);
    case 'troncos': {
      // Pila de troncos (Resource Bits si llegó; si no, cilindros).
      const log = modeloO('r-tronco', () =>
        juntarPartes([{ geometria: new CylinderGeometry(0.025, 0.025, 0.13, 7).rotateX(Math.PI / 2), color: MADERA }]).translate(0, 0.025, 0),
      );
      return juntarColoreadas([
        colocar(log, -0.03, 0, Math.PI / 2, 1),
        colocar(log, 0.03, 0, Math.PI / 2, 1),
        colocar(log, 0, 0.0, Math.PI / 2 + 0.1, 1, undefined, 0.042),
      ]);
    }
    case 'tablas':
      return colocar(
        modeloO('r-tablas', () => juntarPartes([{ geometria: new BoxGeometry(0.06, 0.03, 0.12).translate(0, 0.015, 0), color: '#d8b07a' }])),
        0,
        0,
        0,
        1,
      );
    case 'cantera': {
      // Pared de roca tallada en escalones (atrás) con marcas de corte, y escombro al pie.
      const partes: Parte[] = [
        { geometria: new BoxGeometry(0.62, 0.26, 0.13).translate(0, 0.13, -0.07), color: PIEDRA[3]! },
        { geometria: new BoxGeometry(0.5, 0.17, 0.12).translate(0.02, 0.085, 0.05), color: PIEDRA[0]! },
        { geometria: new BoxGeometry(0.34, 0.08, 0.1).translate(-0.04, 0.04, 0.15), color: PIEDRA[1]! },
        // Cortes: líneas oscuras en la cara de cada escalón.
        ...[-0.15, 0.05, 0.2].map((x) => ({ geometria: new BoxGeometry(0.008, 0.15, 0.004).translate(x, 0.09, 0.112), color: '#7a7266' })),
        ...[-0.1, 0.12].map((x) => ({ geometria: new BoxGeometry(0.008, 0.07, 0.004).translate(x, 0.04, 0.202), color: '#7a7266' })),
        { geometria: new DodecahedronGeometry(0.1, 0).scale(1.6, 0.55, 0.8).translate(-0.18, 0.26, -0.08), color: PIEDRA[3]! },
        { geometria: new DodecahedronGeometry(0.08, 0).scale(1.5, 0.5, 0.8).translate(0.2, 0.26, -0.07), color: '#8a8274' },
        // Grúa de palos con su cuerda.
        { geometria: new CylinderGeometry(0.008, 0.008, 0.34, 4).rotateZ(0.5).translate(0.3, 0.17, 0.12), color: MADERA_OSCURA },
        { geometria: new CylinderGeometry(0.003, 0.003, 0.12, 3).translate(0.22, 0.21, 0.12), color: '#d8c8a0' },
      ];
      return juntarPartes(partes);
    }
    case 'bloques':
      return colocar(
        modeloO('r-ladrillos', () =>
          juntarPartes([
            { geometria: new BoxGeometry(0.08, 0.04, 0.06).translate(-0.04, 0.02, 0), color: PIEDRA[2]! },
            { geometria: new BoxGeometry(0.08, 0.04, 0.06).translate(0.045, 0.02, 0.0), color: PIEDRA[1]! },
            { geometria: new BoxGeometry(0.08, 0.04, 0.06).translate(0, 0.06, 0), color: PIEDRA[0]! },
          ]),
        ),
        0,
        0,
        0,
        1,
      );
    case 'mina':
      // Loma de roca con la boca oscura y su marco de vigas, mirando a +z (los rieles salen por ahí).
      return juntarPartes([
        { geometria: new DodecahedronGeometry(0.26, 0).scale(1.25, 0.75, 0.85).translate(0, 0.02, -0.17), color: '#6d625a' },
        { geometria: new DodecahedronGeometry(0.14, 0).scale(1.2, 0.8, 1).translate(0.2, 0.1, -0.22), color: '#7a6e64' },
        { geometria: new BoxGeometry(0.14, 0.14, 0.03).translate(0, 0.07, 0.03), color: '#1c1612' },
        { geometria: new BoxGeometry(0.024, 0.16, 0.024).translate(-0.085, 0.08, 0.045), color: MADERA },
        { geometria: new BoxGeometry(0.024, 0.16, 0.024).translate(0.085, 0.08, 0.045), color: MADERA },
        { geometria: new BoxGeometry(0.22, 0.028, 0.034).translate(0, 0.165, 0.045), color: MADERA_OSCURA },
        // Farol colgado.
        { geometria: new BoxGeometry(0.02, 0.026, 0.02).translate(0.07, 0.135, 0.07), color: '#ffcf6a' },
      ]);
    case 'riel':
      // Vía de largo 1 en x: dos rieles finos sobre durmientes (5 por unidad de largo).
      return juntarPartes([
        ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => ({ geometria: new BoxGeometry(0.026, 0.008, 0.1).translate(x, 0.004, 0), color: MADERA_OSCURA })),
        { geometria: new BoxGeometry(1, 0.012, 0.01).translate(0, 0.014, -0.032), color: ACERO },
        { geometria: new BoxGeometry(1, 0.012, 0.01).translate(0, 0.014, 0.032), color: ACERO },
      ]);
    case 'vagoneta':
      return juntarPartes([
        { geometria: new BoxGeometry(0.13, 0.055, 0.095).translate(0, 0.05, 0), color: HIERRO },
        { geometria: new BoxGeometry(0.136, 0.01, 0.1).translate(0, 0.078, 0), color: '#7a8088' },
        ...[
          [-0.04, -0.035],
          [0.04, -0.035],
          [-0.04, 0.035],
          [0.04, 0.035],
        ].map(([x, z]) => ({ geometria: new CylinderGeometry(0.02, 0.02, 0.012, 8).rotateX(Math.PI / 2).translate(x!, 0.022, z! * 1.35), color: '#2e2e34' })),
      ]);
    case 'carga': {
      // Lo que sale de la mina, asomando de la vagoneta (en blanco: toma el color del recurso).
      const pepita = geometriaCargada('r-pepita');
      if (pepita !== null) {
        return pintar(juntarColoreadas([colocar(pepita, -0.03, 0, 0, 1, undefined, 0.065), colocar(pepita, 0.028, 0.015, 1.3, 0.9, undefined, 0.07), colocar(pepita, 0, -0.02, 2.2, 0.8, undefined, 0.08)]), '#ffffff');
      }
      return pintar(
        juntarPartes([
          { geometria: new DodecahedronGeometry(0.03, 0).translate(-0.03, 0.08, 0), color: '#ffffff' },
          { geometria: new DodecahedronGeometry(0.026, 0).translate(0.03, 0.082, 0.015), color: '#ffffff' },
          { geometria: new DodecahedronGeometry(0.022, 0).translate(0, 0.095, -0.02), color: '#ffffff' },
        ]),
        '#ffffff',
      );
    }
  }
}

const geometrias = new Map<PiezaMejora, BufferGeometry>();
/** Geometría de la pieza (una vez; `olvidarMejoras` las rehace cuando llegan los modelos). */
export function geometriaPiezaMejora(t: PiezaMejora): BufferGeometry {
  let g = geometrias.get(t);
  if (g === undefined) geometrias.set(t, (g = crearGeometria(t)));
  return g;
}
export function olvidarMejoras(): void {
  for (const g of geometrias.values()) g.dispose();
  geometrias.clear();
}

// --- Escena de cada mejora --------------------------------------------------------------------

/** Ángulo de rotación (rotY de Three.js) que lleva el eje +x hacia el ángulo `a` del plano (atan2(dz, dx)). */
const rotHacia = (a: number): number => -a;

/**
 * Las piezas de la mejora en esta casilla. Determinista (azarDecorativo): el mismo mapa siempre se
 * ve igual. Lo bajo (surcos, rieles) puede pasar bajo la unidad; lo alto nunca va en el centro.
 */
export function escenaDeMejora(c: CasillaMejora): EscenaMejora {
  const piezas: PiezaDeMejora[] = [];
  const animales: AnimalDeMejora[] = [];
  const z = (canal: number): number => azarDecorativo(c.indice, c.semilla, 900 + canal);
  const libre = (dx: number, dz: number, radio: number, centro = true): boolean =>
    !enCamino(dx, dz, radio, c.caminos) && (!centro || Math.hypot(dx, dz) > CENTRO_UNIDAD + radio);

  const suelo = SUELO[c.mejora];
  if (suelo !== undefined) piezas.push({ tipo: 'suelo', dx: 0, dz: 0, rotY: 0, color: suelo });

  switch (c.mejora) {
    case 'granja': {
      // Surcos a lo ancho de la casilla, cortados donde pasa un camino. Atrás, el granero.
      for (let zz = -0.3; zz <= 0.66; zz += 0.12) {
        const ancho = medioAncho(zz, 0.14);
        if (ancho < 0.08) continue;
        // Tramos seguidos libres de camino (se recorre en pasos de 0.02, como un histograma).
        let desde: number | null = null;
        const paso = 0.02;
        for (let x = -ancho; x <= ancho + 1e-6; x += paso) {
          const ok = !enCamino(x, zz, 0.04, c.caminos) && x <= ancho;
          if (ok && desde === null) desde = x;
          const fin = !ok || x + paso > ancho;
          if (fin && desde !== null) {
            const hasta = ok ? x : x - paso;
            const largo = hasta - desde;
            if (largo >= 0.08) piezas.push({ tipo: 'surco', dx: (desde + hasta) / 2, dz: zz, rotY: 0, largo });
            desde = null;
          }
        }
      }
      piezas.push({ tipo: 'granero', dx: -0.04, dz: -0.55, rotY: 0 });
      break;
    }
    case 'pastizal': {
      // Corral: cerca sobre un hexágono de radio 0.64 (postes en esquinas y en el medio de cada lado),
      // con portones donde pasa un camino. Bebedero, cobertizo atrás y animales adentro.
      const rc = 0.64;
      const esquinas = Array.from({ length: 6 }, (_, k) => {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        return { x: Math.cos(a) * rc, z: Math.sin(a) * rc };
      });
      for (let k = 0; k < 6; k++) {
        const a = esquinas[k]!;
        const b = esquinas[(k + 1) % 6]!;
        // Dos medios lados por lado (así un camino que cruza el medio deja un portón).
        const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        piezas.push({ tipo: 'poste', dx: a.x, dz: a.z, rotY: 0 });
        const cruza = enCamino(m.x, m.z, 0.02, c.caminos);
        if (!cruza) piezas.push({ tipo: 'poste', dx: m.x, dz: m.z, rotY: 0 });
        for (const [p, q] of [
          [a, m],
          [m, b],
        ] as const) {
          // Medio lado de cerca, salvo el que toca el camino (portón abierto).
          const cx = (p.x + q.x) / 2;
          const cz = (p.z + q.z) / 2;
          if (cruza && Math.hypot(cx - m.x, cz - m.z) < 0.2) continue;
          piezas.push({ tipo: 'cerca', dx: cx, dz: cz, rotY: rotHacia(Math.atan2(q.z - p.z, q.x - p.x)), largo: Math.hypot(q.x - p.x, q.z - p.z) });
        }
      }
      piezas.push({ tipo: 'cobertizo', dx: 0.02, dz: -0.44, rotY: 0 });
      piezas.push({ tipo: 'bebedero', dx: -0.34, dz: -0.12, rotY: 0.5 });
      const especies: IdModelo[] =
        c.recurso === 'caballos' ? ['caballo', 'caballo', 'oveja'] : c.terreno === 'tundra' ? ['oveja', 'oveja', 'oveja'] : c.terreno === 'desierto' ? ['caballo', 'oveja', 'oveja'] : ['vaca', 'oveja', 'oveja'];
      const lugares = [
        { dx: -0.3, dz: 0.16 },
        { dx: 0.3, dz: -0.18 },
        { dx: -0.02, dz: 0.42 },
      ];
      lugares.forEach((l, k) => {
        if (!libre(l.dx, l.dz, 0.08)) return;
        animales.push({ modelo: especies[k]!, dx: l.dx, dz: l.dz, rotY: z(k) * Math.PI * 2 });
      });
      break;
    }
    case 'plantacion': {
      // Frutales en hileras (tresbolillo), sin el centro ni los caminos. La fruta toma el color del recurso.
      const fruta = (c.recurso !== null ? FRUTA_DE[c.recurso] : undefined) ?? '#f0a030';
      let fila = 0;
      for (let zz = -0.5; zz <= 0.62; zz += 0.2, fila++) {
        const ancho = medioAncho(zz, 0.2);
        const corrido = fila % 2 === 0 ? 0 : 0.1;
        for (let x = -ancho + corrido; x <= ancho; x += 0.2) {
          if (!libre(x, zz, 0.06)) continue;
          const rot = z(fila * 13 + Math.round(x * 50)) * Math.PI * 2;
          piezas.push({ tipo: 'frutal', dx: x, dz: zz, rotY: rot });
          piezas.push({ tipo: 'fruta', dx: x, dz: zz, rotY: rot, color: fruta });
        }
      }
      break;
    }
    case 'pesqueria': {
      // Muelle desde el borde hacia la tierra más cercana (si no hay, mar abierto: hacia atrás).
      const a = c.haciaTierra ?? -Math.PI / 2 + Math.PI / 3;
      const ux = Math.cos(a);
      const uz = Math.sin(a);
      // Centro del muelle a 0.56 del centro (largo 0.8: de 0.16 hasta tocar la orilla); el centro queda
      // libre para un barco.
      piezas.push({ tipo: 'muelle', dx: ux * 0.56, dz: uz * 0.56, rotY: rotHacia(a), escala: 1.3 });
      // La barca amarrada a un costado del muelle.
      const px = -uz;
      const pz = ux;
      piezas.push({ tipo: 'barca', dx: ux * 0.44 + px * 0.2, dz: uz * 0.44 + pz * 0.2, rotY: rotHacia(a + Math.PI), escala: 1.35 });
      // Boyas que marcan las redes, del otro lado.
      [0.9, 2.1, 3.3].forEach((d, k) => {
        const b = a + Math.PI + (d - 2.1) * 0.6;
        const r = 0.42 + k * 0.05;
        piezas.push({ tipo: 'boya', dx: Math.cos(b) * r, dz: Math.sin(b) * r, rotY: 0, escala: 1.3, color: k % 2 === 0 ? '#e0503a' : '#f4f0e8' });
      });
      break;
    }
    case 'aserradero': {
      piezas.push({ tipo: 'cabana', dx: -0.04, dz: -0.52, rotY: 0 });
      piezas.push({ tipo: 'troncos', dx: -0.42, dz: -0.18, rotY: 0.5 });
      piezas.push({ tipo: 'tablas', dx: 0.38, dz: -0.26, rotY: -0.4 });
      // Tocones repartidos (donde estaban los árboles talados).
      const tocones = [
        [-0.32, 0.18],
        [-0.1, 0.46],
        [0.22, 0.44],
        [0.46, 0.08],
        [-0.5, -0.02],
        [0.08, -0.32],
      ];
      tocones.forEach(([x, zz], k) => {
        if (libre(x!, zz!, 0.04)) piezas.push({ tipo: 'tocon', dx: x!, dz: zz!, rotY: z(20 + k) * 6.28, escala: 0.85 + z(30 + k) * 0.35 });
      });
      break;
    }
    case 'cantera': {
      piezas.push({ tipo: 'cantera', dx: 0, dz: -0.4, rotY: 0, escala: 1.3 });
      piezas.push({ tipo: 'bloques', dx: 0.34, dz: 0.02, rotY: -0.3, escala: 1.2 });
      piezas.push({ tipo: 'bloques', dx: -0.38, dz: 0.12, rotY: 0.6 });
      if (libre(0.1, 0.44, 0.06)) piezas.push({ tipo: 'bloques', dx: 0.1, dz: 0.44, rotY: 1.2, escala: 0.8 });
      break;
    }
    case 'mina': {
      // Boca de la mina atrás y a la derecha, mirando hacia adelante a la izquierda; los rieles salen
      // de la boca y la vagoneta queda a un lado del centro (ahí se para la unidad).
      const a = Math.PI * 0.68; // dirección de los rieles (adelante a la izquierda)
      const ux = Math.cos(a);
      const uz = Math.sin(a);
      const boca = { x: 0.16, z: -0.3 };
      piezas.push({ tipo: 'mina', dx: boca.x - ux * 0.05, dz: boca.z - uz * 0.05, rotY: rotHacia(a) + Math.PI / 2, escala: 1.25 });
      const largo = 0.72;
      piezas.push({ tipo: 'riel', dx: boca.x + (ux * largo) / 2, dz: boca.z + (uz * largo) / 2, rotY: rotHacia(a), largo });
      const v = { x: boca.x + ux * 0.56, z: boca.z + uz * 0.56 };
      const carga = (c.recurso !== null ? CARGA_DE[c.recurso] : undefined) ?? '#8a7a66';
      piezas.push({ tipo: 'vagoneta', dx: v.x, dz: v.z, rotY: rotHacia(a), escala: 1.2 });
      piezas.push({ tipo: 'carga', dx: v.x, dz: v.z, rotY: rotHacia(a), escala: 1.2, color: carga });
      // Un montón de lo extraído junto a la boca (del color del recurso) y la pila de vigas.
      piezas.push({ tipo: 'carga', dx: boca.x + 0.2, dz: boca.z + 0.16, dy: -0.06, rotY: 0.7, escala: 1.6, color: carga });
      piezas.push({ tipo: 'troncos', dx: boca.x - 0.36, dz: boca.z - 0.02, rotY: 1.1, escala: 0.8 });
      break;
    }
  }
  return { piezas, animales };
}

// --- Qué flora queda -----------------------------------------------------------------------------

/** Piezas del decorado que son partes de árboles (comparten lugar: un árbol = tronco + copa). */
const PARTES_ARBOL = new Set(['tronco', 'pino', 'nieve-pino', 'copa', 'palma-tronco', 'palma-hojas']);

/**
 * Lo que queda del decorado de la casilla con la mejora puesta. La mejora reemplaza la flora; el
 * aserradero deja hasta dos árboles adelante (bosque ralo) y la mina en la montaña deja los picos.
 */
export function floraConMejora(mejora: Mejora3d, piezas: readonly PiezaDecorado[]): PiezaDecorado[] {
  if (mejora === 'aserradero') {
    const elegidos: string[] = [];
    return piezas.filter((p) => {
      if (!PARTES_ARBOL.has(p.tipo)) return false;
      const clave = `${p.dx.toFixed(3)},${p.dz.toFixed(3)}`;
      if (elegidos.includes(clave)) return true;
      // Adelante y lejos de la cabaña, los troncos y las tablas.
      if (p.dz < 0.05 || elegidos.length >= 2) return false;
      elegidos.push(clave);
      return true;
    });
  }
  // Los picos son el relieve de la montaña (van en el borde): quedan.
  return piezas.filter((p) => p.tipo === 'pico' || p.tipo === 'nieve-pico');
}

/** Si la escena de la mejora ya muestra el recurso (la figura suelta sobra). Los peces siguen nadando. */
export function integraRecurso(mejora: string, mejoraDelRecurso: string | undefined, recurso: string): boolean {
  return esMejora3d(mejora) && mejoraDelRecurso === mejora && recurso !== 'peces';
}

