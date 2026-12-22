// Decorado de la maqueta (Etapa 4b, pase 1; docs/biblia-arte.md §4.1 y §5):
// flora y rocas por terreno, picos nevados en el borde de las montañas, espuma de costa,
// oleaje del agua (en el shader de vértices) y manchas de sombra bajo lo que está de pie.
// Todo low-poly hecho con código, sembrado con azarDecorativo (nunca Math.random): el mismo mapa
// siempre se ve igual. Cada tipo de pieza es UN InstancedMesh (una llamada de dibujo para todas).
// No se usa BatchedMesh: si el navegador no tiene WEBGL_multi_draw, Three.js lo dibuja con una
// llamada POR PIEZA (miles), y no está garantizado en Safari.
import {
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azarDecorativo } from './aspecto.ts';
import { geometriaCargada } from './modelos.ts';
import { LUGAR_RECURSO } from './recursos3d.ts';

// --- Geometrías (base en y = 0, en radios de casilla) --------------------------------------

/** Tipos de pieza del decorado. Cada uno = una geometría = un InstancedMesh. */
export const TIPOS_DECORADO = [
  'tronco',
  'pino',
  'nieve-pino',
  'copa',
  'palma-tronco',
  'palma-hojas',
  'arbusto',
  'roca',
  'pasto',
  'flor',
  'junco',
  'charco',
  'tronco-caido',
  'pico',
  'nieve-pico',
] as const;
// `typeof X[number]`: el tipo unión de los textos de la lista (como Literal[...] en Python).
export type TipoDecorado = (typeof TIPOS_DECORADO)[number];

/** Los que proyectan sombra real (la flora chica no: no se nota y cuesta). */
export const DECORADO_CON_SOMBRA: ReadonlySet<TipoDecorado> = new Set<TipoDecorado>([
  'tronco',
  'pino',
  'copa',
  'palma-tronco',
  'palma-hojas',
]);
// Los picos NO proyectan sombra: con el mapa de sombras de 1024 sobre todo el tablero dejaban
// manchas borrosas en la meseta, justo donde se paran las unidades.

/** Inclinación fija de las palmas (tronco y hojas usan la misma para que calcen). */
const INCLINACION_PALMA = 0.18;
/** Pico de montaña: cono de 5 caras. La nieve es la punta del mismo cono, apenas más ancha. */
const PICO = { radio: 0.24, alto: 0.52 };
const PUNTA_NEVADA = 0.4; // fracción de arriba del pico que va nevada
/** Pino: dos pisos de conos; la nieve cubre la punta del de arriba. */
const PINO_ARRIBA = { radio: 0.11, alto: 0.2, base: 0.2 };

