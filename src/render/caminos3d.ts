// Caminos y puentes de la maqueta (formato 5, docs/contratos.md → "Render y UI" de caminos).
// Cada casilla con camino (Casilla.camino o centro de ciudad: `tieneCamino`, la única definición)
// lleva una placita de tierra en el centro y un tramo hasta el borde con cada vecina que también
// tiene camino. Así dos casillas vecinas forman una línea continua. Donde hay camino y río, el
// camino es de madera: un puente con baranda. Solo con niebla 2 (los caminos cambian en la partida).
// Todo es low-poly de colores planos hecho con código (color por vértice, como las figuras).
import { BoxGeometry, CylinderGeometry, type BufferGeometry } from 'three';
import { tieneCamino } from '../engine/caminos.ts';
import { hexAPixel, indiceDeHex, vecinosEnMapa } from '../engine/hex.ts';
import type { DatosJuego, EstadoNiebla, EstadoJuego, IdMundo, Mundo, SoloLectura } from '../engine/types.ts';
import { juntarPartes } from './modelos.ts';

/** Largo de un tramo: del centro de la casilla hasta el medio de su lado (apotema de la tapa). */
export const LARGO_TRAMO = 0.83;
/** En la casilla de una ciudad el tramo empieza aquí (las casas ocupan el centro). */
const INICIO_EN_CIUDAD = 0.46;

const TIERRA = '#b48a5a';
const TIERRA_OSCURA = '#9c7448';
const PIEDRA = '#aaa293';
const PIEDRA_CLARA = '#c2bbad';
const MADERA = '#8a5a34';
const MADERA_OSCURA = '#6a4226';

let cache: { tramo: BufferGeometry; nudo: BufferGeometry; puente: BufferGeometry; nudoPuente: BufferGeometry } | null = null;

/**
 * Geometrías (se arman una vez). Los tramos van de x = 0 a x = LARGO_TRAMO a lo largo de +x;
 * la pieza se gira hacia la vecina y se escala en x si es más corta (casilla con ciudad).
 * Triángulos: tramo 36, placita 24, puente 120, placita de puente 36.
 */
export function geometriasCamino(): NonNullable<typeof cache> {
  if (cache !== null) return cache;
  const L = LARGO_TRAMO;
  const tramo = juntarPartes([
    // Franja de tierra apisonada, apenas sobre la casilla.
    { geometria: new BoxGeometry(L, 0.022, 0.2).translate(L / 2, 0.011, 0), color: TIERRA },
    // Dos lajas de piedra encajadas (asoman un poco: se leen de lejos como "camino hecho").
    { geometria: new BoxGeometry(0.11, 0.03, 0.11).translate(0.3, 0.015, -0.035), color: PIEDRA },
    { geometria: new BoxGeometry(0.1, 0.03, 0.1).translate(0.6, 0.015, 0.04), color: PIEDRA_CLARA },
  ]);
  // Placita hexagonal (6 lados, como la casilla) un poco más oscura que el camino.
  const nudo = juntarPartes([{ geometria: new CylinderGeometry(0.16, 0.17, 0.026, 6).translate(0, 0.013, 0), color: TIERRA_OSCURA }]);
  // Puente: tablero de madera sobre el agua del río, tres listones, baranda a los dos lados y postes.
  const partes = [
    { geometria: new BoxGeometry(L, 0.035, 0.26).translate(L / 2, 0.05, 0), color: MADERA },
    ...[0.2, 0.45, 0.7].map((x) => ({ geometria: new BoxGeometry(0.035, 0.04, 0.27).translate(x, 0.052, 0), color: MADERA_OSCURA })),
    ...[-0.12, 0.12].map((z) => ({ geometria: new BoxGeometry(L, 0.025, 0.025).translate(L / 2, 0.13, z), color: MADERA_OSCURA })),
    ...[
      [0.08, -0.12],
      [0.08, 0.12],
      [0.74, -0.12],
      [0.74, 0.12],
    ].map(([x, z]) => ({ geometria: new BoxGeometry(0.03, 0.09, 0.03).translate(x!, 0.1, z!), color: MADERA_OSCURA })),
  ];
  const puente = juntarPartes(partes);
  const nudoPuente = juntarPartes([{ geometria: new CylinderGeometry(0.18, 0.18, 0.04, 6).translate(0, 0.05, 0), color: MADERA }]);
  cache = { tramo, nudo, puente, nudoPuente };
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

export interface Caminos {
  /** Texto que cambia solo si cambia algo de lo dibujado (para no rearmar las mallas si no hace falta). */
  clave: string;
  tramos: PiezaCamino[];
  nudos: PiezaCamino[];
  puentes: PiezaCamino[];
  nudosPuente: PiezaCamino[];
  /** Por casilla: ángulos (rad, plano x-z, como los ríos) de sus tramos, para dejar libre el decorado. */
  angulos: Map<number, number[]>;
}

export function piezasDeCaminos(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
): Caminos {
  const n = mundo.casillas.length;
  // con[i] = la casilla se ve (niebla 2), es tierra y tiene camino.
  const con: boolean[] = new Array<boolean>(n).fill(false);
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
    con[i] = tieneCamino(estado, { mundo: idMundo, hex: c.hex });
  });

  const salida: Caminos = { clave: '', tramos: [], nudos: [], puentes: [], nudosPuente: [], angulos: new Map() };
  const partesClave: string[] = [];
  mundo.casillas.forEach((c, i) => {
    if (!con[i]) return;
    const centro = hexAPixel(c.hex, 1);
    const y = Math.max(alturas[i] ?? 0, 0);
    const puente = c.rio && !ciudad[i];
    const angulos: number[] = [];
    let mascara = 0; // qué vecinas tienen camino (bit k = vecina k), para la clave
    vecinosEnMapa(mundo, c.hex).forEach((v, k) => {
      const j = indiceDeHex(mundo, v);
      if (j === null || !con[j]) return;
      mascara |= 1 << k;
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
        salida.tramos.push({ x: centro.x + dx * d, y, z: centro.y + dz * d, rotY, largo, indice: i });
      } else {
        (puente ? salida.puentes : salida.tramos).push({ x: centro.x, y, z: centro.y, rotY, largo: 1, indice: i });
      }
    });
    if (!ciudad[i]) {
      // Sin vecinas con camino queda solo la placita (un poco más grande: se nota que hay algo).
      const escala = angulos.length === 0 ? 1.35 : 1;
      (puente ? salida.nudosPuente : salida.nudos).push({ x: centro.x, y, z: centro.y, rotY: 0, largo: escala, indice: i });
      salida.angulos.set(i, angulos);
    }
    partesClave.push(`${i}:${mascara}${puente ? 'p' : ''}${ciudad[i] ? 'c' : ''}`);
  });
  salida.clave = partesClave.join(',');
  return salida;
}
