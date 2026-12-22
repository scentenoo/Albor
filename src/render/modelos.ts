// Modelos 3D de terceros (KayKit CC0 y animales de Quaternius, ver public/assets/LICENCIAS.md) y
// figuras de color hechas con código. Todo termina como UNA geometría con color por vértice
// (atributo `color`): así todas las piezas comparten un mismo material con `vertexColors` y cada
// tipo de pieza es un solo InstancedMesh (una llamada de dibujo).
//
// Los .glb se cargan en segundo plano. Mientras tanto (o si la carga falla, o si se abre sin
// servidor y fetch no funciona) cada modelo tiene una figura de reemplazo hecha con código: el mapa
// se dibuja igual desde el primer cuadro y, cuando llegan los modelos, se rearma con ellos.
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  type BufferAttribute,
  type InterleavedBufferAttribute,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Modelos que existen en public/assets/assets.json. */
export const IDS_MODELO = [
  'oveja',
  'caballo',
  'vaca',
  'cierva',
  'ciervo',
  'lobo',
  'zorro',
  'troncos',
  'bloques',
  'carretilla',
  'saco',
  'caja',
] as const;
export type IdModelo = (typeof IDS_MODELO)[number];

// --- Figuras de color hechas con código -------------------------------------------------------

/** Una forma simple ya movida a su lugar y con su color (hex "#rrggbb"). */
export interface Parte {
  geometria: BufferGeometry;
  color: string;
}

/**
 * Pinta una geometría de un color (atributo `color` en cada vértice) y la deja sin índice y solo
 * con posición + color (mergeGeometries pide que todas tengan los mismos atributos).
 * Los colores del atributo van en espacio lineal (como los guarda glTF): Color los convierte solo.
 */
export function pintar(g: BufferGeometry, color: string | Color): BufferGeometry {
  const sin = g.index !== null ? g.toNonIndexed() : g.clone();
  for (const nombre of Object.keys(sin.attributes)) if (nombre !== 'position') sin.deleteAttribute(nombre);
  const c = typeof color === 'string' ? new Color(color) : color;
  const n = sin.getAttribute('position').count;
  const valores = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) valores.set([c.r, c.g, c.b], i * 3);
  sin.setAttribute('color', new Float32BufferAttribute(valores, 3));
  return sin;
}

/** Junta partes de color en una sola geometría (una llamada de dibujo para toda la figura). */
export function juntarPartes(partes: readonly Parte[]): BufferGeometry {
  const g = mergeGeometries(partes.map((p) => pintar(p.geometria, p.color)));
  if (g === null) throw new Error('juntarPartes: geometrías incompatibles');
  return g;
}

/**
 * Copia una geometría de modelo (ya con color) moviéndola, girándola, escalándola y, si se pide,
 * multiplicando su color por un tinte (p. ej. el segundo caballo, más claro).
 */
export function colocar(g: BufferGeometry, x: number, z: number, rotY = 0, escala = 1, tinte?: string, y = 0): BufferGeometry {
  const copia = g.clone();
  copia.applyMatrix4(new Matrix4().makeRotationY(rotY).premultiply(new Matrix4().makeScale(escala, escala, escala)).premultiply(new Matrix4().makeTranslation(x, y, z)));
  if (tinte !== undefined) {
    const t = new Color(tinte);
    const col = copia.getAttribute('color');
    for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * t.r, col.getY(i) * t.g, col.getZ(i) * t.b);
  }
  return copia;
}

/** Junta geometrías que ya tienen color (de colocar o de juntarPartes). */
export function juntarColoreadas(gs: readonly BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries([...gs]);
  if (g === null) throw new Error('juntarColoreadas: geometrías incompatibles');
  return g;
}

/** Cuadrúpedo de reemplazo (cuerpo, cabeza y 4 patas), mirando a +z como los modelos. */
function cuadrupedo(largo: number, alto: number, cuerpo: string, patas: string, cabeza = cuerpo): BufferGeometry {
  const ancho = largo * 0.42;
  const altoPata = alto * 0.45;
  const altoCuerpo = alto * 0.38;
  const partes: Parte[] = [
    { geometria: new BoxGeometry(ancho, altoCuerpo, largo * 0.7).translate(0, altoPata + altoCuerpo / 2, -largo * 0.05), color: cuerpo },
    { geometria: new BoxGeometry(ancho * 0.7, alto * 0.3, largo * 0.28).translate(0, alto * 0.82, largo * 0.36), color: cabeza },
  ];
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    partes.push({ geometria: new BoxGeometry(ancho * 0.22, altoPata, ancho * 0.22).translate((sx * ancho) / 3, altoPata / 2, sz * largo * 0.25), color: patas });
  }
  return juntarPartes(partes);
}

