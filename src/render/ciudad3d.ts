// Edificios visibles en el racimo de cada ciudad (docs/biblia-arte.md §4.3): los 9 base, los únicos
// de cada pueblo y la cumbre. Cada edificio es UNA geometría con color por vértice y `mascara`
// (lo que va con el color del jugador: techos, toldos, banderas). Los que existen en KayKit Medieval
// Hexagon vienen horneados (scripts/arte/edificios.sh); el resto, y todos mientras cargan, con código.
// También: el tramo de muralla almenado y el humo (sube en el shader con el reloj del oleaje).
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshLambertMaterial,
  SphereGeometry,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TIEMPO_OLAS } from './decorado.ts';
import { colocar, geometriaCargada, geometriaModelo, pintar } from './modelos.ts';

interface ParteM {
  g: BufferGeometry;
  color?: string;
  jugador?: boolean;
}

function conMascara(g: BufferGeometry, valor: number): BufferGeometry {
  if (g.getAttribute('mascara') !== undefined) return g;
  const n = g.getAttribute('position').count;
  g.setAttribute('mascara', new Float32BufferAttribute(new Float32Array(n).fill(valor), 1));
  return g;
}

function juntar(gs: readonly BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries([...gs]);
  if (g === null) throw new Error('ciudad3d: geometrías incompatibles');
  return g;
}

function armar(partes: readonly ParteM[], extra: readonly BufferGeometry[] = []): BufferGeometry {
  return juntar([
    ...partes.map((p) => conMascara(pintar(p.g, p.jugador === true ? '#ffffff' : (p.color ?? '#ffffff')), p.jugador === true ? 1 : 0)),
    ...extra.map((g) => conMascara(g.clone(), 0)),
  ]);
}

/** Un modelo horneado (copia con máscara) o null si no llegó. */
function modelo(id: string, escala = 1, y = 0): BufferGeometry | null {
  const g = geometriaCargada(id);
  if (g === null) return null;
  return conMascara(colocar(g, 0, 0, 0, escala, undefined, y), 0);
}

const PIEDRA = '#b9ae98';
const PIEDRA_OSCURA = '#8f8676';
const MADERA = '#8a6040';
const MADERA_OSCURA = '#5e3f28';
const CAL = '#ece3cf';
const VERDE = '#4f8a3a';

