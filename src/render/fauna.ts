// Fauna ambiental (docs/biblia-arte.md §4.1): animales de Quaternius en la tierra (ovejas, vacas,
// ciervos, lobos, zorros), aves y aletas hechas con código. Solo adorna: no es parte del juego.
// Se siembra con azarDecorativo (nunca Math.random) en casillas vistas AHORA (niebla 2) y libres
// (sin ciudad, unidad, asentamiento ni vestigio).
//
// Las micro-animaciones van en el shader de vértices con el mismo reloj del oleaje (TIEMPO_OLAS):
// no se toca ninguna matriz desde la CPU y no hay cuadros extra. Con ?olas=0 el reloj no avanza y
// todo queda quieto (y el mapa vuelve a dibujar solo cuando algo cambia).
import {
  BufferGeometry,
  ConeGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  OctahedronGeometry,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { azarDecorativo } from './aspecto.ts';
import { TIEMPO_OLAS, type PiezaDecorado } from './decorado.ts';
import { juntarPartes, type IdModelo } from './modelos.ts';

/** Aves y aletas (código). Los animales de tierra son modelos (IdModelo). */
export type TipoVolador = 'ave' | 'ave-tropical' | 'aguila' | 'aleta';

/** Un animal de tierra relativo al centro de su casilla. */
export interface AnimalTierra {
  modelo: IdModelo;
  dx: number;
  dz: number;
  rotY: number;
  escala: number;
}

/** Un volador: el centro de su vuelo (relativo a la casilla) y a qué altura sobre el suelo. */
export interface Volador {
  tipo: TipoVolador;
  dx: number;
  dz: number;
  alto: number;
  /** Giro inicial del recorrido (que no vuelen todos sincronizados). */
  rotY: number;
}

export interface FaunaCasilla {
  tierra: AnimalTierra[];
  aire: Volador[];
}

/** Radio aproximado que ocupa un animal en el suelo (para no pisar árboles ni rocas). */
const RADIO_ANIMAL = 0.12;
/** Los modelos se hornearon a tamaño "real" de maqueta; en el mapa se ven un poco más grandes. */
const ESCALA_ANIMAL = 1.3;

/**
 * Fauna de una casilla. `libre` dice si un punto está libre de centro ocupado, recurso y río (la
 * misma regla que el decorado) y `ocupadas` son las piezas de decorado que ya hay.
 * `agua`: la casilla se dibuja como agua (costa u océano).
 */
export function faunaDeCasilla(
  terreno: string,
  indice: number,
  semilla: number,
  ocupadas: readonly PiezaDecorado[],
  libre: (dx: number, dz: number, radio: number) => boolean,
): FaunaCasilla {
  const z = (canal: number): number => azarDecorativo(indice, semilla, 900 + canal);
  const salida: FaunaCasilla = { tierra: [], aire: [] };

  /** Pone hasta `cuantos` animales del modelo en lugares libres cerca de un punto de la casilla. */
  const manada = (modelos: readonly IdModelo[], cuantos: number, escala = ESCALA_ANIMAL): void => {
    const a0 = z(10) * Math.PI * 2;
    const r0 = 0.15 + z(11) * 0.35;
    const cx = Math.cos(a0) * r0;
    const cz = Math.sin(a0) * r0;
    const rumbo = z(12) * Math.PI * 2; // la manada mira más o menos para el mismo lado
    for (let k = 0, intento = 0; k < cuantos && intento < cuantos * 4; intento++) {
      const a = z(20 + intento) * Math.PI * 2;
      const r = k === 0 ? 0 : 0.1 + z(40 + intento) * 0.08;
      const dx = cx + Math.cos(a) * r;
      const dz = cz + Math.sin(a) * r;
      if (Math.hypot(dx, dz) > 0.62) continue;
      if (!libre(dx, dz, RADIO_ANIMAL * escala)) continue;
      if (ocupadas.some((p) => Math.hypot(p.dx - dx, p.dz - dz) < RADIO_ANIMAL * escala + 0.06 * p.escala)) continue;
      if (salida.tierra.some((p) => Math.hypot(p.dx - dx, p.dz - dz) < 0.12 * escala)) continue;
      salida.tierra.push({
        modelo: modelos[Math.min(modelos.length - 1, Math.floor(z(60 + k) * modelos.length))]!,
        dx,
        dz,
        rotY: rumbo + (z(70 + k) - 0.5) * 1.2,
        escala: escala * (0.9 + z(80 + k) * 0.2),
      });
      k++;
    }
  };
  const volar = (tipo: TipoVolador, alto: number): void => {
    salida.aire.push({ tipo, dx: (z(90) - 0.5) * 0.5, dz: (z(91) - 0.5) * 0.5, alto, rotY: z(92) * Math.PI * 2 });
  };

  const u = z(0); // ¿hay fauna en esta casilla? (porcentajes de la tabla 4.1)
  switch (terreno) {
    case 'pradera':
      if (u < 0.15) {
        const v = z(1);
        if (v < 0.5) manada(['oveja'], 2 + Math.floor(z(2) * 2));
        else if (v < 0.75) manada(['vaca'], 1 + Math.floor(z(2) * 2));
        else manada(['cierva', 'cierva', 'ciervo'], 1 + Math.floor(z(2) * 2));
      }
      break;
    case 'colinas':
      if (u < 0.1) manada(['oveja'], 1 + Math.floor(z(2) * 2));
      break;
    case 'tundra':
      if (u < 0.09) manada(['ciervo', 'cierva'], 1 + Math.floor(z(2) * 2));
      else if (u < 0.13) manada(['lobo'], 1 + Math.floor(z(2) * 2));
      break;
    case 'bosque':
      if (u < 0.1) volar('ave', 0.75);
      else if (u < 0.16) manada(['zorro'], 1);
      break;
    case 'selva':
      if (u < 0.14) volar('ave-tropical', 0.7);
      break;
    case 'montana':
      if (u < 0.18) volar('aguila', 1.0);
      break;
    case 'oceano':
      if (u < 0.05) volar('aleta', 0);
      break;
    default:
      break;
  }
  return salida;
}

// --- Geometrías de los voladores ---------------------------------------------------------------

/**
 * Ave mirando a +z con las alas a lo largo de x: cuerpo (octaedro estirado) y dos alas planas.
 * El shader sube y baja las puntas de las alas (los vértices con |x| grande).
 */
function ave(envergadura: number, cuerpo: string, alas: string): BufferGeometry {
  const ala = (lado: 1 | -1): BufferGeometry => {
    const g = new BufferGeometry();
    const e = envergadura / 2;
    // triángulo: raíz del ala (dos puntos junto al cuerpo) y punta
    // dos veces, con el orden al revés: se ve desde arriba y desde abajo (sin material de dos caras)
    const v = new Float32Array([0, 0, 0.02, lado * e, 0, -0.01, 0, 0, -0.03, 0, 0, 0.02, 0, 0, -0.03, lado * e, 0, -0.01]);
    g.setAttribute('position', new Float32BufferAttribute(v, 3));
    return g;
  };
  return juntarPartes([
    { geometria: new OctahedronGeometry(0.03, 0).scale(0.6, 0.6, 1.8), color: cuerpo },
    { geometria: ala(1), color: alas },
    { geometria: ala(-1), color: alas },
    { geometria: new ConeGeometry(0.01, 0.025, 3).rotateX(Math.PI / 2).translate(0, 0, 0.06), color: '#f0b030' },
  ]);
}

/** Aleta dorsal (triángulo vertical) que asoma del agua, más una onda chata alrededor. */
function aleta(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array([0, 0, 0.05, 0, 0.07, -0.02, 0, 0, -0.05, 0, 0, 0.05, 0, 0, -0.05, 0, 0.07, -0.02]), 3));
  return juntarPartes([
    { geometria: g, color: '#3a4a5a' },
    { geometria: new OctahedronGeometry(0.06, 0).scale(1.3, 0.04, 1.3).translate(0, 0.005, 0), color: '#d8ecf0' },
  ]);
}