// Los conos y cilindros van sin tapa (openEnded = true): la de abajo nunca se ve y así hay
// menos triángulos por pieza (se repiten miles de veces en el mapa mediano).
function crearGeometria(t: TipoDecorado): BufferGeometry {
  switch (t) {
    case 'tronco':
      return new CylinderGeometry(0.025, 0.035, 0.14, 5, 1, true).translate(0, 0.07, 0);
    case 'pino':
      return mergeGeometries([
        new ConeGeometry(0.15, 0.24, 6, 1, true).translate(0, 0.08 + 0.12, 0),
        new ConeGeometry(PINO_ARRIBA.radio, PINO_ARRIBA.alto, 6, 1, true).translate(0, PINO_ARRIBA.base + PINO_ARRIBA.alto / 2, 0),
      ]);
    case 'nieve-pino': {
      const f = 0.5; // la mitad de arriba del cono superior
      const alto = PINO_ARRIBA.alto * f;
      return new ConeGeometry(PINO_ARRIBA.radio * f * 1.12, alto + 0.004, 6, 1, true).translate(0, PINO_ARRIBA.base + PINO_ARRIBA.alto - alto / 2, 0);
    }
    case 'copa':
      return new IcosahedronGeometry(0.15, 0).scale(1, 0.9, 1).translate(0, 0.25, 0);
    case 'palma-tronco':
      return new CylinderGeometry(0.018, 0.03, 0.34, 5, 1, true).translate(0, 0.17, 0).rotateZ(INCLINACION_PALMA);
    case 'palma-hojas':
      return new ConeGeometry(0.2, 0.08, 6, 1, true).translate(0, 0.35, 0).rotateZ(INCLINACION_PALMA);
    case 'arbusto':
      return new DodecahedronGeometry(0.075, 0).scale(1, 0.75, 1).translate(0, 0.045, 0);
    case 'roca':
      // Media roca enterrada: nunca se ve "apoyada en un punto".
      return new DodecahedronGeometry(0.08, 0).scale(1.25, 0.65, 1).translate(0, 0.015, 0);
    case 'pasto': {
      const hojas = [-0.025, 0, 0.025].map((dx, k) =>
        new ConeGeometry(0.018, 0.1 - k * 0.012, 3, 1, true).translate(0, 0.05, 0).rotateZ(dx * 6).translate(dx, 0, k === 1 ? 0.015 : 0),
      );
      return mergeGeometries(hojas);
    }
    case 'flor':
      return new OctahedronGeometry(0.026, 0).translate(0, 0.045, 0);
    case 'junco': {
      const tallos = [
        [0, 0, 0.2],
        [0.03, 0.02, 0.16],
        [-0.025, 0.025, 0.18],
        [0.01, -0.03, 0.14],
      ].map(([dx, dz, alto]) => new CylinderGeometry(0.006, 0.01, alto!, 3, 1, true).translate(dx!, alto! / 2, dz!));
      return mergeGeometries(tallos);
    }
    case 'charco':
      return new CylinderGeometry(0.15, 0.15, 0.012, 7).translate(0, 0.006, 0);
    case 'tronco-caido':
      return new CylinderGeometry(0.03, 0.035, 0.28, 6).rotateZ(Math.PI / 2).translate(0, 0.028, 0);
    case 'pico':
      return new ConeGeometry(PICO.radio, PICO.alto, 5, 1, true).translate(0, PICO.alto / 2, 0);
    case 'nieve-pico': {
      const alto = PICO.alto * PUNTA_NEVADA;
      return new ConeGeometry(PICO.radio * PUNTA_NEVADA * 1.08, alto + 0.006, 5, 1, true).translate(0, PICO.alto - alto / 2, 0);
    }
  }
}

/**
 * Quita los triángulos que quedan enteros bajo el suelo (y < 0.002): las rocas van medio
 * enterradas y nadie ve sus caras de abajo. Mismo aspecto, menos triángulos por pieza.
 */
function sinCarasEnterradas(g: BufferGeometry): BufferGeometry {
  const plana = g.index === null ? g : g.toNonIndexed(); // un triángulo = 3 vértices seguidos
  const pos = plana.getAttribute('position');
  const nor = plana.getAttribute('normal');
  const quedan: number[] = [];
  const normales: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    if (pos.getY(i) < 0.002 && pos.getY(i + 1) < 0.002 && pos.getY(i + 2) < 0.002) continue;
    for (let k = i; k < i + 3; k++) {
      quedan.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      if (nor !== undefined) normales.push(nor.getX(k), nor.getY(k), nor.getZ(k));
    }
  }
  const r = new BufferGeometry();
  r.setAttribute('position', new Float32BufferAttribute(quedan, 3));
  if (nor !== undefined) r.setAttribute('normal', new Float32BufferAttribute(normales, 3));
  else r.computeVertexNormals();
  return r;
}

/** Piezas que tocan o atraviesan el suelo: se les quitan las caras enterradas. */
const CON_PARTE_ENTERRADA: ReadonlySet<TipoDecorado> = new Set<TipoDecorado>(['roca', 'arbusto', 'charco', 'tronco-caido']);

