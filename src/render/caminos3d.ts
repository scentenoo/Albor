// Caminos y puentes de la maqueta (formato 5; niveles de la etapa 4d, docs/contratos.md → "Caminos
// por niveles", parte "Render y UI").
// Cada casilla con camino (Casilla.camino o centro de ciudad: `tieneCamino`, la única definición)
// lleva una placita en el centro y un tramo hasta el borde con cada vecina que también tiene camino.
// Así dos casillas vecinas forman una línea continua. Donde hay camino y río, va un puente.
// Cada tramo se dibuja con el MENOR nivel de sus dos casillas (los rieles solo existen donde las dos
// tienen tren); la placita usa el nivel de su casilla:
//   tierra = huella de tierra con dos lajas · piedra = adoquines con bordillo · tren = rieles con durmientes.
// Solo con niebla 2 (los caminos cambian en la partida). Todo low-poly de colores planos hecho con
// código (color por vértice, como las figuras).
import { BoxGeometry, CylinderGeometry, type BufferGeometry } from 'three';
import { nivelCamino, tieneCamino } from '../engine/caminos.ts';
import { hexAPixel, indiceDeHex, vecinosEnMapa } from '../engine/hex.ts';
import type { DatosJuego, EstadoNiebla, EstadoJuego, IdMundo, Mundo, NivelCamino, SoloLectura } from '../engine/types.ts';
import { juntarPartes, type Parte } from './modelos.ts';

/** Largo de un tramo: del centro de la casilla hasta el medio de su lado (apotema de la tapa). */
export const LARGO_TRAMO = 0.83;
/** En la casilla de una ciudad el tramo empieza aquí (las casas ocupan el centro). */
const INICIO_EN_CIUDAD = 0.46;

/** Los tres niveles del contrato, de menor a mayor (para recorrerlos en orden fijo). */
export const NIVELES_CAMINO: readonly NivelCamino[] = ['tierra', 'piedra', 'tren'];

const TIERRA = '#b48a5a';
const TIERRA_OSCURA = '#9c7448';
const PIEDRA = '#aaa293';
const PIEDRA_CLARA = '#c2bbad';
const MADERA = '#8a5a34';
const MADERA_OSCURA = '#6a4226';
const ADOQUIN = ['#b4ada0', '#a0998c'];
const LOSA = '#938d82';
const BORDILLO = '#7f796e';
const GRAVA = '#8f8578';
const DURMIENTE = '#6a4a30';
const RIEL = '#c8ccd2';
const VIGA = '#5a5f66';

/** Las cuatro piezas de un nivel. */
export interface GeometriasNivel {
  tramo: BufferGeometry;
  nudo: BufferGeometry;
  puente: BufferGeometry;
  nudoPuente: BufferGeometry;
}

let cache: Record<NivelCamino, GeometriasNivel> | null = null;

const caja = (ax: number, ay: number, az: number, x: number, y: number, z: number, color: string): Parte => ({
  geometria: new BoxGeometry(ax, ay, az).translate(x, y, z),
  color,
});

/** Rieles con durmientes a lo largo de x (de 0 a L), con la base de los durmientes en `y`. */
function via(L: number, y: number, durmientes: number): Parte[] {
  const partes: Parte[] = [];
  for (let k = 0; k < durmientes; k++) {
    const x = ((k + 0.5) / durmientes) * L;
    partes.push(caja(0.035, 0.012, 0.16, x, y + 0.006, 0, DURMIENTE));
  }
  partes.push(caja(L, 0.016, 0.014, L / 2, y + 0.02, -0.045, RIEL), caja(L, 0.016, 0.014, L / 2, y + 0.02, 0.045, RIEL));
  return partes;
}

/**
 * Geometrías (se arman una vez). Los tramos van de x = 0 a x = LARGO_TRAMO a lo largo de +x;
 * la pieza se gira hacia la vecina y se escala en x si es más corta (casilla con ciudad).
 * Triángulos aprox. por tramo: tierra 36, piedra 156, tren 108; puentes 120–250.
 */
