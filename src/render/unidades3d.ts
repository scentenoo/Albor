// Figuras de las unidades (docs/biblia-arte.md §4.3): una geometría por tipo de unidad y detalle de
// pueblo, con color por vértice y el atributo `mascara` (1 = va con el color del jugador).
//
// - Personas: personajes de KayKit Adventurers horneados en una pose (scripts/arte/unidades.sh).
//   Mientras cargan, o si no llegan, las figuras de código de piezas.ts.
// - Jinete: caballo (Quaternius) + torso del caballero con su lanza.
// - Bombarda y barcos: hechos con código, con el mismo sombreado plano.
// - Detalle de cada pueblo (casco, pañuelo, plumas) sobre la cabeza (ancla horneada).
//
// El color del jugador lo pone cada instancia (setColorAt) y el shader lo aplica solo donde
// mascara = 1: así una sola llamada de dibujo pinta figuras de todos los jugadores.
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  TorusGeometry,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DefUnidad, SoloLectura } from '../engine/types.ts';
import { TIEMPO_OLAS } from './decorado.ts';
import { ancla, colocar, geometriaCargada, geometriaModelo, pintar } from './modelos.ts';
import { COLOR_DETALLE, detalleEn, figura, geometriaDetalle, type DetalleUnidad, type Silueta } from './piezas.ts';

// --- Geometrías con máscara ----------------------------------------------------------------

/** Una forma de código ya ubicada: color fijo, o `jugador` = blanco que se tiñe con el dueño. */
interface ParteM {
  g: BufferGeometry;
  color?: string;
  jugador?: boolean;
}

/** Agrega `mascara` con el mismo valor en todos los vértices (si ya la tiene, la deja). */
function conMascara(g: BufferGeometry, valor: number): BufferGeometry {
  if (g.getAttribute('mascara') !== undefined) return g;
  const n = g.getAttribute('position').count;
  g.setAttribute('mascara', new Float32BufferAttribute(new Float32Array(n).fill(valor), 1));
  return g;
}

/** Copia con máscara 0 donde no la traiga (los modelos sin máscara, como el caballo). */
function copiaConMascara(g: BufferGeometry): BufferGeometry {
  return conMascara(g.clone(), 0);
}

function armar(partes: readonly ParteM[]): BufferGeometry {
  return juntar(partes.map((p) => conMascara(pintar(p.g, p.jugador === true ? '#ffffff' : (p.color ?? '#ffffff')), p.jugador === true ? 1 : 0)));
}

function juntar(gs: readonly BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries([...gs]);
  if (g === null) throw new Error('unidades3d: geometrías incompatibles');
  return g;
}

// --- Recetas por tipo de unidad ------------------------------------------------------------

/** Formas que se arman distinto. */
export type Forma = 'persona' | 'jinete' | 'bombarda' | 'canoa' | 'barca' | 'velero' | 'escolta' | 'ferrada';

interface Receta {
  forma: Forma;
  /** Modelo horneado (public/assets/assets.json); sin modelo = solo código. */
  modelo?: string;
  /** Figura de código mientras no llega el modelo (o para siempre si no hay modelo). */
  silueta: Silueta;
}

const persona = (id: string, silueta: Silueta): Receta => ({ forma: 'persona', modelo: `u-${id}`, silueta });

/**
 * Silueta por rol (biblia 4.3): escudo y hacha/lanza en infantería, arco o ballesta en distancia,
 * montura en el jinete, velas y casco en los barcos. Las únicas de cada pueblo tienen la suya.
 */
const RECETAS: Readonly<Record<string, Receta>> = {
  colono: persona('colono', 'colono'),
  explorador: persona('explorador', 'explorador'),
  guerrero: persona('guerrero', 'guerrero'),
  arquero: persona('arquero', 'arquero'),
  jinete: { forma: 'jinete', modelo: 'u-jinete-torso', silueta: 'jinete' },
  lancero: persona('lancero', 'guerrero'),
  'guardia-de-hierro': persona('guardia-de-hierro', 'guerrero'),
  ballestero: persona('ballestero', 'arquero'),
  'tirador-de-mecha': persona('tirador-de-mecha', 'arquero'),
  bombarda: { forma: 'bombarda', silueta: 'guerrero' },
  barca: { forma: 'barca', silueta: 'barca' },
  'velero-armado': { forma: 'velero', silueta: 'velero' },
  // Tarqa
  'hondero-de-altura': persona('hondero-de-altura', 'arquero'),
  'centinela-del-paso': persona('centinela-del-paso', 'guerrero'),
  rompemuros: persona('rompemuros', 'guerrero'),
  // Avelí
  'canoa-de-balancin': { forma: 'canoa', silueta: 'canoa' },
  'nave-de-escolta': { forma: 'escolta', silueta: 'velero' },
  'nave-ferrada': { forma: 'ferrada', silueta: 'velero' },
  // Kauri
  'rastreador-de-fronda': persona('rastreador-de-fronda', 'explorador'),
  cerbatanero: persona('cerbatanero', 'arquero'),
  'guardian-del-bosque': persona('guardian-del-bosque', 'guerrero'),
};

