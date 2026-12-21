// La maqueta del mapa: casillas, agua, ríos, recursos, piezas y el resaltado de la casilla tocada.
// Solo LEE el estado (SoloLectura): nunca lo cambia. Todo lo repetido va en InstancedMesh
// (una sola llamada de dibujo para cientos de piezas iguales: clave para el iPad).
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { hexAPixel, hexDeIndice, indiceDeHex, pixelAHex, vecinosEnMapa } from '../engine/hex.ts';
import type {
  CategoriaRecurso,
  Casilla,
  DatosJuego,
  EstadoJuego,
  EstadoNiebla,
  Hex,
  IdMundo,
  Mundo,
  SoloLectura,
} from '../engine/types.ts';
import { aspectoVisible, azarDecorativo } from './aspecto.ts';
import type { LimitesMesa } from './camara.ts';
import type { Escena } from './escena.ts';
import { jugadorPantalla } from './jugadorPantalla.ts';

/** Radio de una casilla en unidades 3D (el `tamano` de hexAPixel). */
export const TAMANO = 1;
/** Altura de la mesa: ahí apoyan todas las casillas. */
const BASE = -0.6;
/** Radio visible del prisma: un poco menor que 1 deja una ranura que dibuja el panal. */
const RADIO_CASILLA = 0.955;

const COLOR_AGUA = '#62b4d8';
const COLOR_RIO = '#3d8fd6';
const COLOR_MESA = '#5a3b28';
const COLOR_RESALTE = '#fff1c4';
const COLOR_RECURSO: Record<CategoriaRecurso, string> = {
  basico: '#f2c94c',
  estrategico: '#b8c4cc',
  lujo: '#d65db1',
  'natural-unico': '#ffffff',
};

/** Lo que el resto del juego necesita del mapa dibujado. */
export interface MapaDibujado {
  readonly mundo: IdMundo;
  readonly limites: LimitesMesa;
  /** Centro del inicio del jugador de la pantalla (para la cámara). */
  readonly centroInicio: { x: number; z: number };
  /** Índice de la casilla bajo (x, y) en píxeles, o null si no hay casilla ahí. */
  casillaEn(x: number, y: number): number | null;
  /** Resalta una casilla (null = ninguna). */
  seleccionar(indice: number | null): void;
  /** Punto 3D encima de la casilla (para poner la tarjeta al lado). */
  puntoSobre(indice: number): Vector3;
  /** Vuelve a armar todo desde un estado nuevo (p. ej. tras una acción del motor). */
  actualizar(estado: SoloLectura<EstadoJuego>): void;
}

// --- Ayudantes para armar instancias -------------------------------------------------------

interface Pieza {
  x: number;
  y: number;
  z: number;
  color: Color;
  rotY?: number;
  escala?: Vector3;
}

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _uno = new Vector3(1, 1, 1);
const EJE_Y = new Vector3(0, 1, 0);

/** Un InstancedMesh con una instancia por pieza (posición, giro, escala y color propios). */
function instanciar(geometria: BufferGeometry, material: Material, piezas: readonly Pieza[]): InstancedMesh {
  // count = 0 está permitido; igual se crea para que el código de abajo no tenga casos raros.
  const malla = new InstancedMesh(geometria, material, Math.max(1, piezas.length));
  malla.count = piezas.length;
  piezas.forEach((p, i) => {
    _q.setFromAxisAngle(EJE_Y, p.rotY ?? 0);
    _p.set(p.x, p.y, p.z);
    _m.compose(_p, _q, p.escala ?? _uno);
    malla.setMatrixAt(i, _m);
    malla.setColorAt(i, p.color);
  });
  malla.instanceMatrix.needsUpdate = true;
  if (malla.instanceColor !== null) malla.instanceColor.needsUpdate = true;
  malla.computeBoundingSphere(); // para el rayo y para no dibujar lo que queda fuera de cámara
  return malla;
}

/** Material plano de maqueta: el color de cada instancia multiplica al blanco. */
function materialPlano(): MeshLambertMaterial {
  return new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
}

/** Lo visto antes (niebla 1) se ve apagado: menos saturado y más oscuro. */
function apagar(color: Color, niebla: EstadoNiebla): Color {
  if (niebla !== 1) return color;
  const gris = (color.r + color.g + color.b) / 3;
  return color.lerp(new Color(gris, gris, gris), 0.5).multiplyScalar(0.6);
}

function libera(grupo: Group): void {
  grupo.traverse((o) => {
    if (o instanceof Mesh) {
      // Las geometrías y materiales de este grupo no se comparten con otros: se pueden soltar.
      o.geometry.dispose();
      const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
      if (o instanceof InstancedMesh) o.dispose();
    }
  });
  grupo.clear();
}