/** Figuras de reemplazo de cada modelo (mismo tamaño aproximado, base en y = 0). */
function reemplazo(id: IdModelo): BufferGeometry {
  switch (id) {
    case 'oveja':
      return cuadrupedo(0.17, 0.13, '#eeeae0', '#2a2a2a', '#3a3a3a');
    case 'caballo':
      return cuadrupedo(0.26, 0.2, '#7a4a2c', '#3a2a20');
    case 'vaca':
      return cuadrupedo(0.28, 0.16, '#f2efe6', '#3a3a3a');
    case 'cierva':
      return cuadrupedo(0.19, 0.19, '#a5683a', '#5a3a22');
    case 'ciervo':
      return cuadrupedo(0.22, 0.22, '#8a5a32', '#4a3020');
    case 'lobo':
      return cuadrupedo(0.24, 0.13, '#7d8378', '#4a4d48');
    case 'zorro':
      return cuadrupedo(0.2, 0.1, '#c8642a', '#3a2a22');
    case 'troncos':
      return juntarPartes(
        [-0.04, 0, 0.04].flatMap((dz, k) => [
          { geometria: new CylinderGeometry(0.028, 0.028, 0.36, 7).rotateZ(Math.PI / 2).translate(0, 0.028, dz), color: '#8a5a34' },
          ...(k === 1 ? [{ geometria: new CylinderGeometry(0.028, 0.028, 0.32, 7).rotateZ(Math.PI / 2).translate(0, 0.075, 0.02), color: '#9a6a3e' }] : []),
        ]),
      );
    case 'bloques':
      return juntarPartes([
        { geometria: new BoxGeometry(0.08, 0.06, 0.07).translate(-0.04, 0.03, 0), color: '#b8b4aa' },
        { geometria: new BoxGeometry(0.08, 0.06, 0.07).translate(0.045, 0.03, 0.01), color: '#a9a59b' },
        { geometria: new BoxGeometry(0.08, 0.06, 0.07).translate(0, 0.09, 0), color: '#c4c0b6' },
      ]);
    case 'carretilla':
      return juntarPartes([
        { geometria: new BoxGeometry(0.09, 0.045, 0.14).translate(0, 0.05, 0), color: '#8a5a34' },
        { geometria: new CylinderGeometry(0.028, 0.028, 0.015, 8).rotateZ(Math.PI / 2).translate(0, 0.028, 0.08), color: '#4a4a4a' },
      ]);
    case 'saco':
      return juntarPartes([{ geometria: new DodecahedronGeometry(0.045, 0).scale(1, 0.7, 1.3).translate(0, 0.03, 0), color: '#d8c49a' }]);
    case 'caja':
      return juntarPartes([{ geometria: new BoxGeometry(0.06, 0.06, 0.06).translate(0, 0.03, 0), color: '#a5764a' }]);
  }
}

// --- Carga de los .glb ------------------------------------------------------------------------

const cargadas = new Map<string, BufferGeometry>();
/** Puntos guardados al hornear (p. ej. `cabeza` de cada personaje), por id de modelo. */
const anclasCargadas = new Map<string, Record<string, readonly [number, number, number]>>();
const reemplazos = new Map<IdModelo, BufferGeometry>();

/**
 * Geometría de un modelo: la del .glb si ya llegó; si no, la figura de reemplazo.
 * Siempre con posición + color, sin índice y con la base en y = 0.
 */
export function geometriaModelo(id: IdModelo): BufferGeometry {
  const g = cargadas.get(id);
  if (g !== undefined) return g;
  let r = reemplazos.get(id);
  if (r === undefined) reemplazos.set(id, (r = reemplazo(id)));
  return r;
}

/**
 * Geometría de un modelo de unidad o edificio ('u-…', 'e-…') si ya llegó; null si no (el que llama
 * usa su figura de código). Trae posición, color y, si se horneó con máscara, `mascara` (1 = va con
 * el color del jugador).
 */
export function geometriaCargada(id: string): BufferGeometry | null {
  return cargadas.get(id) ?? null;
}

/** Un ancla horneada del modelo (null si el modelo no llegó o no la tiene). */
export function ancla(id: string, nombre: string): readonly [number, number, number] | null {
  return anclasCargadas.get(id)?.[nombre] ?? null;
}

/** Si ya llegaron los modelos (para no rearmar dos veces). */
export function modelosCargados(): boolean {
  return cargadas.size > 0;
}