const geometriasVoladores = new Map<TipoVolador, BufferGeometry>();
export function geometriaVolador(t: TipoVolador): BufferGeometry {
  let g = geometriasVoladores.get(t);
  if (g === undefined) {
    g = t === 'ave' ? ave(0.12, '#5a4a3a', '#6a5a48') : t === 'ave-tropical' ? ave(0.12, '#e8402a', '#2a9ad8') : t === 'aguila' ? ave(0.22, '#4a3a2c', '#5a4634') : aleta();
    geometriasVoladores.set(t, g);
  }
  return g;
}

export const TIPOS_VOLADOR: readonly TipoVolador[] = ['ave', 'ave-tropical', 'aguila', 'aleta'];

// --- Materiales animados -----------------------------------------------------------------------

/** Material de los modelos quietos (recursos, props): Lambert plano con color por vértice. */
export function materialModelos(): MeshLambertMaterial {
  return new MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
}

/**
 * Animales de tierra: "respiran" (se estiran apenas en alto, conservando el volumen) y giran un
 * poco la cabeza de lado a lado, cada uno con su fase (sale de su posición en el mundo).
 */
export function materialRespira(): MeshLambertMaterial {
  const m = materialModelos();
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['uTiempo'] = TIEMPO_OLAS;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTiempo;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float fase = uTiempo * 1.7 + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;
  float sy = 1.0 + 0.035 * sin(fase);
  transformed.y *= sy;
  transformed.xz *= inversesqrt(sy); // el volumen no cambia (squash-and-stretch)
  // La mitad de adelante (z > 0: cabeza) gira apenas de lado.
  float g = 0.12 * sin(fase * 0.37) * smoothstep(0.0, 0.08, transformed.z);
  transformed.xz = mat2(cos(g), sin(g), -sin(g), cos(g)) * transformed.xz;
}
#endif`,
    );
  };
  m.customProgramCacheKey = () => 'fauna-respira';
  return m;
}