/** Receta de un tipo; los tipos nuevos (o de pueblos futuros) usan la de su clase. */
export function recetaDe(def: SoloLectura<DefUnidad> | undefined): Receta {
  if (def === undefined) return RECETAS['guerrero']!;
  const r = RECETAS[def.id];
  if (r !== undefined) return r;
  switch (def.clase) {
    case 'civil':
      return RECETAS['colono']!;
    case 'exploracion':
      return RECETAS['explorador']!;
    case 'distancia':
      return RECETAS['arquero']!;
    case 'montada':
      return RECETAS['jinete']!;
    case 'naval':
      return def.id.includes('canoa') ? RECETAS['canoa-de-balancin']! : def.era === 'aldeas' || def.era === 'caminos' ? RECETAS['barca']! : RECETAS['velero-armado']!;
    default:
      return RECETAS['guerrero']!;
  }
}

export function esBarcoForma(f: Forma): boolean {
  return f === 'canoa' || f === 'barca' || f === 'velero' || f === 'escolta' || f === 'ferrada';
}

/** Color del equipo de las figuras de código (madera oscura). */
const EQUIPO = '#6b4a2f';
/** La cabeza de los personajes horneados es ~1.45 veces la de las figuras de código. */
const ESCALA_CABEZA_MODELO = 1.45;
/** Del ancla `cabeza` (cuello) al centro de la cabeza, en los personajes horneados. */
const SOBRE_ANCLA = 0.115;
/** El caballo se horneó al tamaño de los recursos; montado se ve más grande. */
const ESCALA_CABALLO = 1.9;
const ALTO_LOMO = 0.22;

/** Figura de código (dueño con máscara + equipo madera), como en la etapa 4. */
function figuraCodigo(s: Silueta): BufferGeometry[] {
  const f = figura(s);
  return [conMascara(pintar(f.dueno, '#ffffff'), 1), conMascara(pintar(f.equipo, EQUIPO), 0)];
}

function detalleCodigo(s: Silueta, d: DetalleUnidad): BufferGeometry[] {
  const g = geometriaDetalle(s, d);
  return g === null ? [] : [conMascara(pintar(g, COLOR_DETALLE[d]), 0)];
}

function detalleSobre(idModelo: string, d: DetalleUnidad, dy = 0): BufferGeometry[] {
  const a = ancla(idModelo, 'cabeza');
  if (a === null) return [];
  return [conMascara(pintar(detalleEn(d, a[1] + SOBRE_ANCLA + dy, ESCALA_CABEZA_MODELO, a[2]), COLOR_DETALLE[d]), 0)];
}

function crearGeometria(r: Receta, detalle: DetalleUnidad | null): BufferGeometry {
  switch (r.forma) {
    case 'persona': {
      const m = r.modelo !== undefined ? geometriaCargada(r.modelo) : null;
      if (m === null) return juntar([...figuraCodigo(r.silueta), ...(detalle !== null ? detalleCodigo(r.silueta, detalle) : [])]);
      return juntar([copiaConMascara(m), ...(detalle !== null ? detalleSobre(r.modelo!, detalle) : [])]);
    }
    case 'jinete': {
      const torso = r.modelo !== undefined ? geometriaCargada(r.modelo) : null;
      if (torso === null) return juntar([...figuraCodigo('jinete'), ...(detalle !== null ? detalleCodigo('jinete', detalle) : [])]);
      const caballo = conMascara(colocar(geometriaModelo('caballo'), 0, 0, 0, ESCALA_CABALLO), 0);
      return juntar([
        caballo,
        conMascara(colocar(torso, 0, -0.02, 0, 1, undefined, ALTO_LOMO), 0),
        armar([{ g: new BoxGeometry(0.17, 0.03, 0.2).translate(0, ALTO_LOMO + 0.01, -0.03), jugador: true }]), // manta
        ...(detalle !== null ? detalleSobre(r.modelo!, detalle, ALTO_LOMO).map((g) => g.translate(0, 0, -0.02)) : []),
      ]);
    }
    case 'bombarda':
      return bombarda();
    case 'canoa':
    case 'barca':
      return juntar(figuraCodigo(r.forma));
    case 'velero':
      return juntar([...figuraCodigo('velero'), canones(0.26)]);
    case 'escolta':
      return naveEscolta();
    case 'ferrada':
      return naveFerrada();
  }
}