/** Atributo (que puede venir cuantizado en enteros o intercalado) → Float32 de 3 componentes. */
function aFloat3(a: BufferAttribute | InterleavedBufferAttribute, porDefecto: number): Float32BufferAttribute {
  const valores = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    // getX/getY/getZ ya deshacen la cuantización (valores "normalizados" de 0..1 o -1..1).
    valores[i * 3] = a.getX(i);
    valores[i * 3 + 1] = a.itemSize > 1 ? a.getY(i) : porDefecto;
    valores[i * 3 + 2] = a.itemSize > 2 ? a.getZ(i) : porDefecto;
  }
  return new Float32BufferAttribute(valores, 3);
}

/**
 * Saca la malla del glTF y la deja como las de código: posición en float (con la escala que
 * gltf-transform guardó en el nodo al cuantizar ya aplicada), color por vértice y sin índice.
 */
function geometriaDeEscena(escena: { updateMatrixWorld(force?: boolean): void; traverse(f: (o: unknown) => void): void }): BufferGeometry | null {
  escena.updateMatrixWorld(true);
  const partes: BufferGeometry[] = [];
  escena.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const original = o.geometry as BufferGeometry;
    const pos = original.getAttribute('position');
    if (pos === undefined) return;
    const g = new BufferGeometry();
    g.setAttribute('position', aFloat3(pos, 0));
    const col = original.getAttribute('color');
    g.setAttribute('color', col !== undefined ? aFloat3(col, 1) : pintar(new BufferGeometry().setAttribute('position', aFloat3(pos, 0)), '#ffffff').getAttribute('color'));
    // Color de 4 componentes = horneado con máscara: el alfa dice qué va con el color del jugador.
    if (col !== undefined && col.itemSize === 4) {
      const m = new Float32Array(col.count);
      for (let i = 0; i < col.count; i++) m[i] = col.getW(i) > 0.5 ? 1 : 0;
      g.setAttribute('mascara', new Float32BufferAttribute(m, 1));
    }
    if (original.index !== null) g.setIndex(original.index.clone());
    g.applyMatrix4(o.matrixWorld);
    partes.push(g.index !== null ? g.toNonIndexed() : g);
  });
  if (partes.length === 0) return null;
  return partes.length === 1 ? partes[0]! : mergeGeometries(partes);
}

let promesa: Promise<boolean> | null = null;

/**
 * Carga public/assets/assets.json y los .glb que lista (una sola vez; las llamadas siguientes
 * devuelven la misma promesa). Devuelve true si llegó al menos uno. Nunca lanza: si algo falla,
 * avisa en la consola (como advertencia, no como error) y el mapa sigue con las figuras de código.
 * GLTFLoader y el decodificador meshopt se importan aquí (import dinámico): van en un archivo
 * aparte del build y no atrasan el primer dibujo.
 */
export function cargarModelos(): Promise<boolean> {
  if (promesa !== null) return promesa;
  promesa = (async (): Promise<boolean> => {
    try {
      // Rutas relativas a la página (base './' de Vite): sirve en cualquier carpeta y en la app.
      const resp = await fetch('./assets/assets.json');
      if (!resp.ok) throw new Error(`assets.json: ${resp.status}`);
      const lista = (await resp.json()) as { modelos?: Record<string, string>; anclas?: Record<string, Record<string, [number, number, number]>> };
      for (const [id, a] of Object.entries(lista.anclas ?? {})) anclasCargadas.set(id, a);
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
      ]);
      const cargador = new GLTFLoader();
      // Los .glb vienen comprimidos con meshopt (EXT_meshopt_compression): hace falta su decodificador
      // (WebAssembly; Safari lo tiene desde iOS 11).
      cargador.setMeshoptDecoder(MeshoptDecoder);
      // Los de IDS_MODELO (recursos y fauna), unidades ('u-'), edificios ('e-'), decorado ('d-', 4d) y
      // piezas de Resource Bits ('r-', recursos y mejoras de la 4d).
      const ids = new Set<string>(IDS_MODELO);
      const pedidos = Object.entries(lista.modelos ?? {})
        .filter(([id]) => ids.has(id) || /^[uedr]-/.test(id))
        .map(async ([id, archivo]) => {
          try {
            const gltf = await cargador.loadAsync(`./assets/${archivo}`);
            const g = geometriaDeEscena(gltf.scene);
            if (g !== null) cargadas.set(id, g);
          } catch (e) {
            console.warn(`[modelos] no pude cargar ${id}:`, e);
          }
        });
      await Promise.all(pedidos);
      return cargadas.size > 0;
    } catch (e) {
      console.warn('[modelos] sigo con las figuras hechas con código:', e);
      return false;
    }
  })();
  return promesa;
}