export function geometriasCamino(): Record<NivelCamino, GeometriasNivel> {
  if (cache !== null) return cache;
  const L = LARGO_TRAMO;

  // --- Tierra (como en la 4c) ---
  const tierra: GeometriasNivel = {
    tramo: juntarPartes([
      // Franja de tierra apisonada, apenas sobre la casilla, con dos lajas encajadas.
      caja(L, 0.022, 0.2, L / 2, 0.011, 0, TIERRA),
      caja(0.11, 0.03, 0.11, 0.3, 0.015, -0.035, PIEDRA),
      caja(0.1, 0.03, 0.1, 0.6, 0.015, 0.04, PIEDRA_CLARA),
    ]),
    nudo: juntarPartes([{ geometria: new CylinderGeometry(0.16, 0.17, 0.026, 6).translate(0, 0.013, 0), color: TIERRA_OSCURA }]),
    // Puente de madera: tablero, tres listones, baranda a los dos lados y postes.
    puente: juntarPartes([
      caja(L, 0.035, 0.26, L / 2, 0.05, 0, MADERA),
      ...[0.2, 0.45, 0.7].map((x) => caja(0.035, 0.04, 0.27, x, 0.052, 0, MADERA_OSCURA)),
      ...[-0.12, 0.12].map((z) => caja(L, 0.025, 0.025, L / 2, 0.13, z, MADERA_OSCURA)),
      ...[
        [0.08, -0.12],
        [0.08, 0.12],
        [0.74, -0.12],
        [0.74, 0.12],
      ].map(([x, z]) => caja(0.03, 0.09, 0.03, x!, 0.1, z!, MADERA_OSCURA)),
    ]),
    nudoPuente: juntarPartes([{ geometria: new CylinderGeometry(0.18, 0.18, 0.04, 6).translate(0, 0.05, 0), color: MADERA }]),
  };

  // --- Piedra: calzada de adoquines con bordillo ---
  const adoquines: Parte[] = [];
  for (let k = 0; k < 5; k++) {
    for (let f = 0; f < 2; f++) {
      const x = 0.09 + k * 0.165 + (f === 1 ? 0.06 : 0);
      if (x > L - 0.05) continue;
      adoquines.push(caja(0.13, 0.012, 0.072, x, 0.028, f === 0 ? -0.042 : 0.042, ADOQUIN[(k + f) % 2]!));
    }
  }
  const piedra: GeometriasNivel = {
    tramo: juntarPartes([caja(L, 0.024, 0.22, L / 2, 0.012, 0, LOSA), ...adoquines, caja(L, 0.032, 0.024, L / 2, 0.016, -0.11, BORDILLO), caja(L, 0.032, 0.024, L / 2, 0.016, 0.11, BORDILLO)]),
    nudo: juntarPartes([
      { geometria: new CylinderGeometry(0.19, 0.2, 0.028, 6).translate(0, 0.014, 0), color: BORDILLO },
      { geometria: new CylinderGeometry(0.15, 0.15, 0.01, 6).translate(0, 0.032, 0), color: ADOQUIN[0]! },
    ]),
    // Puente de piedra: tablero, pretiles macizos y un pilar en el medio del cauce.
    puente: juntarPartes([
      caja(L, 0.04, 0.28, L / 2, 0.05, 0, '#a8a294'),
      ...adoquines.map((p) => ({ geometria: p.geometria.clone().translate(0, 0.045, 0), color: p.color })),
      caja(L, 0.06, 0.035, L / 2, 0.1, -0.125, BORDILLO),
      caja(L, 0.06, 0.035, L / 2, 0.1, 0.125, BORDILLO),
      caja(0.1, 0.12, 0.27, L / 2, -0.01, 0, '#968f82'),
    ]),
    nudoPuente: juntarPartes([{ geometria: new CylinderGeometry(0.19, 0.19, 0.045, 6).translate(0, 0.05, 0), color: '#a8a294' }]),
  };

  // --- Tren: vía con balasto, durmientes y rieles ---
  const tren: GeometriasNivel = {
    tramo: juntarPartes([caja(L, 0.02, 0.19, L / 2, 0.01, 0, GRAVA), ...via(L, 0.02, 5)]),
    nudo: juntarPartes([{ geometria: new CylinderGeometry(0.17, 0.18, 0.024, 6).translate(0, 0.012, 0), color: GRAVA }]),
    // Puente de hierro: tablero de madera, vía y vigas en celosía a los dos lados.
    puente: juntarPartes([
      caja(L, 0.03, 0.26, L / 2, 0.05, 0, '#5e4a38'),
      ...via(L, 0.065, 5),
      ...[-0.125, 0.125].flatMap((z) => [
        caja(L, 0.022, 0.02, L / 2, 0.19, z, VIGA),
        caja(L, 0.022, 0.02, L / 2, 0.075, z, VIGA),
        ...[0.04, L / 2, L - 0.04].map((x) => caja(0.02, 0.12, 0.02, x, 0.13, z, VIGA)),
        ...[0.21, L - 0.21].map((x, k) => ({ geometria: new BoxGeometry(0.4, 0.014, 0.014).rotateZ(k === 0 ? 0.32 : -0.32).translate(x, 0.13, z), color: VIGA })),
      ]),
    ]),
    nudoPuente: juntarPartes([{ geometria: new CylinderGeometry(0.18, 0.18, 0.04, 6).translate(0, 0.05, 0), color: '#5e4a38' }]),
  };

  cache = { tierra, piedra, tren };
  return cache;
}

/** Una pieza de camino ya ubicada (posición, giro alrededor de Y y largo en x). */
export interface PiezaCamino {
  x: number;
  y: number;
  z: number;
  rotY: number;
  largo: number;
  /** Índice de la casilla (para variar el tono, fijo por casilla). */
  indice: number;
}