/**
 * Voladores: el ave queda en (radio, 0, 0) mirando a +z y todo gira alrededor del centro de la
 * instancia (vuela en círculo); las puntas de las alas suben y bajan. Las aletas usan radio chico,
 * sin aleteo, y suben y bajan del agua. Los peces del recurso usan radio 0 (el cardumen gira).
 */
export function materialOrbita(opciones: { radio: number; velocidad: number; aleteo: number; sube: number; clave: string }): MeshLambertMaterial {
  const m = materialModelos();
  const { radio, velocidad, aleteo, sube } = opciones;
  const f = (n: number): string => n.toFixed(4);
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['uTiempo'] = TIEMPO_OLAS;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTiempo;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float fase = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 2.1;
  // aleteo: sube las puntas (|x| grande) y apenas el cuerpo
  transformed.y += abs(transformed.x) * ${f(aleteo)} * sin(uTiempo * 9.0 + fase * 5.0);
  transformed.y += ${f(sube)} * sin(uTiempo * 0.8 + fase);
  vec3 p = transformed + vec3(${f(radio)}, 0.0, 0.0);
  float a = -(uTiempo * ${f(velocidad)} + fase); // negativo: avanza hacia donde mira (+z)
  transformed = vec3(cos(a) * p.x + sin(a) * p.z, p.y, -sin(a) * p.x + cos(a) * p.z);
}
#endif`,
    );
  };
  m.customProgramCacheKey = () => `fauna-orbita-${opciones.clave}`;
  return m;
}

/** Parámetros del vuelo de cada volador (radio del círculo, vueltas por segundo…). */
export const VUELO: Record<TipoVolador, { radio: number; velocidad: number; aleteo: number; sube: number }> = {
  ave: { radio: 0.35, velocidad: 0.7, aleteo: 0.5, sube: 0.04 },
  'ave-tropical': { radio: 0.28, velocidad: 0.9, aleteo: 0.6, sube: 0.03 },
  aguila: { radio: 0.6, velocidad: 0.35, aleteo: 0.12, sube: 0.06 },
  aleta: { radio: 0.15, velocidad: 0.4, aleteo: 0, sube: 0.02 },
};