/** Techo a dos aguas de ancho a, fondo f y alto h, con la base en y. */
const dosAguas = (a: number, f: number, h: number, y: number): BufferGeometry =>
  new CylinderGeometry(1, 1, f, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(a / Math.sqrt(3), h / 1.5, 1).translate(0, y + h / 3, 0);

/** Banderín del dueño en un asta (alto total h) en (x, z). */
function banderin(x: number, z: number, h: number): ParteM[] {
  return [
    { g: new CylinderGeometry(0.006, 0.006, h, 4).translate(x, h / 2, z), color: MADERA_OSCURA },
    { g: new BoxGeometry(0.008, 0.045, 0.075).translate(x, h - 0.03, z + 0.04), jugador: true },
  ];
}

// --- Recetas -------------------------------------------------------------------------------

function monumento(): BufferGeometry {
  return armar([
    { g: new BoxGeometry(0.16, 0.04, 0.16).translate(0, 0.02, 0), color: PIEDRA_OSCURA },
    { g: new BoxGeometry(0.12, 0.03, 0.12).translate(0, 0.055, 0), color: PIEDRA },
    { g: new BoxGeometry(0.07, 0.24, 0.05).translate(0, 0.19, 0), color: '#d8d0bc' }, // estela
    { g: new ConeGeometry(0.05, 0.05, 4).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(0, 0.335, 0), color: '#d8d0bc' },
    { g: new BoxGeometry(0.075, 0.03, 0.055).translate(0, 0.26, 0), jugador: true }, // franja tallada
  ]);
}

function granero(): BufferGeometry {
  return armar([
    { g: new CylinderGeometry(0.055, 0.06, 0.2, 9).translate(-0.05, 0.1, 0), color: '#d8c49a' }, // silo
    { g: new ConeGeometry(0.07, 0.08, 9).translate(-0.05, 0.24, 0), jugador: true },
    { g: new BoxGeometry(0.12, 0.1, 0.13).translate(0.06, 0.05, 0.01), color: '#a5764a' }, // granero
    { g: dosAguas(0.14, 0.15, 0.07, 0.1).translate(0.06, 0, 0.01), jugador: true },
    { g: new BoxGeometry(0.04, 0.06, 0.005).translate(0.06, 0.03, 0.08), color: MADERA_OSCURA }, // portón
  ]);
}

function biblioteca(): BufferGeometry {
  const partes: ParteM[] = [
    { g: new BoxGeometry(0.24, 0.025, 0.17).translate(0, 0.0125, 0), color: PIEDRA_OSCURA }, // escalinata
    { g: new BoxGeometry(0.2, 0.12, 0.13).translate(0, 0.085, -0.01), color: CAL },
    { g: dosAguas(0.24, 0.17, 0.08, 0.145), color: '#3f6fa8' }, // techo azulado (biblia)
    { g: new BoxGeometry(0.06, 0.05, 0.005).translate(0, 0.1, 0.06), jugador: true }, // estandarte
  ];
  for (const x of [-0.08, -0.03, 0.03, 0.08]) partes.push({ g: new CylinderGeometry(0.01, 0.01, 0.12, 5).translate(x, 0.085, 0.07), color: '#f4efe2' }); // columnas
  for (const x of [-0.09, 0.09]) partes.push({ g: new BoxGeometry(0.03, 0.04, 0.01).translate(x, 0.045, 0.09), color: '#c9b48a' }); // tablillas
  return armar(partes);
}

/** Tramo de muralla (largo 1 en x, base en y = 0) con almenas: se escala al lado del hexágono. */
let tramo: BufferGeometry | null = null;
export function geometriaTramoMuralla(): BufferGeometry {
  if (tramo !== null) return tramo;
  const partes: ParteM[] = [
    { g: new BoxGeometry(1, 0.13, 0.07).translate(0, 0.065, 0), color: PIEDRA },
    { g: new BoxGeometry(1, 0.015, 0.08).translate(0, 0.137, 0), color: PIEDRA_OSCURA },
  ];
  for (let k = 0; k < 6; k++) partes.push({ g: new BoxGeometry(0.08, 0.05, 0.08).translate(-0.42 + k * 0.168, 0.165, 0), color: PIEDRA });
  // Torrecilla en una punta (la otra la pone el tramo vecino).
  partes.push({ g: new CylinderGeometry(0.055, 0.06, 0.22, 7).translate(0.5, 0.11, 0), color: PIEDRA });
  partes.push({ g: new ConeGeometry(0.07, 0.08, 7).translate(0.5, 0.26, 0), jugador: true });
  tramo = armar(partes);
  return tramo;
}

/** Muelle: tablones hacia +z (el agua), pilotes, una caja y el banderín. Origen en la orilla. */
function puerto(): BufferGeometry {
  const partes: ParteM[] = [
    { g: new BoxGeometry(0.12, 0.02, 0.42).translate(0, 0.05, 0.17), color: MADERA },
    { g: new BoxGeometry(0.2, 0.02, 0.08).translate(0, 0.05, 0.36), color: MADERA },
    ...banderin(0.08, 0.36, 0.22),
  ];
  for (const z of [0.02, 0.17, 0.33]) for (const x of [-0.055, 0.055]) partes.push({ g: new CylinderGeometry(0.012, 0.012, 0.14, 5).translate(x, 0.0, z), color: MADERA_OSCURA });
  return armar(partes, [colocar(geometriaModelo('caja'), -0.03, 0.08, 0.4, 1, undefined, 0.06), colocar(geometriaModelo('saco'), 0.03, 0.02, 1.2, 1, undefined, 0.06)]);
}

function observatorio(): BufferGeometry {
  const base = modelo('e-torre-base');
  const alto = base !== null ? 0.3 : 0.26;
  const cupula: ParteM[] = [
    { g: new CylinderGeometry(0.1, 0.1, 0.02, 10).translate(0, alto + 0.01, 0), color: PIEDRA_OSCURA },
    { g: new SphereGeometry(0.085, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, alto + 0.02, 0), color: '#e8eef4' },
    { g: new BoxGeometry(0.02, 0.07, 0.17).rotateX(-0.5).translate(0, alto + 0.07, 0.02), color: '#2f4a6a' }, // ranura
    { g: new CylinderGeometry(0.012, 0.016, 0.13, 6).rotateX(-0.9).translate(0, alto + 0.09, 0.07), jugador: true }, // anteojo
  ];
  if (base !== null) return armar(cupula, [base]);
  return armar([{ g: new CylinderGeometry(0.075, 0.09, alto, 8).translate(0, alto / 2, 0), color: PIEDRA }, ...cupula]);
}

function mercadoCodigo(): BufferGeometry {
  const partes: ParteM[] = [];
  for (const [x, z] of [
    [-0.07, 0.03],
    [0.07, -0.03],
  ] as const) {
    partes.push({ g: new BoxGeometry(0.11, 0.05, 0.08).translate(x, 0.025, z), color: MADERA });
    for (const dx of [-0.05, 0.05]) partes.push({ g: new CylinderGeometry(0.006, 0.006, 0.13, 4).translate(x + dx, 0.065, z + 0.04), color: MADERA_OSCURA });
    partes.push({ g: new BoxGeometry(0.13, 0.012, 0.11).rotateX(0.25).translate(x, 0.13, z), jugador: true }); // toldo
  }
  return armar(partes);
}

function temploCodigo(): BufferGeometry {
  return armar([
    { g: new BoxGeometry(0.16, 0.03, 0.2).translate(0, 0.015, 0), color: PIEDRA_OSCURA },
    { g: new BoxGeometry(0.12, 0.14, 0.16).translate(0, 0.1, 0), color: CAL },
    { g: new ConeGeometry(0.12, 0.12, 4).rotateY(Math.PI / 4).translate(0, 0.23, 0), jugador: true },
    { g: new BoxGeometry(0.04, 0.06, 0.005).translate(0, 0.06, 0.082), color: MADERA_OSCURA },
  ]);
}

function cuartelCodigo(): BufferGeometry {
  const partes: ParteM[] = [
    { g: new BoxGeometry(0.18, 0.12, 0.14).translate(0, 0.06, 0), color: PIEDRA },
    { g: new BoxGeometry(0.07, 0.22, 0.07).translate(0.07, 0.11, -0.03), color: PIEDRA_OSCURA },
    ...banderin(0.07, -0.03, 0.32),
  ];
  for (const x of [-0.07, -0.02, 0.03]) partes.push({ g: new BoxGeometry(0.03, 0.03, 0.03).translate(x, 0.135, 0.055), color: PIEDRA });
  return armar(partes);
}

function casaDeLaSal(): BufferGeometry {
  const partes: ParteM[] = [
    { g: new BoxGeometry(0.17, 0.1, 0.12).translate(0, 0.05, -0.02), color: '#f3eee2' },
    { g: new SphereGeometry(0.075, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.8, 0.8).translate(0, 0.1, -0.02), jugador: true },
    { g: new ConeGeometry(0.035, 0.045, 7).translate(0.07, 0.022, 0.08), color: '#fbfaf5' }, // montones de sal
    { g: new ConeGeometry(0.03, 0.038, 7).translate(0.02, 0.019, 0.09), color: '#fbfaf5' },
  ];
  return armar(partes, [colocar(geometriaModelo('saco'), -0.06, 0.07, 0.4), colocar(geometriaModelo('saco'), -0.02, 0.08, 1.9)]);
}

function lonja(): BufferGeometry {
  const partes: ParteM[] = [{ g: new BoxGeometry(0.22, 0.02, 0.16).translate(0, 0.04, 0), color: MADERA }];
  for (const x of [-0.09, 0.09]) for (const z of [-0.06, 0.06]) partes.push({ g: new CylinderGeometry(0.008, 0.008, 0.2, 4).translate(x, 0.1, z), color: MADERA_OSCURA });
  partes.push({ g: dosAguas(0.25, 0.18, 0.06, 0.19), jugador: true });
  partes.push({ g: new BoxGeometry(0.2, 0.012, 0.012).translate(0, 0.19, 0.085), color: '#2a9fd6' }); // borde de ola
  return armar(partes, [colocar(geometriaModelo('caja'), -0.05, 0.0, 0.3, 1, undefined, 0.05), colocar(geometriaModelo('caja'), 0.05, 0.02, 1.1, 1, undefined, 0.05)]);
}

function posteDeLinajes(): BufferGeometry {
  const colores = ['#8a5a34', '#c8a050', '#6b3a24', '#d9c9a0'];
  const partes: ParteM[] = [{ g: new CylinderGeometry(0.06, 0.07, 0.03, 8).translate(0, 0.015, 0), color: PIEDRA_OSCURA }];
  for (let k = 0; k < 4; k++) partes.push({ g: new BoxGeometry(0.07 - k * 0.004, 0.075, 0.07 - k * 0.004).translate(0, 0.07 + k * 0.075, 0), color: colores[k]! });
  partes.push({ g: new BoxGeometry(0.2, 0.025, 0.02).translate(0, 0.27, 0), jugador: true }); // alas
  partes.push({ g: new ConeGeometry(0.045, 0.06, 4).translate(0, 0.36, 0), jugador: true });
  for (const y of [0.09, 0.165]) partes.push({ g: new BoxGeometry(0.03, 0.012, 0.01).translate(0, y, 0.037), color: '#2a2018' }); // ojos tallados
  return armar(partes);
}

function jardinDeSanacion(): BufferGeometry {
  const partes: ParteM[] = [{ g: new CylinderGeometry(0.13, 0.13, 0.02, 10).translate(0, 0.01, 0), color: '#7aa04a' }];
  for (const x of [-0.05, 0.05]) for (const z of [-0.05, 0.05]) partes.push({ g: new CylinderGeometry(0.007, 0.007, 0.13, 4).translate(x, 0.075, z), color: MADERA_OSCURA });
  partes.push({ g: new ConeGeometry(0.1, 0.08, 4).rotateY(Math.PI / 4).translate(0, 0.18, 0), jugador: true });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    partes.push({ g: new IcosahedronGeometry(0.03, 0).translate(Math.cos(a) * 0.105, 0.035, Math.sin(a) * 0.105), color: k % 2 === 0 ? VERDE : '#6aa848' });
    if (k % 2 === 1) partes.push({ g: new IcosahedronGeometry(0.012, 0).translate(Math.cos(a) * 0.105, 0.065, Math.sin(a) * 0.105), color: '#f0d24a' });
  }
  return armar(partes);
}