/** Piezas de un nivel. */
export interface PiezasNivel {
  tramos: PiezaCamino[];
  nudos: PiezaCamino[];
  puentes: PiezaCamino[];
  nudosPuente: PiezaCamino[];
}

export interface Caminos {
  /** Texto que cambia solo si cambia algo de lo dibujado (para no rearmar las mallas si no hace falta). */
  clave: string;
  porNivel: Record<NivelCamino, PiezasNivel>;
  /** Por casilla: ángulos (rad, plano x-z, como los ríos) de sus tramos, para dejar libre el decorado. */
  angulos: Map<number, number[]>;
}

const vacio = (): PiezasNivel => ({ tramos: [], nudos: [], puentes: [], nudosPuente: [] });

export function piezasDeCaminos(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
): Caminos {
  const n = mundo.casillas.length;
  // con[i] = la casilla se ve (niebla 2), es tierra y tiene camino. orden[i] = posición de su nivel.
  const con: boolean[] = new Array<boolean>(n).fill(false);
  const orden: number[] = new Array<number>(n).fill(0);
  const ciudad: boolean[] = new Array<boolean>(n).fill(false);
  for (const c of Object.values(estado.ciudades)) {
    if (c.mundo !== idMundo) continue;
    const i = indiceDeHex(mundo, c.posicion);
    if (i !== null) ciudad[i] = true;
  }
  mundo.casillas.forEach((c, i) => {
    if (nivel(i) !== 2) return;
    if (datos.terrenos[c.terreno]?.esAgua ?? true) return;
    // Atajo: sin Casilla.camino ni ciudad no hay camino (tieneCamino buscaría ciudades en vano).
    if (!c.camino && !ciudad[i]) return;
    const lugar = { mundo: idMundo, hex: c.hex };
    con[i] = tieneCamino(estado, lugar);
    if (con[i]) orden[i] = Math.max(0, NIVELES_CAMINO.indexOf(nivelCamino(datos, estado, lugar) ?? 'tierra'));
  });

  const salida: Caminos = { clave: '', porNivel: { tierra: vacio(), piedra: vacio(), tren: vacio() }, angulos: new Map() };
  const partesClave: string[] = [];
  mundo.casillas.forEach((c, i) => {
    if (!con[i]) return;
    const centro = hexAPixel(c.hex, 1);
    const y = Math.max(alturas[i] ?? 0, 0);
    const puente = c.rio && !ciudad[i];
    const angulos: number[] = [];
    let mascara = 0; // qué vecinas tienen camino (bit k = vecina k), para la clave
    let niveles = ''; // nivel de cada tramo, para la clave
    vecinosEnMapa(mundo, c.hex).forEach((v, k) => {
      const j = indiceDeHex(mundo, v);
      if (j === null || !con[j]) return;
      mascara |= 1 << k;
      // El tramo usa el menor nivel de sus dos casillas.
      const nivelTramo = NIVELES_CAMINO[Math.min(orden[i]!, orden[j]!)]!;
      niveles += nivelTramo[0];
      const piezas = salida.porNivel[nivelTramo];
      const p = hexAPixel(v, 1);
      const dx = p.x - centro.x;
      const dz = p.y - centro.y;
      angulos.push(Math.atan2(dz, dx));
      // Giro alrededor de Y que lleva el eje +x hacia la vecina (como los ríos).
      const rotY = Math.atan2(-dz, dx);
      if (ciudad[i]) {
        // Desde el borde de las casas hasta el lado de la casilla.
        const largo = (LARGO_TRAMO - INICIO_EN_CIUDAD) / LARGO_TRAMO;
        const d = INICIO_EN_CIUDAD / Math.hypot(dx, dz);
        piezas.tramos.push({ x: centro.x + dx * d, y, z: centro.y + dz * d, rotY, largo, indice: i });
      } else {
        (puente ? piezas.puentes : piezas.tramos).push({ x: centro.x, y, z: centro.y, rotY, largo: 1, indice: i });
      }
    });
    if (!ciudad[i]) {
      // Sin vecinas con camino queda solo la placita (un poco más grande: se nota que hay algo).
      const escala = angulos.length === 0 ? 1.35 : 1;
      const piezas = salida.porNivel[NIVELES_CAMINO[orden[i]!]!];
      (puente ? piezas.nudosPuente : piezas.nudos).push({ x: centro.x, y, z: centro.y, rotY: 0, largo: escala, indice: i });
      salida.angulos.set(i, angulos);
    }
    partesClave.push(`${i}:${mascara}${niveles}${orden[i]}${puente ? 'p' : ''}${ciudad[i] ? 'c' : ''}`);
  });
  salida.clave = partesClave.join(',');
  return salida;
}