// --- El mapa ---------------------------------------------------------------------------------

export function crearMapa(esc: Escena, estadoInicial: SoloLectura<EstadoJuego>, datos: SoloLectura<DatosJuego>): MapaDibujado {
  const jugador0 = jugadorPantalla(estadoInicial);
  const idMundo = jugador0.inicio.mundo;

  const grupo = new Group(); // todo lo que depende del estado; se rearma en actualizar()
  esc.escena.add(grupo);

  // Resaltado: un anillo hexagonal que se dibuja encima de todo (depthTest: false).
  const anillo = new Mesh(
    new RingGeometry(0.8, 0.99, 6, 1, Math.PI / 2).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: COLOR_RESALTE, transparent: true, opacity: 0.95, depthTest: false }),
  );
  anillo.renderOrder = 10;
  anillo.visible = false;
  esc.escena.add(anillo);

  let estado = estadoInicial;
  let mundo: SoloLectura<Mundo> = obtenerMundo(estado, idMundo);
  let alturas: number[] = [];
  let casillas: InstancedMesh | null = null;
  let seleccion: number | null = null;

  const limites = calcularLimites(mundo);
  const inicio = hexAPixel(jugador0.inicio.hex, TAMANO);

  function construir(): void {
    libera(grupo);
    const jugador = jugadorPantalla(estado);
    mundo = obtenerMundo(estado, idMundo);
    const niebla = mundo.niebla[jugador.id] ?? [];
    const nivel = (i: number): EstadoNiebla => niebla[i] ?? 0;

    alturas = new Array<number>(mundo.casillas.length);
    const piezasCasilla: Pieza[] = [];
    const piezasAgua: Pieza[] = [];
    const esAguaVisible: boolean[] = [];

    mundo.casillas.forEach((c, i) => {
      const n = nivel(i);
      const def = datos.terrenos[c.terreno];
      const a = aspectoVisible(def, n);
      const alto = a.relieve * TAMANO;
      alturas[i] = alto;
      const { x, y: z } = hexAPixel(c.hex, TAMANO);
      // Variación pequeña de tono (fija por casilla) para que la mesa no se vea de plástico.
      const tono = n === 0 ? 0 : (azarDecorativo(i, estado.semilla) - 0.5) * 0.05;
      const color = apagar(new Color(a.color).offsetHSL(0, 0, tono), n);
      piezasCasilla.push({ x, y: BASE, z, color, escala: new Vector3(1, alto - BASE, 1) });
      const agua = n > 0 && a.relieve <= 0;
      esAguaVisible[i] = agua;
      if (agua) piezasAgua.push({ x, y: 0, z, color: apagar(new Color(COLOR_AGUA), n) });
    });

    // Casillas: prisma hexagonal de alto 1 con la base en y = 0; la escala Y le da su altura.
    casillas = instanciar(
      new CylinderGeometry(RADIO_CASILLA, RADIO_CASILLA, 1, 6, 1).translate(0, 0.5, 0),
      materialPlano(),
      piezasCasilla,
    );
    grupo.add(casillas);

    // Agua: una tapa delgada y transparente al nivel del mar; deja ver el fondo más hondo o más claro.
    const aguaMat = new MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    grupo.add(instanciar(new CylinderGeometry(1, 1, 0.03, 6, 1), aguaMat, piezasAgua));

    grupo.add(...construirRios(mundo, nivel, esAguaVisible, alturas));
    grupo.add(construirRecursos(mundo, nivel, alturas, datos));
    grupo.add(...construirAsentamientosYVestigios(mundo, nivel, alturas, estado.semilla));
    grupo.add(...construirUnidades(estado, idMundo, mundo, nivel, alturas));
    grupo.add(construirBandera(jugador.inicio.hex, mundo, alturas, jugador.color));

    // Mesa: un tablón debajo del mapa; sus bordes "caen" como el canto de una mesa.
    const ancho = limites.maxX - limites.minX + 4;
    const fondo = limites.maxZ - limites.minZ + 4;
    const mesa = new Mesh(new BoxGeometry(ancho, 0.8, fondo), new MeshLambertMaterial({ color: COLOR_MESA }));
    mesa.position.set((limites.minX + limites.maxX) / 2, BASE - 0.4, (limites.minZ + limites.maxZ) / 2);
    grupo.add(mesa);

    seleccionar(seleccion);
  }

  function seleccionar(indice: number | null): void {
    seleccion = indice !== null && indice >= 0 && indice < mundo.casillas.length ? indice : null;
    if (seleccion === null) {
      anillo.visible = false;
    } else {
      const c = mundo.casillas[seleccion]!;
      const { x, y: z } = hexAPixel(c.hex, TAMANO);
      anillo.position.set(x, (alturas[seleccion] ?? 0) + 0.03, z);
      anillo.visible = true;
    }
    esc.pedirDibujo();
  }

  function casillaEn(px: number, py: number): number | null {
    const { ancho, alto } = esc.tamano();
    if (casillas !== null) {
      const rayo = esc.camara.prepararRayo(px, py, ancho, alto);
      const golpe = rayo.intersectObject(casillas, false)[0];
      // instanceId = índice de la casilla (se armaron en el mismo orden que mundo.casillas).
      if (golpe?.instanceId !== undefined && golpe.instanceId < mundo.casillas.length) return golpe.instanceId;
    }
    // Respaldo (si el dedo cayó en la ranura entre dos casillas): plano del llano + pixelAHex.
    const punto = esc.camara.puntoEnMesa(px, py, ancho, alto);
    if (punto === null) return null;
    return indiceDeHex(mundo, pixelAHex({ x: punto.x, y: punto.z }, TAMANO));
  }

  function puntoSobre(indice: number): Vector3 {
    const { x, y: z } = hexAPixel(hexDeIndice(mundo, indice), TAMANO);
    return new Vector3(x, (alturas[indice] ?? 0) + 0.1, z);
  }

  construir();

  return {
    mundo: idMundo,
    limites,
    centroInicio: { x: inicio.x, z: inicio.y },
    casillaEn,
    seleccionar,
    puntoSobre,
    actualizar: (nuevo) => {
      estado = nuevo;
      construir();
      esc.pedirDibujo();
    },
  };
}