function casaDeCanterosCodigo(): BufferGeometry {
  return armar([
    { g: new CylinderGeometry(0.07, 0.085, 0.3, 8).translate(0, 0.15, 0), color: PIEDRA_OSCURA },
    { g: new ConeGeometry(0.09, 0.1, 8).translate(0, 0.35, 0), jugador: true },
  ]);
}

function galeriaCodigo(): BufferGeometry {
  return armar([
    { g: new IcosahedronGeometry(0.12, 0).scale(1.2, 0.8, 1).translate(0, 0.06, -0.03), color: '#8c8378' },
    { g: new BoxGeometry(0.07, 0.07, 0.04).translate(0, 0.035, 0.08), color: '#2a2420' },
    { g: new BoxGeometry(0.09, 0.015, 0.05).translate(0, 0.075, 0.08), jugador: true },
  ]);
}

// Cumbres: más grandes que todo lo demás de la ciudad (se leen desde el mapa entero).
function granForja(): BufferGeometry {
  const herreria = modelo('e-herreria', 1.25);
  const chimenea: ParteM[] = [
    { g: new CylinderGeometry(0.05, 0.07, 0.5, 8).translate(-0.12, 0.25, -0.1), color: PIEDRA_OSCURA },
    { g: new CylinderGeometry(0.06, 0.06, 0.04, 8).translate(-0.12, 0.5, -0.1), jugador: true },
    { g: new BoxGeometry(0.1, 0.05, 0.05).translate(0.12, 0.025, 0.14), color: '#2c3036' }, // yunque
    { g: new BoxGeometry(0.14, 0.02, 0.05).translate(0.12, 0.06, 0.14), color: '#3c4046' },
  ];
  if (herreria !== null) return armar(chimenea, [herreria]);
  return armar([{ g: new BoxGeometry(0.28, 0.16, 0.22).translate(0, 0.08, 0), color: PIEDRA }, { g: dosAguas(0.3, 0.24, 0.1, 0.16), jugador: true }, ...chimenea]);
}
/** Dónde sale el humo de la gran forja (relativo al edificio, sin escala). */
const HUMO_FORJA: readonly [number, number, number] = [-0.12, 0.53, -0.1];