/**
 * Piezas que usan la FORMA de un modelo de KayKit Forest Nature (etapa 4d) cuando ya llegó: la roca y
 * el arbusto redondeados del kit se ven mejor que los poliedros de código y cuestan lo mismo
 * (44–48 triángulos). Solo se usa la forma: el color sigue saliendo del terreno (MATERIAL_PLANO no
 * lee el color por vértice).
 * Los árboles (pino y de copa) también vienen del kit, pero simplificados al hornear (de 336–404 a
 * ~65–90 triángulos) y CON su color por vértice (tronco naranja y copa verde): se dibujan con el
 * material de los modelos y la instancia solo los tiñe un poco (ver ARBOLES_DEL_KIT).
 */
const MODELO_DECORADO: Partial<Record<TipoDecorado, { id: string; hundir: number; escala: [number, number, number] }>> = {
  // Achatada y ancha como la de código (0.2 de ancho): el modelo viene casi cúbico.
  roca: { id: 'd-roca', hundir: 0.02, escala: [1.9, 0.85, 1.7] },
  arbusto: { id: 'd-arbusto', hundir: 0.012, escala: [1.6, 1.15, 1.6] },
};

const geometrias = new Map<TipoDecorado, BufferGeometry>();
/** Geometría del tipo (se crea una sola vez y vive todo el juego; ver olvidarDecoradoCargado). */
export function geometriaDecorado(t: TipoDecorado): BufferGeometry {
  let g = geometrias.get(t);
  if (g === undefined) {
    const kit = ARBOLES_DEL_KIT[t];
    const arbol = kit !== undefined ? geometriaCargada(kit) : null;
    if (arbol !== null) {
      geometrias.set(t, arbol);
      return arbol;
    }
    const m = MODELO_DECORADO[t];
    const cargado = m !== undefined ? geometriaCargada(m.id) : null;
    if (cargado !== null && m !== undefined) {
      // Un poco hundido (nunca "apoyado en un punto") y sin las caras que quedan bajo el suelo.
      g = sinCarasEnterradas(cargado.clone().scale(...m.escala).translate(0, -m.hundir, 0));
    } else {
      g = crearGeometria(t);
      if (CON_PARTE_ENTERRADA.has(t)) g = sinCarasEnterradas(g);
    }
    geometrias.set(t, g);
  }
  return g;
}

/** Árboles del kit: tipo de copa → modelo (trae su tronco; el 'tronco' de código sobra). */
const ARBOLES_DEL_KIT: Partial<Record<TipoDecorado, string>> = { pino: 'd-pino', copa: 'd-arbol' };
/** Tintes suaves para variar los árboles del kit (multiplican su color propio). */
const TINTES_KIT = ['#ffffff', '#e4efd8', '#d2e2c6'];
const TINTES_KIT_SELVA = ['#c8e8d0', '#b8dcc4', '#d0ecd8'];

/** Si el tipo se dibuja con su color por vértice (árbol del kit ya cargado): va con el material de modelos. */
export function decoradoConColorPropio(t: TipoDecorado): boolean {
  const id = ARBOLES_DEL_KIT[t];
  return id !== undefined && geometriaCargada(id) !== null;
}

/** Al llegar los modelos: las piezas con modelo se rehacen con él en el próximo rearmado. */
export function olvidarDecoradoCargado(): void {
  for (const t of [...Object.keys(MODELO_DECORADO), ...Object.keys(ARBOLES_DEL_KIT)] as TipoDecorado[]) geometrias.delete(t);
}

// --- Siembra por terreno -------------------------------------------------------------------

/** Una pieza de decorado relativa al centro de su casilla. */
export interface PiezaDecorado {
  tipo: TipoDecorado;
  dx: number;
  dz: number;
  rotY: number;
  escala: number;
  /** Color en hex ("#rrggbb"). */
  color: string;
  /** Radio de la mancha de sombra (0 = sin mancha). */
  mancha: number;
}

/** Qué hay en la casilla y obliga a dejar espacio libre. */
export interface Ocupacion {
  /** Hay ciudad: solo pasto/flores en el borde (las casas ocupan la casilla). */
  ciudad: boolean;
  /** Hay unidad, asentamiento o vestigio: el centro queda libre. */
  centroOcupado: boolean;
  /** Hay recurso: su figura está en LUGAR_RECURSO y queda libre alrededor. */
  recurso: boolean;
  /** Ángulos (rad, plano x-z) de los tramos de río que salen del centro. */
  rios: readonly number[] | null;
  /** Ángulos de los tramos de camino que salen del centro (formato 5); se dejan libres como el río. */
  caminos?: readonly number[] | null;
}