/** Bombarda: cañón de hierro sobre cureña de madera con dos ruedas y un banderín del dueño. */
function bombarda(): BufferGeometry {
  const rueda = (x: number): BufferGeometry => new CylinderGeometry(0.085, 0.085, 0.035, 10).rotateZ(Math.PI / 2).translate(x, 0.085, -0.02);
  return armar([
    { g: new BoxGeometry(0.14, 0.07, 0.34).translate(0, 0.1, -0.04), color: '#7a5434' }, // cureña
    { g: rueda(0.1), color: '#4a3424' },
    { g: rueda(-0.1), color: '#4a3424' },
    { g: new CylinderGeometry(0.012, 0.012, 0.24, 5).rotateZ(Math.PI / 2).translate(0, 0.085, -0.02), color: '#3a3a3a' }, // eje
    { g: new CylinderGeometry(0.05, 0.065, 0.4, 9).rotateX(Math.PI / 2 - 0.25).translate(0, 0.2, 0.06), color: '#3c4046' }, // caño
    { g: new TorusGeometry(0.055, 0.014, 4, 9).rotateX(-0.25).translate(0, 0.25, 0.25), color: '#2c3036' }, // boca
    { g: new BoxGeometry(0.05, 0.06, 0.04).translate(0, 0.08, -0.24), color: '#7a5434' }, // contera
    { g: new CylinderGeometry(0.008, 0.008, 0.36, 4).translate(-0.06, 0.28, -0.2), color: EQUIPO }, // asta
    { g: new BoxGeometry(0.012, 0.09, 0.13).translate(-0.06, 0.41, -0.14), jugador: true }, // banderín
    { g: new ConeGeometry(0.035, 0.04, 6).translate(0.08, 0.02, -0.2), color: '#2c3036' }, // pila de balas
  ]);
}

/** Cañones asomando por los dos costados de un casco de ancho `ancho`. */
function canones(ancho: number): BufferGeometry {
  const partes: ParteM[] = [];
  for (const lado of [1, -1]) {
    for (const z of [-0.12, 0.08]) partes.push({ g: new CylinderGeometry(0.022, 0.026, 0.09, 6).rotateZ(Math.PI / 2).translate((lado * ancho) / 2 + lado * 0.03, 0.1, z), color: '#2c3036' });
  }
  return armar(partes);
}

/** Nave de escolta (Avelí): casco fino y claro, dos velas latinas del dueño y gallardete. */
function naveEscolta(): BufferGeometry {
  const latina = (z: number, alto: number): BufferGeometry => new ConeGeometry(alto * 0.45, alto, 3).scale(1, 1, 0.08).rotateZ(-0.35).rotateY(Math.PI / 2).translate(0, 0.16 + alto / 2, z);
  return armar([
    { g: new CylinderGeometry(0.11, 0.07, 0.72, 7).rotateX(Math.PI / 2).scale(1, 0.75, 1).translate(0, 0.06, 0), color: '#c9a26a' }, // casco
    { g: new BoxGeometry(0.17, 0.08, 0.14).translate(0, 0.14, -0.26), color: '#a8834f' }, // popa alta
    { g: new BoxGeometry(0.2, 0.02, 0.6).translate(0, 0.1, 0), color: '#2a9fd6' }, // franja de mar
    { g: new CylinderGeometry(0.01, 0.01, 0.5, 5).translate(0, 0.35, 0.1), color: EQUIPO },
    { g: new CylinderGeometry(0.009, 0.009, 0.4, 5).translate(0, 0.3, -0.14), color: EQUIPO },
    { g: latina(0.12, 0.4), jugador: true },
    { g: latina(-0.12, 0.32), jugador: true },
    { g: new BoxGeometry(0.01, 0.04, 0.12).translate(0, 0.58, 0.15), jugador: true }, // gallardete
    { g: new CylinderGeometry(0.018, 0.022, 0.07, 6).rotateZ(Math.PI / 2).translate(0.1, 0.12, 0.05), color: '#2c3036' }, // cañones de proa
    { g: new CylinderGeometry(0.018, 0.022, 0.07, 6).rotateZ(Math.PI / 2).translate(-0.1, 0.12, 0.05), color: '#2c3036' },
  ]);
}