function obtenerMundo(estado: SoloLectura<EstadoJuego>, id: IdMundo): SoloLectura<Mundo> {
  const m = estado.mundos[id];
  if (m === undefined) throw new Error(`El estado no tiene el mundo "${id}".`);
  return m;
}

function calcularLimites(mundo: SoloLectura<Mundo>): LimitesMesa {
  const l = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const c of mundo.casillas) {
    const { x, y } = hexAPixel(c.hex, TAMANO);
    l.minX = Math.min(l.minX, x);
    l.maxX = Math.max(l.maxX, x);
    l.minZ = Math.min(l.minZ, y);
    l.maxZ = Math.max(l.maxZ, y);
  }
  if (!Number.isFinite(l.minX)) return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  return l;
}

/** Ríos: franjas azules desde el centro hacia cada vecina con río o agua (ya vistas). */
function construirRios(
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  esAguaVisible: readonly boolean[],
  alturas: readonly number[],
): InstancedMesh[] {
  const franjas: Pieza[] = [];
  const nudos: Pieza[] = [];
  mundo.casillas.forEach((c, i) => {
    const n = nivel(i);
    if (!c.rio || n === 0) return;
    const centro = hexAPixel(c.hex, TAMANO);
    const y = (alturas[i] ?? 0) + 0.012;
    const color = apagar(new Color(COLOR_RIO), n);
    nudos.push({ x: centro.x, y, z: centro.y, color });
    for (const v of vecinosEnMapa(mundo, c.hex)) {
      const j = indiceDeHex(mundo, v);
      if (j === null || nivel(j) === 0) continue; // no delatar lo que hay en la niebla
      const vecina = mundo.casillas[j];
      if (vecina === undefined || !(vecina.rio || esAguaVisible[j])) continue;
      const otro = hexAPixel(v, TAMANO);
      // Giro alrededor de Y que lleva el eje +x hacia la vecina (en 3D, la y del plano es z).
      const rotY = Math.atan2(-(otro.y - centro.y), otro.x - centro.x);
      franjas.push({ x: centro.x, y, z: centro.y, color, rotY, escala: new Vector3(0.87 * TAMANO, 1, 1) });
    }
  });
  return [
    // Caja de largo 1 que empieza en el centro (x de 0 a 1) para estirarla hasta el borde.
    instanciar(new BoxGeometry(1, 0.03, 0.24).translate(0.5, 0, 0), materialPlano(), franjas),
    instanciar(new CylinderGeometry(0.12, 0.12, 0.03, 8), materialPlano(), nudos),
  ];
}

/** Recursos: una gema pequeña con el color de su categoría. */
function construirRecursos(
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
): InstancedMesh {
  const gemas: Pieza[] = [];
  mundo.casillas.forEach((c, i) => {
    const n = nivel(i);
    if (c.recurso === null || n === 0) return;
    const def = datos.recursos[c.recurso];
    const color = apagar(new Color(def !== undefined ? COLOR_RECURSO[def.categoria] : '#ffffff'), n);
    const { x, y: z } = hexAPixel(c.hex, TAMANO);
    gemas.push({ x: x + 0.38, y: Math.max(alturas[i] ?? 0, 0) + 0.2, z: z + 0.22, color, rotY: Math.PI / 4 });
  });
  return instanciar(new OctahedronGeometry(0.17, 0), materialPlano(), gemas);
}

