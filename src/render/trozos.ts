// Trozos del mapa: dibujar solo lo que la cámara ve, sin sumar llamadas de dibujo.
//
// Problema: un InstancedMesh se dibuja ENTERO aunque la mayoría de sus piezas queden fuera de la
// pantalla (Three.js solo descarta la malla completa si toda su esfera queda fuera, y la esfera de
// "todos los pinos del mapa" cubre el mapa entero). A mitad de partida eso era ~100 mil triángulos
// por cuadro con 1/4 del mapa en pantalla.
//
// Solución: la mesa se parte en una cuadrícula de trozos de TAMANO_TROZO × TAMANO_TROZO. Cada malla
// registrada guarda una copia de sus instancias ORDENADAS por trozo; cuando cambia el conjunto de
// trozos a la vista, se copian al búfer de la GPU solo los trozos visibles (seguidos) y se baja
// `count`. Sigue siendo UNA llamada por malla; solo bajan los triángulos.
// Además cada malla tiene un alcance (`lejos`): la flora chica y la fauna solo se dibujan en los
// trozos cercanos a la cámara (de lejos miden 1 o 2 píxeles y no se notan).
import { Box3, Frustum, InstancedMesh, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import type { LimitesMesa } from './camara.ts';

/** Lado de un trozo en unidades de mesa (≈ 2,3 casillas de ancho y 2,7 de alto). */
const TAMANO_TROZO = 4;
/** Margen alrededor de cada trozo: piezas que asoman del borde, aves que vuelan en círculo. */
const MARGEN = 1.0;
/** Alto de la caja de cada trozo (montañas, picos, edificios y aves caben). */
const Y_MIN = -0.5;
const Y_MAX = 2.5;

/**
 * Alcance de una malla (distancia de la cámara al trozo, en unidades de mesa).
 * Con el zoom de inicio (cámara a 15) lo más lejano de la pantalla queda a ~22: con 26 la vista
 * normal del juego se ve completa; al alejarse, lo chico desaparece donde ya no se distingue.
 */
export const ALCANCE = { todo: Infinity, fauna: 30, chico: 26 } as const;
export type Alcance = keyof typeof ALCANCE;

interface Registro {
  malla: InstancedMesh;
  alcance: Alcance;
  /** Todas las matrices (16 floats cada una), ordenadas por trozo. */
  matrices: Float32Array;
  /** Todos los colores (3 floats cada uno), en el mismo orden; null si la malla no tiene color. */
  colores: Float32Array | null;
  /** inicio[t] = primera instancia del trozo t (inicio[nTrozos] = total). */
  inicio: Int32Array;
  /** orden[k] = índice original de la instancia k (k = posición en la lista ordenada). */
  orden: Int32Array;
  /** enGpu[k] = índice original de la instancia que ocupa el lugar k del búfer de la GPU. */
  enGpu: Int32Array;
  /** Clave de los trozos que hay ahora en la GPU ('' = nada copiado todavía). */
  clave: string;
}

export interface Trozos {
  /**
   * Guarda una malla recién armada (con todas sus instancias). Desde aquí el recorte es nuestro:
   * se apaga `frustumCulled` de Three.js (la esfera calculada sigue sirviendo para el rayo).
   */
  registrar(malla: InstancedMesh, alcance?: Alcance): void;
  /**
   * Antes de dibujar: copia a la GPU los trozos que ve la cámara. `todo` = sin recortar (el cuadro
   * en que se recalcula el mapa de sombras, para que las sombras de todo el mapa queden guardadas).
   */
  actualizar(camara: PerspectiveCamera, todo: boolean): void;
  /** Índice original de la instancia `k` que está ahora en la GPU (para el rayo de las casillas). */
  original(malla: InstancedMesh, k: number): number;
  /** Olvida todas las mallas (al rearmar el mapa). */
  limpiar(): void;
}

const _frustum = new Frustum();
const _pv = new Matrix4();
const _punto = new Vector3();

export function crearTrozos(limites: LimitesMesa): Trozos {
  // Cuadrícula que cubre la mesa (con 1 unidad de aire alrededor).
  const x0 = limites.minX - 1;
  const z0 = limites.minZ - 1;
  const columnas = Math.max(1, Math.ceil((limites.maxX - limites.minX + 2) / TAMANO_TROZO));
  const filas = Math.max(1, Math.ceil((limites.maxZ - limites.minZ + 2) / TAMANO_TROZO));
  const nTrozos = columnas * filas;
  const cajas: Box3[] = [];
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      const ax = x0 + c * TAMANO_TROZO;
      const az = z0 + f * TAMANO_TROZO;
      cajas.push(new Box3(new Vector3(ax - MARGEN, Y_MIN, az - MARGEN), new Vector3(ax + TAMANO_TROZO + MARGEN, Y_MAX, az + TAMANO_TROZO + MARGEN)));
    }
  }
  /** Trozo de un punto de la mesa (los de afuera van al trozo del borde más cercano). */
  function trozoDe(x: number, z: number): number {
    const c = Math.min(columnas - 1, Math.max(0, Math.floor((x - x0) / TAMANO_TROZO)));
    const f = Math.min(filas - 1, Math.max(0, Math.floor((z - z0) / TAMANO_TROZO)));
    return f * columnas + c;
  }

  const registros = new Map<InstancedMesh, Registro>();
  // Visibilidad por trozo (1 = se ve) para cada alcance; se recalcula una vez por cuadro.
  const enVista = new Uint8Array(nTrozos);
  const distancias = new Float32Array(nTrozos);

  function registrar(malla: InstancedMesh, alcance: Alcance = 'todo'): void {
    const n = malla.count;
    if (n === 0) return;
    const fuenteM = malla.instanceMatrix.array as Float32Array;
    const fuenteC = malla.instanceColor === null ? null : (malla.instanceColor.array as Float32Array);
    // Orden por conteo (counting sort): cuántas instancias caen en cada trozo, y luego se reparten.
    const trozo = new Int32Array(n);
    const inicio = new Int32Array(nTrozos + 1);
    for (let i = 0; i < n; i++) {
      // La traslación de la matriz está en los elementos 12 (x) y 14 (z).
      const t = trozoDe(fuenteM[i * 16 + 12]!, fuenteM[i * 16 + 14]!);
      trozo[i] = t;
      inicio[t + 1]!++;
    }
    for (let t = 0; t < nTrozos; t++) inicio[t + 1]! += inicio[t]!;
    const siguiente = inicio.slice(0, nTrozos);
    const orden = new Int32Array(n);
    const matrices = new Float32Array(n * 16);
    const colores = fuenteC === null ? null : new Float32Array(n * 3);
    // De atrás para adelante en la lista original (que va de fondo a frente, z creciente): dentro
    // de cada trozo quedan primero las piezas más cercanas a la cámara (ver `copiar`).
    for (let i = n - 1; i >= 0; i--) {
      const k = siguiente[trozo[i]!]!++;
      orden[k] = i;
      matrices.set(fuenteM.subarray(i * 16, i * 16 + 16), k * 16);
      if (colores !== null && fuenteC !== null) colores.set(fuenteC.subarray(i * 3, i * 3 + 3), k * 3);
    }
    if (malla.boundingSphere === null) malla.computeBoundingSphere();
    malla.frustumCulled = false; // el recorte lo hacemos aquí, por trozo
    // Hasta la primera copia, la GPU tiene las instancias en su orden original.
    const enGpu = Int32Array.from({ length: n }, (_, k) => k);
    registros.set(malla, { malla, alcance, matrices, colores, inicio, orden, enGpu, clave: '' });
  }

  function copiar(r: Registro, clave: string): void {
    const destM = r.malla.instanceMatrix.array as Float32Array;
    const destC = r.malla.instanceColor === null ? null : (r.malla.instanceColor.array as Float32Array);
    let k = 0;
    // Trozos de adelante (z grande, cerca de la cámara) primero: lo cercano se dibuja antes y la GPU
    // descarta sin pintar lo que queda detrás (paredes de casillas tapadas). La cámara siempre mira
    // hacia −z, así que "adelante" es siempre la última fila.
    for (let t = nTrozos - 1; t >= 0; t--) {
      if (clave.charCodeAt(t) !== 49) continue; // '1'
      const a = r.inicio[t]!;
      const b = r.inicio[t + 1]!;
      if (a === b) continue;
      // Un trozo = un tramo seguido: se copia de una vez (como un slice de numpy).
      destM.set(r.matrices.subarray(a * 16, b * 16), k * 16);
      if (destC !== null && r.colores !== null) destC.set(r.colores.subarray(a * 3, b * 3), k * 3);
      for (let j = a; j < b; j++) r.enGpu[k++] = r.orden[j]!;
    }
    r.malla.count = k;
    r.malla.visible = k > 0;
    // Solo se sube a la GPU lo que se usa (no el búfer entero).
    r.malla.instanceMatrix.clearUpdateRanges();
    r.malla.instanceMatrix.addUpdateRange(0, Math.max(1, k) * 16);
    r.malla.instanceMatrix.needsUpdate = true;
    if (r.malla.instanceColor !== null) {
      r.malla.instanceColor.clearUpdateRanges();
      r.malla.instanceColor.addUpdateRange(0, Math.max(1, k) * 3);
      r.malla.instanceColor.needsUpdate = true;
    }
    r.clave = clave;
  }

  function actualizar(camara: PerspectiveCamera, todo: boolean): void {
    if (registros.size === 0) return;
    let claves: Record<Alcance, string>;
    if (todo) {
      const llena = '1'.repeat(nTrozos);
      claves = { todo: llena, fauna: llena, chico: llena };
    } else {
      _pv.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_pv);
      camara.getWorldPosition(_punto);
      for (let t = 0; t < nTrozos; t++) {
        const caja = cajas[t]!;
        enVista[t] = _frustum.intersectsBox(caja) ? 1 : 0;
        distancias[t] = caja.distanceToPoint(_punto);
      }
      // Una clave de texto por alcance ("0110…"): si no cambió, no se toca la GPU.
      const clave = (lejos: number): string => {
        let s = '';
        for (let t = 0; t < nTrozos; t++) s += enVista[t] === 1 && distancias[t]! <= lejos ? '1' : '0';
        return s;
      };
      claves = { todo: clave(ALCANCE.todo), fauna: clave(ALCANCE.fauna), chico: clave(ALCANCE.chico) };
    }
    for (const r of registros.values()) {
      const c = claves[r.alcance];
      if (c !== r.clave) copiar(r, c);
    }
  }

  return {
    registrar,
    actualizar,
    original: (malla, k) => {
      const r = registros.get(malla);
      return r === undefined ? k : (r.enGpu[k] ?? k);
    },
    limpiar: () => registros.clear(),
  };
}