/** Nave ferrada (Avelí, engranajes): casco de hierro remachado, chimenea, ruedas de paletas. */
function naveFerrada(): BufferGeometry {
  const rueda = (x: number): BufferGeometry => new TorusGeometry(0.085, 0.025, 4, 8).rotateY(Math.PI / 2).translate(x, 0.1, 0);
  return armar([
    { g: new BoxGeometry(0.26, 0.13, 0.66).translate(0, 0.065, 0), color: '#4a4f57' }, // casco
    { g: new ConeGeometry(0.13, 0.18, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.7, 1).translate(0, 0.08, 0.41), color: '#4a4f57' }, // proa
    { g: new BoxGeometry(0.27, 0.025, 0.62).translate(0, 0.11, 0), jugador: true }, // franja del dueño
    { g: new BoxGeometry(0.18, 0.1, 0.22).translate(0, 0.18, -0.12), color: '#6a6f77' }, // castillo
    { g: new CylinderGeometry(0.045, 0.05, 0.24, 8).translate(0, 0.32, 0.02), color: '#2c3036' }, // chimenea
    { g: new CylinderGeometry(0.052, 0.052, 0.035, 8).translate(0, 0.4, 0.02), jugador: true }, // aro de la chimenea
    { g: new CylinderGeometry(0.009, 0.009, 0.4, 5).translate(0, 0.33, 0.2), color: EQUIPO }, // mástil corto
    { g: new BoxGeometry(0.2, 0.15, 0.01).translate(0, 0.38, 0.2), jugador: true }, // vela
    { g: rueda(0.15), color: '#7a5434' },
    { g: rueda(-0.15), color: '#7a5434' },
    { g: new CylinderGeometry(0.026, 0.03, 0.1, 6).rotateX(Math.PI / 2).translate(0, 0.2, 0.06), color: '#2c3036' }, // cañón en cubierta
  ]);
}

const cache = new Map<string, BufferGeometry>();

/** Geometría de un tipo con el detalle de su pueblo (compartida; se arma al primer uso). */
export function geometriaUnidad(def: SoloLectura<DefUnidad> | undefined, detalle: DetalleUnidad | null): BufferGeometry {
  const r = recetaDe(def);
  // Los barcos y la bombarda no llevan detalle de pueblo (sin cabeza a la vista).
  const d = r.forma === 'persona' || r.forma === 'jinete' ? detalle : null;
  const clave = `${def?.id ?? '?'}/${d ?? '-'}`;
  let g = cache.get(clave);
  if (g === undefined) {
    g = crearGeometria(r, d);
    cache.set(clave, g);
  }
  return g;
}

/** Al llegar los modelos: se sueltan las figuras de código para rearmar con los modelos. */
export function olvidarUnidades(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}

/** Todas las geometrías que hay ahora en el caché (para no soltarlas al rearmar el mapa). */
export function geometriasUnidadesVivas(): Iterable<BufferGeometry> {
  return cache.values();
}

// --- Material con máscara ------------------------------------------------------------------

export type AnimacionFigura = 'quieto' | 'respira' | 'mecer';

/**
 * Lambert plano con color por vértice. El color de la instancia (setColorAt) solo tiñe donde
 * `mascara` = 1. Con 'respira' la figura se estira apenas conservando el volumen
 * (sx = sz = 1/√sy) y con 'mecer' (barcos) se balancea y sube y baja con el agua. Todo en el
 * shader de vértices con el reloj del oleaje: ni una matriz se toca desde la CPU.
 */
export function materialFiguras(animacion: AnimacionFigura): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['uTiempo'] = TIEMPO_OLAS;
    let mover = '';
    if (animacion === 'respira') {
      mover = `
#ifdef USE_INSTANCING
{
  float fase = uTiempo * 1.6 + instanceMatrix[3].x * 2.3 + instanceMatrix[3].z * 1.9;
  float sy = 1.0 + 0.028 * sin(fase);
  transformed.y *= sy;
  transformed.xz *= inversesqrt(sy);
}
#endif`;
    } else if (animacion === 'mecer') {
      mover = `
#ifdef USE_INSTANCING
{
  float fase = uTiempo * 1.1 + instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
  float a = 0.07 * sin(fase);
  transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xy;
  transformed.y += 0.012 * sin(fase * 1.3 + 1.0);
}
#endif`;
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTiempo;\nattribute float mascara;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${mover}`)
      .replace(
        '#include <color_vertex>',
        `vColor = vec4(1.0);
vColor.rgb *= color;
#ifdef USE_INSTANCING_COLOR
vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, mascara);
#endif`,
      );
  };
  m.customProgramCacheKey = () => `figuras-${animacion}`;
  return m;
}