function granFaro(): BufferGeometry {
  const partes: ParteM[] = [{ g: new CylinderGeometry(0.13, 0.15, 0.06, 10).translate(0, 0.03, 0), color: PIEDRA_OSCURA }];
  const tramos = 5;
  for (let k = 0; k < tramos; k++) {
    const r0 = 0.1 - k * 0.01;
    partes.push({ g: new CylinderGeometry(r0 - 0.01, r0, 0.13, 10).translate(0, 0.06 + 0.065 + k * 0.13, 0), ...(k % 2 === 0 ? { color: '#f3efe6' } : { jugador: true }) });
  }
  const yTope = 0.06 + tramos * 0.13;
  partes.push({ g: new CylinderGeometry(0.08, 0.08, 0.02, 10).translate(0, yTope + 0.01, 0), color: '#3c4046' }); // galería
  partes.push({ g: new CylinderGeometry(0.045, 0.045, 0.08, 8).translate(0, yTope + 0.06, 0), color: '#ffe27a' }); // luz
  partes.push({ g: new ConeGeometry(0.065, 0.09, 8).translate(0, yTope + 0.145, 0), jugador: true });
  return armar(partes);
}

function arbolDelConsejo(): BufferGeometry {
  const partes: ParteM[] = [
    { g: new CylinderGeometry(0.17, 0.17, 0.03, 10).translate(0, 0.015, 0), color: '#a98b5c' }, // plataforma
    { g: new CylinderGeometry(0.05, 0.09, 0.42, 7).translate(0, 0.21, 0), color: '#6b4a2f' },
    { g: new CylinderGeometry(0.02, 0.03, 0.2, 5).rotateZ(0.9).translate(0.09, 0.3, 0), color: '#6b4a2f' }, // ramas
    { g: new CylinderGeometry(0.02, 0.03, 0.2, 5).rotateZ(-0.9).translate(-0.09, 0.33, 0.02), color: '#6b4a2f' },
    { g: new IcosahedronGeometry(0.2, 0).scale(1, 0.75, 1).translate(0, 0.52, 0), color: '#3f7a32' },
    { g: new IcosahedronGeometry(0.13, 0).translate(0.15, 0.42, 0.04), color: '#4f8a3a' },
    { g: new IcosahedronGeometry(0.13, 0).translate(-0.15, 0.45, -0.03), color: '#468236' },
  ];
  // Faroles del dueño colgando de las ramas.
  for (const [x, z] of [
    [0.16, 0.08],
    [-0.15, 0.09],
    [0.02, 0.17],
  ] as const) {
    partes.push({ g: new CylinderGeometry(0.003, 0.003, 0.07, 3).translate(x, 0.32, z), color: '#3a2a1a' });
    partes.push({ g: new BoxGeometry(0.035, 0.045, 0.035).translate(x, 0.27, z), jugador: true });
  }
  return armar(partes);
}