const VERDES_ARBOL = ['#3f7a3a', '#4c8a3c', '#356b35'];
const VERDES_SELVA = ['#1f6a46', '#2a7a4c', '#1b5e3f'];
const COLORES_FLOR = ['#f4e9a8', '#f0a0b8', '#ffffff', '#c9a6f0'];
const COLOR_TRONCO = '#6e4b30';
const COLOR_NIEVE = '#f4f7fa';

/** Radio libre del centro cuando hay unidad o algo parado ahí. */
const LIBRE_CENTRO = 0.4;
/** Lo más lejos del centro que puede ir una pieza (la tapa del hexágono tiene apotema ≈ 0.83). */
const RADIO_MAX = 0.66;

/**
 * Lugares candidatos dentro del hexágono, fijos por casilla: siempre los mismos aunque luego se
 * oculten algunos (si llega una unidad, los árboles del centro se van, los demás no se mueven).
 */
function lugares(indice: number, semilla: number, canal: number, cuantos: number, rMin: number, rMax: number, separacion: number): { dx: number; dz: number; r: number }[] {
  const salida: { dx: number; dz: number; r: number }[] = [];
  for (let intento = 0; intento < cuantos * 6 && salida.length < cuantos; intento++) {
    const a = azarDecorativo(indice, semilla, canal * 97 + intento * 2) * Math.PI * 2;
    // raíz cuadrada: reparte parejo en el área (si no, se amontonan en el centro)
    const u = azarDecorativo(indice, semilla, canal * 97 + intento * 2 + 1);
    const r = Math.sqrt(rMin * rMin + u * (rMax * rMax - rMin * rMin));
    const dx = Math.cos(a) * r;
    const dz = Math.sin(a) * r;
    if (salida.some((p) => Math.hypot(p.dx - dx, p.dz - dz) < separacion)) continue;
    salida.push({ dx, dz, r });
  }
  return salida;
}

/** Distancia de un punto al tramo de río que sale del centro con ángulo `a` (largo ≈ 0.87). */
function distanciaARio(dx: number, dz: number, a: number): number {
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  const t = Math.max(0, Math.min(0.87, dx * ux + dz * uz)); // proyección sobre el tramo
  return Math.hypot(dx - ux * t, dz - uz * t);
}

/** Si la pieza deja libre lo que la casilla necesita (centro, recurso, río). */
export function libre(dx: number, dz: number, radio: number, o: Ocupacion): boolean {
  const r = Math.hypot(dx, dz);
  if (o.ciudad && r < 0.68) return false;
  if (o.centroOcupado && r < LIBRE_CENTRO + radio) return false;
  if (o.recurso && Math.hypot(dx - LUGAR_RECURSO.dx, dz - LUGAR_RECURSO.dz) < LUGAR_RECURSO.radio + radio) return false;
  if (o.rios !== null) {
    if (r < 0.16 + radio) return false;
    for (const a of o.rios) if (distanciaARio(dx, dz, a) < 0.13 + radio) return false;
  }
  // Camino: placita del centro (radio ≈ 0.17) y franja de 0.2 de ancho hacia cada vecina.
  // Holgura amplia: las copas de los árboles sobresalen del tronco y en perspectiva tapan el camino.
  if (o.caminos != null) {
    if (r < 0.24 + radio) return false;
    for (const a of o.caminos) if (distanciaARio(dx, dz, a) < 0.2 + radio) return false;
  }
  return true;
}

/** Elige de una lista con un número en [0, 1). */
function elegir<T>(lista: readonly T[], u: number): T {
  return lista[Math.min(lista.length - 1, Math.floor(u * lista.length))]!;
}