/** Asentamientos libres (3 chozas) y vestigios (3 piedras paradas): solo con niebla 2. */
function construirAsentamientosYVestigios(
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  semilla: number,
): InstancedMesh[] {
  const paredes: Pieza[] = [];
  const techos: Pieza[] = [];
  const piedras: Pieza[] = [];
  const colorPared = new Color('#d8bd8f');
  const colorTecho = new Color('#7a4a2e');
  const colorPiedra = new Color('#cfc6ae');
  const huecos = [
    { dx: -0.28, dz: -0.08 },
    { dx: 0.18, dz: -0.26 },
    { dx: 0.02, dz: 0.28 },
  ];
  mundo.casillas.forEach((c: SoloLectura<Casilla>, i) => {
    if (nivel(i) !== 2) return; // "lo recordado" no incluye asentamientos ni vestigios
    const { x, y: z } = hexAPixel(c.hex, TAMANO);
    const y = alturas[i] ?? 0;
    const giro = azarDecorativo(i, semilla, 1) * Math.PI * 2; // fijo por casilla
    const cos = Math.cos(giro);
    const sin = Math.sin(giro);
    if (c.asentamiento !== null) {
      for (const h of huecos) {
        const px = x + h.dx * cos - h.dz * sin;
        const pz = z + h.dx * sin + h.dz * cos;
        paredes.push({ x: px, y, z: pz, color: colorPared, rotY: giro });
        techos.push({ x: px, y: y + 0.2, z: pz, color: colorTecho, rotY: giro + Math.PI / 4 });
      }
    }
    if (c.vestigio !== null) {
      for (let k = 0; k < 3; k++) {
        const a = giro + (k * Math.PI * 2) / 3;
        piedras.push({ x: x + Math.cos(a) * 0.2, y, z: z + Math.sin(a) * 0.2, color: colorPiedra, rotY: a });
      }
    }
  });
  return [
    instanciar(new BoxGeometry(0.24, 0.2, 0.24).translate(0, 0.1, 0), materialPlano(), paredes),
    // Cono de 4 lados = pirámide (techo de choza).
    instanciar(new ConeGeometry(0.22, 0.2, 4).translate(0, 0.1, 0), materialPlano(), techos),
    instanciar(new BoxGeometry(0.09, 0.34, 0.09).translate(0, 0.17, 0), materialPlano(), piedras),
  ];
}

/** Unidades visibles (niebla 2): un peón simple con el color de su dueño. */
function construirUnidades(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
): InstancedMesh[] {
  const cuerpos: Pieza[] = [];
  const cabezas: Pieza[] = [];
  for (const u of Object.values(estado.unidades)) {
    if (u.mundo !== idMundo) continue;
    const i = indiceDeHex(mundo, u.posicion);
    if (i === null || nivel(i) !== 2) continue;
    const color = new Color(estado.jugadores[u.dueno]?.color ?? '#ffffff');
    const { x, y: z } = hexAPixel(u.posicion, TAMANO);
    const y = Math.max(alturas[i] ?? 0, 0);
    cuerpos.push({ x: x - 0.1, y, z: z + 0.1, color });
    cabezas.push({ x: x - 0.1, y: y + 0.42, z: z + 0.1, color });
  }
  return [
    instanciar(new CylinderGeometry(0.1, 0.17, 0.34, 8).translate(0, 0.17, 0), materialPlano(), cuerpos),
    instanciar(new IcosahedronGeometry(0.11, 0), materialPlano(), cabezas),
  ];
}

/** Bandera en la casilla de inicio del jugador de la pantalla (una sola: Mesh normal). */
function construirBandera(
  hex: Hex,
  mundo: SoloLectura<Mundo>,
  alturas: readonly number[],
  color: string,
): Group {
  const bandera = new Group();
  const i = indiceDeHex(mundo, hex);
  const { x, y: z } = hexAPixel(hex, TAMANO);
  const y = i === null ? 0 : (alturas[i] ?? 0);
  const asta = new Mesh(new CylinderGeometry(0.025, 0.025, 0.95, 6).translate(0, 0.475, 0), new MeshLambertMaterial({ color: '#efe4cf' }));
  const tela = new Mesh(new BoxGeometry(0.36, 0.22, 0.03).translate(0.18, 0, 0), new MeshLambertMaterial({ color, flatShading: true }));
  tela.position.set(0, 0.82, 0);
  bandera.add(asta, tela);
  bandera.position.set(x - 0.32, y, z - 0.18);
  return bandera;
}