/** Cumbre de un pueblo que no conocemos: obelisco grande del dueño. */
function cumbreGenerica(): BufferGeometry {
  return armar([
    { g: new BoxGeometry(0.22, 0.05, 0.22).translate(0, 0.025, 0), color: PIEDRA_OSCURA },
    { g: new CylinderGeometry(0.03, 0.07, 0.6, 4).rotateY(Math.PI / 4).translate(0, 0.35, 0), color: '#e8e0cc' },
    { g: new ConeGeometry(0.045, 0.08, 4).rotateY(Math.PI / 4).translate(0, 0.69, 0), jugador: true },
  ]);
}

/** Edificio que no conocemos (de datos futuros): casita con techo del dueño. */
function edificioGenerico(): BufferGeometry {
  return armar([
    { g: new BoxGeometry(0.13, 0.1, 0.11).translate(0, 0.05, 0), color: CAL },
    { g: dosAguas(0.15, 0.13, 0.07, 0.1), jugador: true },
  ]);
}

function crear(id: string): BufferGeometry {
  switch (id) {
    case 'monumento':
      return monumento();
    case 'granero':
      return granero();
    case 'biblioteca':
      return biblioteca();
    case 'mercado':
      return modelo('e-mercado') ?? mercadoCodigo();
    case 'templo':
      return modelo('e-templo') ?? temploCodigo();
    case 'cuartel':
      return modelo('e-cuartel') ?? cuartelCodigo();
    case 'puerto':
      return puerto();
    case 'observatorio':
      return observatorio();
    case 'casa-de-canteros':
      return modelo('e-torreon') ?? casaDeCanterosCodigo();
    case 'galeria-honda':
      return modelo('e-mina') ?? galeriaCodigo();
    case 'casa-de-la-sal':
      return casaDeLaSal();
    case 'lonja-de-las-mareas':
      return lonja();
    case 'poste-de-los-linajes':
      return posteDeLinajes();
    case 'jardin-de-sanacion':
      return jardinDeSanacion();
    case 'pozo':
      return modelo('e-pozo') ?? armar([{ g: new CylinderGeometry(0.06, 0.06, 0.06, 8).translate(0, 0.03, 0), color: PIEDRA }]);
    case 'la-gran-forja':
      return granForja();
    case 'el-gran-faro':
      return granFaro();
    case 'el-arbol-del-consejo':
      return arbolDelConsejo();
    case 'cumbre':
      return cumbreGenerica();
    default:
      return edificioGenerico();
  }
}