/**
 * Decorado de una casilla según su terreno. `indice` y `semilla` fijan todo (mismo mapa = mismo
 * decorado). Los terrenos que no están en la tabla (o el agua) quedan sin decorado.
 */
export function decoradoDeCasilla(terreno: string, indice: number, semilla: number, o: Ocupacion): PiezaDecorado[] {
  const z = (canal: number): number => azarDecorativo(indice, semilla, 500 + canal);
  const salida: PiezaDecorado[] = [];
  const poner = (p: PiezaDecorado, radio: number): boolean => {
    if (!libre(p.dx, p.dz, radio * p.escala, o)) return false;
    salida.push(p);
    return true;
  };
  const giro = (k: number): number => z(200 + k) * Math.PI * 2;
  const escala = (k: number, min = 0.85, max = 1.2): number => min + z(300 + k) * (max - min);

  /** Árbol (tronco + copa) en un lugar. `copa` = 'pino' | 'copa' | 'palma'. */
  const arbol = (l: { dx: number; dz: number }, k: number, copa: 'pino' | 'copa' | 'palma', verde: string, nevado = false): void => {
    const e = escala(k);
    const rot = giro(k);
    const base = { dx: l.dx, dz: l.dz, rotY: rot, escala: e };
    if (!libre(l.dx, l.dz, 0.12 * e, o)) return;
    if (copa === 'palma') {
      salida.push({ ...base, tipo: 'palma-tronco', color: '#8a6a44', mancha: 0.15 });
      salida.push({ ...base, tipo: 'palma-hojas', color: verde, mancha: 0 });
      return;
    }
    if (decoradoConColorPropio(copa)) {
      // Árbol del kit (trae tronco y color): un tinte suave; en la selva y la nieve, más frío.
      const tintes = VERDES_SELVA.includes(verde) ? TINTES_KIT_SELVA : TINTES_KIT;
      const tinte = nevado ? '#d4e4e0' : elegir(tintes, z(400 + k));
      salida.push({ ...base, tipo: copa, color: tinte, mancha: 0.17 });
      return;
    }
    salida.push({ ...base, tipo: 'tronco', color: COLOR_TRONCO, mancha: 0.17 });
    salida.push({ ...base, tipo: copa, color: verde, mancha: 0 });
    if (nevado && copa === 'pino') salida.push({ ...base, tipo: 'nieve-pino', color: COLOR_NIEVE, mancha: 0 });
  };
  const roca = (l: { dx: number; dz: number }, k: number, color: string, min = 0.8, max = 1.3): void => {
    poner({ tipo: 'roca', dx: l.dx, dz: l.dz, rotY: giro(k), escala: escala(k, min, max), color, mancha: 0 }, 0.09);
  };
  const chico = (tipo: TipoDecorado, l: { dx: number; dz: number }, k: number, color: string, mancha = 0): void => {
    poner({ tipo, dx: l.dx, dz: l.dz, rotY: giro(k), escala: escala(k), color, mancha }, 0.05);
  };

  switch (terreno) {
    case 'pradera': {
      const ls = lugares(indice, semilla, 1, 9, 0.05, RADIO_MAX, 0.12);
      const pastos = 2 + Math.floor(z(1) * 3); // 2–4
      ls.slice(0, pastos).forEach((l, k) => chico('pasto', l, k, k % 2 === 0 ? '#86a84a' : '#9bbd55'));
      ls.slice(pastos, pastos + 2 + Math.floor(z(2) * 3)).forEach((l, k) => chico('flor', l, 10 + k, elegir(COLORES_FLOR, z(20 + k))));
      if (z(3) < 0.35 && ls[8] !== undefined) chico('arbusto', ls[8], 30, '#6f9a45', 0.09);
      break;
    }
    case 'bosque': {
      const ls = lugares(indice, semilla, 2, 8, 0.05, RADIO_MAX - 0.04, 0.26);
      const arboles = 4 + Math.floor(z(1) * 3); // 4–6
      ls.slice(0, arboles).forEach((l, k) => arbol(l, k, z(10 + k) < 0.6 ? 'pino' : 'copa', elegir(VERDES_ARBOL, z(20 + k))));
      const extra = lugares(indice, semilla, 3, 3, 0.2, RADIO_MAX, 0.15);
      extra.slice(0, 1 + Math.floor(z(2) * 2)).forEach((l, k) => roca(l, 40 + k, '#8d8a80', 0.6, 0.9));
      break;
    }
    case 'selva': {
      const ls = lugares(indice, semilla, 2, 8, 0.05, RADIO_MAX - 0.04, 0.25);
      const arboles = 4 + Math.floor(z(1) * 3);
      ls.slice(0, arboles).forEach((l, k) => arbol(l, k, z(10 + k) < 0.5 ? 'palma' : 'copa', elegir(VERDES_SELVA, z(20 + k))));
      const extra = lugares(indice, semilla, 3, 3, 0.25, RADIO_MAX, 0.15);
      extra.slice(0, 2).forEach((l, k) => chico('arbusto', l, 40 + k, '#2f8a4e', 0.09));
      break;
    }
    case 'pantano': {
      const ls = lugares(indice, semilla, 4, 8, 0.05, RADIO_MAX - 0.05, 0.2);
      const charcos = 1 + Math.floor(z(1) * 2);
      ls.slice(0, charcos).forEach((l, k) => poner({ tipo: 'charco', dx: l.dx, dz: l.dz, rotY: giro(k), escala: escala(k, 0.8, 1.15), color: '#3d4f45', mancha: 0 }, 0.15));
      ls.slice(charcos, charcos + 2 + Math.floor(z(2) * 2)).forEach((l, k) => chico('junco', l, 10 + k, '#7a8a3c'));
      const resto = ls.slice(charcos + 4);
      if (z(3) < 0.5 && resto[0] !== undefined) poner({ tipo: 'tronco-caido', dx: resto[0].dx, dz: resto[0].dz, rotY: giro(30), escala: 1, color: '#5e4630', mancha: 0 }, 0.14);
      if (z(4) < 0.4 && resto[1] !== undefined) roca(resto[1], 31, '#6d6b5e', 0.5, 0.7);
      break;
    }
    case 'desierto': {
      const ls = lugares(indice, semilla, 5, 4, 0.1, RADIO_MAX, 0.2);
      ls.slice(0, 1 + Math.floor(z(1) * 2)).forEach((l, k) => roca(l, k, '#c79a62', 0.7, 1.2));
      if (z(2) < 0.5 && ls[2] !== undefined) chico('arbusto', ls[2], 20, '#9b8a52', 0.08);
      // Palmera junto al río (un oasis).
      if (o.rios !== null && ls[3] !== undefined) arbol(ls[3], 30, 'palma', '#4c8a3c');
      break;
    }
    case 'tundra': {
      const ls = lugares(indice, semilla, 6, 6, 0.1, RADIO_MAX - 0.04, 0.24);
      const pinos = 1 + Math.floor(z(1) * 3); // 1–3
      ls.slice(0, pinos).forEach((l, k) => arbol(l, k, 'pino', '#3f6b4a', true));
      ls.slice(pinos, pinos + 1 + Math.floor(z(2) * 2)).forEach((l, k) => roca(l, 20 + k, '#d8d4c8', 0.6, 1));
      break;
    }
    case 'colinas': {
      const ls = lugares(indice, semilla, 7, 7, 0.3, RADIO_MAX, 0.18);
      ls.slice(0, 2 + Math.floor(z(1) * 2)).forEach((l, k) => roca(l, k, '#a39176', 0.8, 1.3));
      ls.slice(4, 5 + Math.floor(z(2) * 2)).forEach((l, k) => chico('arbusto', l, 20 + k, '#7d8a45', 0.09));
      break;
    }
    case 'montana': {
      if (o.ciudad) break; // las casas ocupan la meseta
      // Corona de picos en el BORDE: la meseta del centro queda plana para unidades y ciudades.
      const n = 4 + Math.floor(z(1) * 2); // 4–5
      const desfase = z(2) * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        const a = desfase + (k * Math.PI * 2) / n + (z(10 + k) - 0.5) * 0.5;
        const r = 0.55 + z(20 + k) * 0.08;
        const e = 0.75 + z(30 + k) * 0.5;
        const base = { dx: Math.cos(a) * r, dz: Math.sin(a) * r, rotY: giro(k), escala: e };
        // Los picos sí van aunque haya unidad (están en el borde), pero no tapan el recurso.
        if (o.recurso && Math.hypot(base.dx - LUGAR_RECURSO.dx, base.dz - LUGAR_RECURSO.dz) < LUGAR_RECURSO.radio + 0.13) continue;
        salida.push({ ...base, tipo: 'pico', color: z(40 + k) < 0.5 ? '#7d7068' : '#8a7e75', mancha: 0 });
        salida.push({ ...base, tipo: 'nieve-pico', color: COLOR_NIEVE, mancha: 0 });
      }
      break;
    }
    default:
      break; // costa, océano y terrenos nuevos: sin decorado
  }
  if (o.ciudad) return salida.filter((p) => p.tipo === 'pasto' || p.tipo === 'flor' || p.tipo === 'roca');
  return salida;
}

// --- Materiales especiales -----------------------------------------------------------------

/** Tiempo del oleaje en segundos (lo actualiza el bucle de dibujo). */
export const TIEMPO_OLAS = { value: 0 };
/** Cuánto sube y baja el agua (en unidades del mapa). El pantano está a 0.05: no se pasa. */
const ALTO_OLA = 0.028;

/**
 * Material de las casillas: el mismo Lambert plano del mapa + oleaje en el shader de vértices.
 * Solo se mueven los vértices de ARRIBA de las casillas que están a nivel del mar (agua): la tapa
 * se inclina por facetas, y con flatShading cada faceta brilla distinto (agua "low-poly").
 * Las esquinas compartidas entre casillas vecinas se mueven igual (dependen de la posición en el
 * mundo), así el agua no se abre por las juntas.
 */
export function materialCasillas(olas: boolean): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  if (!olas) return m;
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['uTiempo'] = TIEMPO_OLAS;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTiempo;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  vec4 enMundo = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  if (transformed.y > 0.5 && enMundo.y < 0.02) {
    float ola = 0.55 * sin(uTiempo * 1.3 + enMundo.x * 1.1 + enMundo.z * 0.6)
              + 0.45 * sin(uTiempo * 0.9 - enMundo.x * 0.5 + enMundo.z * 1.3);
    // La casilla está escalada en Y: se divide para que la ola mida lo mismo en el mundo.
    transformed.y += ola * ${ALTO_OLA.toFixed(3)} / max(0.001, length(instanceMatrix[1].xyz));
  }
}
#endif`,
      );
  };
  // Que Three.js no comparta el programa con el Lambert común (tienen shaders distintos).
  m.customProgramCacheKey = () => 'casillas-olas';
  return m;
}

/** Plano horizontal de 1×1 para las manchas de sombra (se escala por pieza). */
export const G_MANCHA = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/**
 * Mancha de sombra: un círculo difuso oscuro (textura de 64×64 dibujada con canvas).
 * Transparente y sin escribir profundidad: no tapa nada y se suma sobre el suelo.
 * Se crea al pedirla (necesita `document`; las pruebas corren en Node).
 */
export function materialMancha(): MeshBasicMaterial {
  const lado = 64;
  const lienzo = document.createElement('canvas');
  lienzo.width = lado;
  lienzo.height = lado;
  const ctx = lienzo.getContext('2d');
  if (ctx !== null) {
    const g = ctx.createRadialGradient(lado / 2, lado / 2, 0, lado / 2, lado / 2, lado / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, lado, lado);
  }
  return new MeshBasicMaterial({
    color: 0x1b2633, // sombra azulada (como la luz del cielo), no negra
    map: new CanvasTexture(lienzo),
    transparent: true,
    depthWrite: false,
    // Empuja la mancha hacia la cámara en la prueba de profundidad: no "parpadea" contra el suelo.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