const cache = new Map<string, BufferGeometry>();
/** Geometría de un edificio (o cumbre: su id de tecnología). Compartida; se arma al primer uso. */
export function geometriaEdificio(id: string): BufferGeometry {
  const clave = CUMBRES_CONOCIDAS.has(id) || id === 'cumbre' || EDIFICIOS_CONOCIDOS.has(id) || id === 'pozo' ? id : '?';
  let g = cache.get(clave);
  if (g === undefined) {
    g = crear(clave);
    cache.set(clave, g);
  }
  return g;
}

export function olvidarEdificios(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}

const EDIFICIOS_CONOCIDOS = new Set([
  'monumento',
  'granero',
  'biblioteca',
  'muralla',
  'mercado',
  'templo',
  'cuartel',
  'puerto',
  'observatorio',
  'casa-de-canteros',
  'galeria-honda',
  'casa-de-la-sal',
  'lonja-de-las-mareas',
  'poste-de-los-linajes',
  'jardin-de-sanacion',
]);
export const CUMBRES_CONOCIDAS = new Set(['la-gran-forja', 'el-gran-faro', 'el-arbol-del-consejo']);

/**
 * Lugar fijo de cada edificio en el racimo (ángulo en grados desde +z, hacia +x, y radio en
 * casillas): así no se mueven cuando se construye otro. El frente (+z, hacia la cámara) queda
 * libre para la unidad que esté en la ciudad. Los únicos de cada pueblo toman los lugares 'unico1'
 * y 'unico2' en el orden en que se construyeron. La muralla y el puerto se ponen aparte.
 */
export const LUGAR_EDIFICIO: Readonly<Record<string, { angulo: number; radio: number }>> = {
  templo: { angulo: 180, radio: 0.58 },
  observatorio: { angulo: 148, radio: 0.6 },
  biblioteca: { angulo: 212, radio: 0.6 },
  mercado: { angulo: 92, radio: 0.6 },
  cuartel: { angulo: 268, radio: 0.6 },
  granero: { angulo: 60, radio: 0.62 },
  monumento: { angulo: 300, radio: 0.62 },
  unico1: { angulo: 120, radio: 0.62 },
  unico2: { angulo: 240, radio: 0.62 },
  otro: { angulo: 330, radio: 0.5 },
};
/** La cumbre: grande, atrás a la derecha de la plaza. */
export const LUGAR_CUMBRE = { angulo: 135, radio: 0.3 };
export const ESCALA_CUMBRE = 1.15;

/** Lugares candidatos para las casas (se usan los que no chocan con edificios), del centro hacia afuera. */
export const LUGARES_CASAS_RACIMO: readonly { angulo: number; radio: number }[] = [
  { angulo: 60, radio: 0.3 },
  { angulo: 300, radio: 0.3 },
  { angulo: 105, radio: 0.34 },
  { angulo: 255, radio: 0.34 },
  { angulo: 205, radio: 0.3 },
  { angulo: 155, radio: 0.32 },
  { angulo: 40, radio: 0.55 },
  { angulo: 320, radio: 0.55 },
  { angulo: 180, radio: 0.32 },
  { angulo: 75, radio: 0.48 },
  { angulo: 285, radio: 0.48 },
];

/** Dónde sale el humo de un edificio (relativo a él, sin escala), o null si no humea. */
export function humoDe(id: string): readonly [number, number, number] | null {
  return id === 'la-gran-forja' ? HUMO_FORJA : null;
}

// --- Humo -----------------------------------------------------------------------------------

let bocanada: BufferGeometry | null = null;
export function geometriaHumo(): BufferGeometry {
  bocanada ??= conMascara(pintar(new IcosahedronGeometry(0.035, 0), '#e4e2dc'), 0);
  return bocanada;
}

/**
 * Humo: cada bocanada sube, crece y se achica hasta desaparecer, en bucle. La fase sale del giro
 * de la instancia (columna 0 de su matriz), así 3 bocanadas en el mismo punto suben escalonadas.
 * Con ?olas=0 el reloj no avanza: quedan quietas a distintas alturas.
 */
export function materialHumo(): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['uTiempo'] = TIEMPO_OLAS;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTiempo;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  vec3 c0 = instanceMatrix[0].xyz;
  float fase = atan(-c0.z, c0.x) / 6.2831853 + 0.5;
  float t = fract(uTiempo * 0.3 + fase);
  transformed *= (0.55 + 1.5 * t) * (1.0 - smoothstep(0.7, 1.0, t));
  // Sube en el eje Y del mundo (la instancia está girada: se deshace el giro para el desvío).
  transformed += vec3(0.0, t * 0.42, 0.0) * mat3(instanceMatrix) / dot(c0, c0);
  transformed.x += t * 0.05;
}
#endif`,
    );
  };
  m.customProgramCacheKey = () => 'humo';
  return m;
}
