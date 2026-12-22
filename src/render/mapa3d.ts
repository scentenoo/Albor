// La maqueta del mapa: casillas, agua, ríos, recursos, fronteras, ciudades, unidades y resaltes.
// Solo LEE el estado (SoloLectura): nunca lo cambia. Todo lo repetido va en InstancedMesh
// (una sola llamada de dibujo para cientos de piezas iguales: clave para el iPad).
import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hexAPixel, hexDeIndice, indiceDeHex, pixelAHex, vecinos, vecinosEnMapa } from '../engine/hex.ts';
import { eraDeJugador } from '../engine/investigacion.ts';
import type {
  Casilla,
  DatosJuego,
  EstadoJuego,
  EstadoNiebla,
  IdMundo,
  Jugador,
  Mundo,
  SoloLectura,
} from '../engine/types.ts';
import {
  DECORADO_CON_SOMBRA,
  G_MANCHA,
  TIEMPO_OLAS,
  TIPOS_DECORADO,
  decoradoDeCasilla,
  geometriaDecorado,
  decoradoConColorPropio,
  libre,
  materialCasillas,
  olvidarDecoradoCargado,
  materialMancha,
  type Ocupacion,
  type TipoDecorado,
} from './decorado.ts';
import { ESTILOS_NIEBLA, aspectoVisible, azarDecorativo, type EstiloNiebla, type VarianteNiebla } from './aspecto.ts';
import type { LimitesMesa } from './camara.ts';
import {
  TIPOS_VOLADOR,
  VUELO,
  faunaDeCasilla,
  geometriaVolador,
  materialModelos,
  materialOrbita,
  materialRespira,
  type TipoVolador,
} from './fauna.ts';
import { IDS_MODELO, cargarModelos, geometriaModelo, type IdModelo } from './modelos.ts';
import { crearTrozos, type Alcance, type Trozos } from './trozos.ts';
import { NIVELES_CAMINO, geometriasCamino, piezasDeCaminos, type Caminos, type PiezaCamino } from './caminos3d.ts';
import {
  PIEZAS_CON_COLOR,
  PIEZAS_MEJORA,
  escenaDeMejora,
  esMejora3d,
  floraConMejora,
  geometriaPiezaMejora,
  integraRecurso,
  olvidarMejoras,
  type PiezaMejora,
} from './mejoras3d.ts';
import { COLOR_CATEGORIA, ESCALA_RECURSO, G_ARO, G_CERCA, G_ESPUMA_PECES, LUGAR_RECURSO, figuraRecurso, olvidarFiguras } from './recursos3d.ts';
import type { Escena } from './escena.ts';
import { jugadorPantalla } from './jugadorPantalla.ts';
import {
  ALTO_TORRE,
  EMBLEMAS,
  bandera,
  detalleUnidad,
  emblema,
  formaTecho,
  FORMAS_TECHO,
  geometriaEmblema,
  pared,
  techo,
  torre,
  type Emblema,
  type FormaTecho,
} from './piezas.ts';
import { esBarcoForma, geometriaUnidad, materialFiguras, olvidarUnidades, recetaDe, type AnimacionFigura } from './unidades3d.ts';
import {
  CUMBRES_CONOCIDAS,
  ESCALA_CUMBRE,
  LUGAR_CUMBRE,
  LUGAR_EDIFICIO,
  LUGARES_CASAS_RACIMO,
  geometriaEdificio,
  geometriaHumo,
  geometriaTramoMuralla,
  humoDe,
  materialHumo,
  olvidarEdificios,
} from './ciudad3d.ts';
import { crearAnimador, type TipoAnimacion } from './animacion.ts';

/** Radio de una casilla en unidades 3D (el `tamano` de hexAPixel). */
export const TAMANO = 1;
/** Altura de la mesa: ahí apoyan todas las casillas. */
const BASE = -0.6;
/** Radio visible del prisma: un poco menor que 1 deja una ranura que dibuja el panal. */
const RADIO_CASILLA = 0.955;

const COLOR_AGUA = '#62b4d8';
/** Cuánto pesa el color del agua sobre el del fondo (antes era una tapa con opacidad 0.55). */
const MEZCLA_AGUA = 0.55;
const COLOR_RIO = '#3d8fd6';
const COLOR_MESA = '#5a3b28';
const COLOR_RESALTE = '#fff1c4';
const COLOR_MOVER = '#fff1c4';
const COLOR_ATACAR = '#e0503a';
const COLOR_TRABAJADA = '#f2c94c';
const COLOR_TOMAR = '#ffcf4a';
/** Base de las unidades propias que todavía pueden hacer algo este turno. */
const COLOR_LISTA = '#fff1c4';
const COLOR_PIEDRA = '#b9ae98';
const COLOR_MASTIL = '#efe4cf';
const COLOR_EMBLEMA = '#fff6e6';
const COLOR_ESPUMA = '#eaf4f0';
/** Escala de las figuras de personas (los personajes se hornearon de 0.5 de alto). */
const ESCALA_PERSONA = 1.22;

/**
 * Lo que cambia con la era del dueño (eraDeJugador; índice 0 = aldeas … 3 = engranajes):
 * las paredes pasan de adobe a piedra y a ladrillo, y las casas y la torre crecen. Solo cambia
 * colores y escalas: no cuesta llamadas de dibujo nuevas. (Las unidades ya cambian por era: cada
 * era trae sus propios tipos, con su figura.)
 */
const PARED_POR_ERA = ['#e6d3ad', '#d2c6ae', '#c4b49a', '#b8735a'];
const ESCALA_CASA_POR_ERA = [1, 1.1, 1.2, 1.3];

/** Posición 0..3 de la era del jugador (según DefEra.orden); 0 si no existe. */
function indiceEra(datos: SoloLectura<DatosJuego>, jugador: SoloLectura<Jugador> | undefined): number {
  if (jugador === undefined) return 0;
  const era = eraDeJugador(datos, jugador);
  const k = [...datos.eras].sort((a, b) => a.orden - b.orden).findIndex((e) => e.id === era);
  return Math.max(0, Math.min(PARED_POR_ERA.length - 1, k));
}

/** Una bandera de pueblo: mástil, paño del color del dueño y emblema. */
interface PiezaBandera {
  x: number;
  y: number;
  z: number;
  color: Color;
  emblema: Emblema | null;
  escala: number;
  rotY: number;
}
/**
 * Materiales de los modelos con color por vértice (recursos y fauna). Se crean con el mapa; con
 * ?olas=0 todos son el quieto (sin reloj no hay animación).
 */
/** Un valor por tipo de volador (como un dict por comprensión de Python). */
function porVolador<T>(f: (t: TipoVolador) => T): Record<TipoVolador, T> {
  return { ave: f('ave'), 'ave-tropical': f('ave-tropical'), aguila: f('aguila'), aleta: f('aleta') };
}

interface MaterialesModelo {
  quieto: Material;
  respira: Material;
  peces: Material;
  vuelo: Record<TipoVolador, Material>;
  /** Unidades y edificios con máscara del color del jugador (unidades3d.ts). */
  figuras: Record<AnimacionFigura, Material>;
  humo: Material;
}

/** Dónde quedó dibujada cada unidad y cada edificio (para animar solo esa instancia). */
interface Ubicacion {
  malla: InstancedMesh;
  indice: number;
}
interface Indices {
  unidades: Map<string, Ubicacion>;
  /** Clave `ciudad/edificio`. */
  edificios: Map<string, Ubicacion>;
  /** Chispas (escondidas, escala 0) listas para mostrarse sobre lo golpeado. */
  chispas: InstancedMesh | null;
}

/** Algo que pasó entre dos estados y se anima (solo visual). */
interface Evento {
  tipo: TipoAnimacion;
  /** Unidad (id) o edificio (`ciudad/edificio`). */
  clave: string;
  deUnidad: boolean;
  vector?: Vector3;
}

/** Casillas a resaltar al elegir una unidad o una ciudad (índices de `Mundo.casillas`). */
export interface Resaltes {
  readonly mover: readonly number[];
  readonly atacar: readonly number[];
  /** Destinos que son un asentamiento libre (entrar lo toma): aro dorado. */
  readonly tomar?: readonly number[];
  readonly trabajadas: readonly number[];
}

/** Lo que el resto del juego necesita del mapa dibujado. */
export interface MapaDibujado {
  readonly mundo: IdMundo;
  /** Rectángulo de la mesa (cambia solo con reiniciar). */
  limites(): LimitesMesa;
  /** Centro del inicio del jugador de la pantalla (para la cámara). */
  centroInicio(): { x: number; z: number };
  /** Índice de la casilla bajo (x, y) en píxeles, o null si no hay casilla ahí. */
  casillaEn(x: number, y: number): number | null;
  /** Resalta una casilla (null = ninguna). */
  seleccionar(indice: number | null): void;
  /** Marca destinos, objetivos y casillas trabajadas (null = borra todo). */
  resaltar(r: Resaltes | null): void;
  /** Punto 3D encima de la casilla (para poner la tarjeta o un letrero al lado). */
  puntoSobre(indice: number, alto?: number): Vector3;
  /** Centro de la casilla en la mesa (para centrar la cámara). */
  centroDe(indice: number): { x: number; z: number };
  /** Vuelve a armar todo desde un estado nuevo (p. ej. tras una acción del motor). */
  actualizar(estado: SoloLectura<EstadoJuego>): void;
  /** Partida nueva: recalcula también los límites de la mesa y el inicio. */
  reiniciar(estado: SoloLectura<EstadoJuego>): void;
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
function instanciar(geometria: BufferGeometry, material: Material, piezas: readonly Pieza[], sombra = false): InstancedMesh {
  // count = 0 está permitido; igual se crea para que el código de abajo no tenga casos raros.
  const malla = new InstancedMesh(geometria, material, Math.max(1, piezas.length));
  malla.count = piezas.length;
  malla.visible = piezas.length > 0; // sin piezas: ni siquiera se intenta dibujar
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
  // Proyecta sombra real (solo cuenta cuando se recalcula el mapa de sombras: al rearmar).
  malla.castShadow = sombra;
  return malla;
}

/**
 * Material plano de maqueta: el color de cada instancia multiplica al blanco.
 * UNO solo para todo el mapa: un mismo programa de GPU y menos cambios de estado por cuadro.
 * Lambert (luz por cara, sin brillos) es de los más baratos con luz; flatShading da las caras de maqueta.
 */
const MATERIAL_PLANO = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
const MATERIAL_MESA = new MeshLambertMaterial({ color: COLOR_MESA });
/** Resaltes: sin luz, semitransparentes y sin escribir profundidad (no tapan a las unidades). */
const MATERIAL_RESALTE = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
/** Lo que vive todo el juego: no se suelta al rearmar el mapa (soltarlo obligaría a recompilar). */
const COMPARTIDOS = new Set<Material>([MATERIAL_PLANO, MATERIAL_MESA, MATERIAL_RESALTE]);

/**
 * Geometrías que se crean una vez y se reusan en cada rearmado (rearmar tras cada acción tiene que
 * ser barato: solo cambian las matrices y colores de las instancias).
 */
const GEOMETRIAS_COMPARTIDAS = new Set<BufferGeometry>();
function compartida<T extends BufferGeometry>(g: T): T {
  GEOMETRIAS_COMPARTIDAS.add(g);
  return g;
}

/**
 * Prisma hexagonal de alto 1 con la base en y = 0: tapa de arriba + 6 paredes, SIN tapa de abajo
 * (nunca se ve: apoya en la mesa). 16 triángulos en vez de los 24 de CylinderGeometry.
 * Las esquinas van como en CylinderGeometry (x = r·sen θ, z = r·cos θ) para calzar con hexAPixel.
 */
function geometriaCasilla(radio: number): BufferGeometry {
  const esquinas: [number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const t = (k * Math.PI) / 3;
    esquinas.push([radio * Math.sin(t), radio * Math.cos(t)]);
  }
  const v: number[] = []; // lista plana x, y, z (como un array de numpy aplanado)
  // Tapa: abanico de 4 triángulos desde la esquina 0.
  for (let k = 1; k < 5; k++) {
    const [ax, az] = esquinas[0]!;
    const [bx, bz] = esquinas[k]!;
    const [cx, cz] = esquinas[k + 1]!;
    v.push(ax, 1, az, bx, 1, bz, cx, 1, cz);
  }
  // Paredes: 2 triángulos por lado, mirando hacia afuera.
  for (let k = 0; k < 6; k++) {
    const [ax, az] = esquinas[k]!;
    const [bx, bz] = esquinas[(k + 1) % 6]!;
    v.push(ax, 0, az, bx, 0, bz, bx, 1, bz);
    v.push(ax, 0, az, bx, 1, bz, ax, 1, az);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.computeVertexNormals(); // sin índices: cada triángulo queda con la normal de su cara
  return g;
}

// Geometrías de una sola vez (se crean al cargar el módulo; son pocas y chicas).
const G_CASILLA = compartida(geometriaCasilla(RADIO_CASILLA));
const G_RIO = compartida(new BoxGeometry(1, 0.03, 0.24).translate(0.5, 0, 0)); // de x=0 a x=1
const G_NUDO_RIO = compartida(new CylinderGeometry(0.12, 0.12, 0.03, 8));
const G_CHOZA = compartida(new BoxGeometry(0.24, 0.2, 0.24).translate(0, 0.1, 0));
const G_TECHO_CHOZA = compartida(new ConeGeometry(0.22, 0.2, 4).translate(0, 0.1, 0)); // pirámide
const G_PIEDRA = compartida(new BoxGeometry(0.09, 0.34, 0.09).translate(0, 0.17, 0));
const G_FICHA = compartida(new CylinderGeometry(0.2, 0.22, 0.05, 12).translate(0, 0.025, 0)); // base de la unidad
const G_BARRA = compartida(new BoxGeometry(1, 0.045, 0.02)); // barra de vida (se escala en x)
const G_BORDE = compartida(new BoxGeometry(1, 0.05, 0.07)); // tramo de frontera
const G_RESALTE_MOVER = compartida(new CylinderGeometry(0.62, 0.62, 0.02, 6));
const G_RESALTE_ATACAR = compartida(new RingGeometry(0.55, 0.85, 6, 1, Math.PI / 2).rotateX(-Math.PI / 2));
const G_RESALTE_TRABAJADA = compartida(new CylinderGeometry(0.16, 0.16, 0.02, 6));
// Espuma de costa: listón bajo a lo largo del lado donde el agua toca tierra (de y −0.02 a 0.04,
// así el oleaje sube y baja contra ella).
const G_ESPUMA = compartida(new BoxGeometry(1, 0.06, 0.11).translate(0, 0.01, 0));
compartida(G_MANCHA);
compartida(G_ARO);
compartida(G_CERCA);
compartida(G_ESPUMA_PECES);
for (const t of TIPOS_DECORADO) compartida(geometriaDecorado(t));

/** Lo visto antes (niebla 1) se ve apagado: menos saturado y más oscuro. */
function apagar(color: Color, niebla: EstadoNiebla): Color {
  if (niebla !== 1) return color;
  const gris = (color.r + color.g + color.b) / 3;
  return color.lerp(new Color(gris, gris, gris), 0.5).multiplyScalar(0.6);
}

function libera(grupo: Group): void {
  grupo.traverse((o) => {
    if (o instanceof Mesh) {
      // Solo se suelta la geometría hecha para este rearmado (la mesa). Las de piezas.ts y las de
      // arriba se reusan en cada rearmado: soltarlas obligaría a subirlas otra vez a la GPU.
      if (o.userData['propia'] === true && !GEOMETRIAS_COMPARTIDAS.has(o.geometry)) o.geometry.dispose();
      const mats: Material[] = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (!COMPARTIDOS.has(m)) m.dispose();
      if (o instanceof InstancedMesh) o.dispose();
    }
  });
  grupo.clear();
}

/** Color de un jugador para piezas 3D (si el id no existe, blanco). */
function colorJugador(estado: SoloLectura<EstadoJuego>, id: string): Color {
  return new Color(estado.jugadores[id]?.color ?? '#ffffff');
}

// --- El mapa ---------------------------------------------------------------------------------

export interface OpcionesMapa {
  /** Estilo de la niebla (`?niebla=1|2|3`). */
  readonly niebla: VarianteNiebla;
  /** Dibuja todo como visible (`?revelar=1`, solo para revisar el arte). */
  readonly revelar?: boolean;
  /** Oleaje animado en el agua (`?olas=0` lo apaga). */
  readonly olas?: boolean;
}

export function crearMapa(
  esc: Escena,
  estadoInicial: SoloLectura<EstadoJuego>,
  datos: SoloLectura<DatosJuego>,
  opciones: OpcionesMapa = { niebla: 1 },
): MapaDibujado {
  const estiloNiebla = ESTILOS_NIEBLA[opciones.niebla];
  const olas = opciones.olas !== false;
  // Materiales que viven lo que vive el mapa (no se sueltan al rearmar: recompilar cuesta).
  const materialTablero = materialCasillas(olas);
  const materialManchas = materialMancha();
  COMPARTIDOS.add(materialTablero);
  COMPARTIDOS.add(materialManchas);
  const quieto = materialModelos();
  const figuraQuieta = materialFiguras('quieto');
  const humo = materialHumo();
  const mats: MaterialesModelo = olas
    ? {
        quieto,
        respira: materialRespira(),
        peces: materialOrbita({ radio: 0, velocidad: 0.5, aleteo: 0, sube: 0.006, clave: 'peces' }),
        vuelo: porVolador((t) => materialOrbita({ ...VUELO[t], clave: t })),
        figuras: { quieto: figuraQuieta, respira: materialFiguras('respira'), mecer: materialFiguras('mecer') },
        humo,
      }
    : { quieto, respira: quieto, peces: quieto, vuelo: porVolador(() => quieto), figuras: { quieto: figuraQuieta, respira: figuraQuieta, mecer: figuraQuieta }, humo };
  for (const m of [mats.quieto, mats.respira, mats.peces, ...Object.values(mats.vuelo), ...Object.values(mats.figuras), mats.humo]) COMPARTIDOS.add(m);
  // Animaciones de eventos (salto, golpe, rebote): solo con el reloj andando (?olas=0 = reposo).
  const animador = crearAnimador();
  if (olas) {
    esc.animar = (segundos) => {
      TIEMPO_OLAS.value = segundos;
      animador.avanzar(segundos);
      return true;
    };
  }
  const indices: Indices = { unidades: new Map(), edificios: new Map(), chispas: null };
  let idMundo = jugadorPantalla(estadoInicial).inicio.mundo;

  const grupo = new Group(); // todo lo que depende del estado; se rearma en actualizar()
  const grupoResaltes = new Group(); // destinos y objetivos: cambian sin rearmar el mapa
  // Caminos y puentes: en su propio grupo, porque solo se rearman cuando cambian (ver mallasCaminos).
  const grupoCaminos = new Group();
  esc.escena.add(grupo, grupoCaminos, grupoResaltes);
  /** Mallas de caminos ya armadas, con sus matrices originales (trozos.ts reordena el búfer al recortar). */
  let caminosHechos: { clave: string; mallas: { malla: InstancedMesh; matrices: Float32Array; colores: Float32Array | null; cuantas: number }[] } | null = null;

  /**
   * Mallas de caminos para este rearmado. Si lo dibujado no cambió (misma clave), se reusan las de
   * antes: solo se les devuelven sus instancias originales para registrarlas en los trozos nuevos.
   */
  function mallasCaminos(c: Caminos): InstancedMesh[] {
    if (caminosHechos !== null && caminosHechos.clave === c.clave) {
      for (const h of caminosHechos.mallas) {
        (h.malla.instanceMatrix.array as Float32Array).set(h.matrices);
        h.malla.count = h.cuantas;
        h.malla.visible = h.cuantas > 0;
        h.malla.instanceMatrix.clearUpdateRanges();
        h.malla.instanceMatrix.needsUpdate = true;
        if (h.malla.instanceColor !== null && h.colores !== null) {
          (h.malla.instanceColor.array as Float32Array).set(h.colores);
          h.malla.instanceColor.clearUpdateRanges();
          h.malla.instanceColor.needsUpdate = true;
        }
      }
      return caminosHechos.mallas.map((h) => h.malla);
    }
    libera(grupoCaminos);
    const g = geometriasCamino();
    const blanco = (p: PiezaCamino): Color => new Color(1, 1, 1).multiplyScalar(0.92 + 0.1 * azarDecorativo(p.indice, estado.semilla, 41));
    const tramo = (p: PiezaCamino): Pieza => ({ x: p.x, y: p.y, z: p.z, rotY: p.rotY, color: blanco(p), escala: new Vector3(p.largo, 1, 1) });
    const nudo = (p: PiezaCamino): Pieza => ({ x: p.x, y: p.y, z: p.z, rotY: p.rotY, color: blanco(p), escala: new Vector3(p.largo, 1, p.largo) });
    // 4 piezas por nivel (tierra, piedra, tren); un nivel sin piezas no crea mallas (ni llamadas).
    const mallas: InstancedMesh[] = [];
    for (const nv of NIVELES_CAMINO) {
      const p = c.porNivel[nv];
      const gn = g[nv];
      if (p.tramos.length > 0) mallas.push(instanciar(gn.tramo, mats.quieto, p.tramos.map(tramo)));
      if (p.nudos.length > 0) mallas.push(instanciar(gn.nudo, mats.quieto, p.nudos.map(nudo)));
      if (p.puentes.length > 0) mallas.push(instanciar(gn.puente, mats.quieto, p.puentes.map(tramo), true));
      if (p.nudosPuente.length > 0) mallas.push(instanciar(gn.nudoPuente, mats.quieto, p.nudosPuente.map(nudo)));
    }
    for (const m of mallas) m.receiveShadow = false;
    if (mallas.length > 0) grupoCaminos.add(...mallas);
    caminosHechos = {
      clave: c.clave,
      mallas: mallas.map((m) => ({
        malla: m,
        matrices: (m.instanceMatrix.array as Float32Array).slice(),
        colores: m.instanceColor === null ? null : (m.instanceColor.array as Float32Array).slice(),
        cuantas: m.count,
      })),
    };
    return mallas;
  }

  // Resaltado de la casilla tocada: un anillo hexagonal que se dibuja encima de todo.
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
  let resaltes: Resaltes | null = null;

  let limites = calcularLimites(mundo);
  // Recorte por trozos del mapa: solo se copian a la GPU las piezas de lo que la cámara ve.
  let trozos: Trozos = crearTrozos(limites);
  esc.antesDeDibujar = () => trozos.actualizar(esc.camara.camara, esc.renderer.shadowMap.needsUpdate);

  // Modelos 3D en segundo plano: el mapa ya se dibuja con las figuras de código; cuando llegan,
  // se rearma una vez con los modelos. Si fallan, queda todo como está (sin errores).
  const lienzo = esc.renderer.domElement;
  void cargarModelos().then((llegaron) => {
    if (llegaron) {
      olvidarFiguras();
      olvidarMejoras();
      olvidarDecoradoCargado();
      olvidarUnidades();
      olvidarEdificios();
      construir();
    }
    // Señal para scripts/capturas.mjs: ya se sabe si hay modelos (1) o quedaron las figuras (0).
    lienzo.dataset['modelos'] = llegaron ? '1' : '0';
    esc.pedirDibujo();
  });
  let inicio = hexAPixel(jugadorPantalla(estado).inicio.hex, TAMANO);

  function construir(eventos: readonly Evento[] = []): void {
    animador.limpiar();
    libera(grupo);
    trozos = crearTrozos(limites);
    const jugador = jugadorPantalla(estado);
    mundo = obtenerMundo(estado, idMundo);
    const niebla = mundo.niebla[jugador.id] ?? [];
    const nivel = opciones.revelar === true ? (): EstadoNiebla => 2 : (i: number): EstadoNiebla => niebla[i] ?? 0;

    alturas = new Array<number>(mundo.casillas.length);
    const piezasCasilla: Pieza[] = [];
    const esAguaVisible: boolean[] = [];
    const colorAgua = new Color(COLOR_AGUA);
    const bordeNiebla = colorBordeNiebla(mundo, nivel, estiloNiebla);

    mundo.casillas.forEach((c, i) => {
      const n = nivel(i);
      const def = datos.terrenos[c.terreno];
      const a = aspectoVisible(def, n, opciones.niebla);
      const agua = n > 0 && a.relieve <= 0;
      esAguaVisible[i] = agua;
      // El agua ya no es una tapa transparente encima (dos capas cuestan mucho en el iPad):
      // la casilla misma sube al nivel del mar y toma la mezcla de colores que antes se veía.
      const alto = agua ? 0 : a.relieve * TAMANO;
      alturas[i] = alto;
      const { x, y: z } = hexAPixel(c.hex, TAMANO);
      // Variación pequeña de tono (fija por casilla) para que la mesa no se vea de plástico.
      const tono = n === 0 ? 0 : (azarDecorativo(i, estado.semilla) - 0.5) * 0.05;
      let color = n === 0 ? (bordeNiebla(i) ?? new Color(a.color)) : new Color(a.color).offsetHSL(0, 0, tono);
      if (agua) color = color.lerp(colorAgua, MEZCLA_AGUA);
      color = apagar(color, n);
      piezasCasilla.push({ x, y: BASE, z, color, escala: new Vector3(1, alto - BASE, 1) });
    });

    // Casillas: prisma hexagonal de alto 1 con la base en y = 0; la escala Y le da su altura.
    // Las casillas proyectan sombra (montañas y colinas sobre el llano) y la reciben: son lo único
    // que recibe sombra real, así el costo extra por píxel queda en una sola malla.
    casillas = instanciar(G_CASILLA, materialTablero, piezasCasilla, true);
    casillas.receiveShadow = true;
    grupo.add(casillas);

    // Manchas de sombra bajo todo lo que está de pie (las llenan las funciones de abajo).
    const manchas: Pieza[] = [];
    // Todo lo repartido por el mapa va por trozos (ver trozos.ts). Las ciudades y unidades no:
    // son pocas y el animador las toca por índice de instancia.
    // Caminos (formato 5): se calculan antes del decorado para que los árboles les dejen paso.
    const caminos = piezasDeCaminos(estado, idMundo, mundo, nivel, alturas, datos);
    const repartidas: InstancedMesh[] = [
      ...construirRios(mundo, nivel, esAguaVisible, alturas),
      construirEspuma(mundo, nivel, esAguaVisible),
      ...construirRecursos(estado, idMundo, mundo, nivel, alturas, datos, mats, manchas),
      ...construirDecorado(estado, idMundo, mundo, nivel, alturas, esAguaVisible, manchas, mats, caminos.angulos),
      ...construirAsentamientosYVestigios(mundo, nivel, alturas, estado.semilla, manchas),
      construirFronteras(estado, mundo, nivel, alturas),
    ];
    grupo.add(...repartidas);
    const banderas: PiezaBandera[] = [];
    indices.unidades.clear();
    indices.edificios.clear();
    grupo.add(...construirCiudades(estado, idMundo, mundo, nivel, alturas, datos, banderas, manchas, esAguaVisible, mats, indices));
    grupo.add(...construirUnidades(estado, idMundo, mundo, nivel, alturas, datos, jugador.id, manchas, mats, indices));
    indices.chispas = null;
    if (olas && eventos.length > 0) {
      const chispas = crearChispas(eventos.filter((e) => e.tipo === 'chispa').length);
      if (chispas !== null) {
        indices.chispas = chispas;
        grupo.add(chispas);
      }
      animarEventos(eventos);
    }
    const sombras = instanciar(G_MANCHA, materialManchas, manchas);
    sombras.renderOrder = 1; // después del suelo y antes de los resaltes
    grupo.add(sombras);
    trozos.registrar(casillas);
    trozos.registrar(sombras);
    for (const m of repartidas) trozos.registrar(m, (m.userData['alcance'] as Alcance | undefined) ?? 'todo');
    for (const m of mallasCaminos(caminos)) trozos.registrar(m);
    // La bandera grande marca dónde empezar; cuando ya hay una ciudad propia, sobra.
    const tieneCiudad = Object.values(estado.ciudades).some((c) => c.dueno === jugador.id);
    if (!tieneCiudad) {
      const ini = indiceDeHex(mundo, jugador.inicio.hex);
      const { x, y: z } = hexAPixel(jugador.inicio.hex, TAMANO);
      banderas.push({
        x: x - 0.32,
        y: ini === null ? 0 : Math.max(alturas[ini] ?? 0, 0),
        z: z - 0.18,
        color: new Color(jugador.color),
        emblema: emblema(datos.pueblos[jugador.pueblo]?.aspecto.emblema),
        escala: 1,
        rotY: 0,
      });
    }
    grupo.add(...construirBanderas(banderas));

    // Mesa: un tablón debajo del mapa; sus bordes "caen" como el canto de una mesa.
    const ancho = limites.maxX - limites.minX + 4;
    const fondo = limites.maxZ - limites.minZ + 4;
    const mesa = new Mesh(new BoxGeometry(ancho, 0.8, fondo), MATERIAL_MESA);
    mesa.userData['propia'] = true; // geometría de un solo uso: se suelta al rearmar
    mesa.position.set((limites.minX + limites.maxX) / 2, BASE - 0.4, (limites.minZ + limites.maxZ) / 2);
    mesa.receiveShadow = true;
    grupo.add(mesa);

    // El tablero cambió: el mapa de sombras se recalcula una vez (no en cada cuadro).
    esc.recalcularSombras(limites);
    seleccionar(seleccion);
    dibujarResaltes();
  }

  /** Pone en marcha las animaciones de los eventos sobre las instancias recién armadas. */
  function animarEventos(eventos: readonly Evento[]): void {
    let chispa = 0;
    for (const e of eventos) {
      if (e.tipo === 'chispa') {
        if (indices.chispas === null || e.vector === undefined) continue;
        // La chispa va en el lugar de lo golpeado (vector = punto en el mundo).
        _m.compose(e.vector, _q.identity(), _uno);
        indices.chispas.setMatrixAt(chispa, _m);
        animador.agregar('chispa', indices.chispas, chispa);
        chispa++;
        continue;
      }
      const u = e.deUnidad ? indices.unidades.get(e.clave) : indices.edificios.get(e.clave);
      if (u !== undefined) animador.agregar(e.tipo, u.malla, u.indice, e.vector);
    }
    if (animador.hayAlgo()) esc.pedirDibujo();
  }

  /** Qué cambió de un estado al otro que valga animar (solo lo que el jugador ve ahora). */
  function diferencias(antes: SoloLectura<EstadoJuego>, despues: SoloLectura<EstadoJuego>): Evento[] {
    if (antes === despues) return [];
    const yo = jugadorPantalla(despues);
    const m = despues.mundos[idMundo];
    if (m === undefined) return [];
    const niebla = m.niebla[yo.id] ?? [];
    const visible = (h: { q: number; r: number }): boolean => {
      if (opciones.revelar === true) return true;
      const i = indiceDeHex(m, h);
      return i !== null && niebla[i] === 2;
    };
    const punto = (h: { q: number; r: number }): Vector3 => {
      const i = indiceDeHex(m, h);
      const p = hexAPixel(h, TAMANO);
      return new Vector3(p.x, i === null ? 0 : Math.max(alturas[i] ?? 0, 0), p.y);
    };
    const eventos: Evento[] = [];
    // Lo golpeado: unidades con menos vida (o que ya no están) y ciudades con menos vida.
    const golpeados: Vector3[] = [];
    for (const [id, u] of Object.entries(antes.unidades)) {
      if (u.mundo !== idMundo) continue;
      const nueva = despues.unidades[id];
      if (nueva === undefined || nueva.vida < u.vida) {
        golpeados.push(punto(u.posicion));
        if (nueva !== undefined && visible(nueva.posicion)) eventos.push({ tipo: 'sacudida', clave: id, deUnidad: true });
        if (visible(u.posicion)) eventos.push({ tipo: 'chispa', clave: id, deUnidad: true, vector: punto(u.posicion).add(new Vector3(0, 0.45, 0.05)) });
      }
    }
    for (const [id, c] of Object.entries(antes.ciudades)) {
      const nueva = despues.ciudades[id];
      if (c.mundo !== idMundo || nueva === undefined) continue;
      if (nueva.vida < c.vida || nueva.dueno !== c.dueno) {
        golpeados.push(punto(c.posicion));
        if (visible(c.posicion)) eventos.push({ tipo: 'chispa', clave: id, deUnidad: false, vector: punto(c.posicion).add(new Vector3(0, 0.6, 0)) });
      }
      // Edificio nuevo: rebota al aparecer.
      if (visible(nueva.posicion)) for (const e of nueva.edificios) if (!c.edificios.includes(e)) eventos.push({ tipo: 'rebote', clave: `${id}/${e}`, deUnidad: false });
    }
    for (const [id, u] of Object.entries(despues.unidades)) {
      if (u.mundo !== idMundo || !visible(u.posicion)) continue;
      const vieja = antes.unidades[id];
      if (vieja === undefined) {
        eventos.push({ tipo: 'rebote', clave: id, deUnidad: true }); // recién comprada
      } else if (vieja.posicion.q !== u.posicion.q || vieja.posicion.r !== u.posicion.r) {
        // De dónde viene (con el mismo corrimiento que se usa al dibujarla).
        eventos.push({ tipo: 'salto', clave: id, deUnidad: true, vector: punto(vieja.posicion).add(new Vector3(0, 0, 0.05)) });
      } else if (!vieja.haActuado && u.haActuado && golpeados.length > 0) {
        // Atacó: embiste hacia lo golpeado más cercano.
        const yoP = punto(u.posicion);
        let mejor = golpeados[0]!;
        for (const g of golpeados) if (g.distanceToSquared(yoP) < mejor.distanceToSquared(yoP)) mejor = g;
        const dir = new Vector3(mejor.x - yoP.x, 0, mejor.z - yoP.z);
        if (dir.lengthSq() > 1e-6) eventos.push({ tipo: 'golpe', clave: id, deUnidad: true, vector: dir.normalize() });
      }
    }
    return eventos;
  }

  function seleccionar(indice: number | null): void {
    seleccion = indice !== null && indice >= 0 && indice < mundo.casillas.length ? indice : null;
    if (seleccion === null) {
      anillo.visible = false;
    } else {
      const c = mundo.casillas[seleccion]!;
      const { x, y: z } = hexAPixel(c.hex, TAMANO);
      anillo.position.set(x, Math.max(alturas[seleccion] ?? 0, 0) + 0.03, z);
      anillo.visible = true;
    }
    esc.pedirDibujo();
  }

  function dibujarResaltes(): void {
    libera(grupoResaltes);
    if (resaltes === null) return;
    const piezas = (lista: readonly number[], color: string, dy: number): Pieza[] =>
      lista
        .filter((i) => i >= 0 && i < mundo.casillas.length)
        .map((i) => {
          const { x, y: z } = hexAPixel(mundo.casillas[i]!.hex, TAMANO);
          return { x, y: Math.max(alturas[i] ?? 0, 0) + dy, z, color: new Color(color) };
        });
    const mover = instanciar(G_RESALTE_MOVER, MATERIAL_RESALTE, piezas(resaltes.mover, COLOR_MOVER, 0.02));
    const atacar = instanciar(G_RESALTE_ATACAR, MATERIAL_RESALTE, piezas(resaltes.atacar, COLOR_ATACAR, 0.05));
    const trabajadas = instanciar(G_RESALTE_TRABAJADA, MATERIAL_RESALTE, piezas(resaltes.trabajadas, COLOR_TRABAJADA, 0.02));
    // Asentamiento al alcance: disco claro como destino + aro dorado (se lee "entra y es tuyo").
    const tomar = resaltes.tomar ?? [];
    const tomarDisco = instanciar(G_RESALTE_MOVER, MATERIAL_RESALTE, piezas(tomar, COLOR_MOVER, 0.02));
    const tomarAro = instanciar(G_RESALTE_ATACAR, MATERIAL_RESALTE, piezas(tomar, COLOR_TOMAR, 0.05));
    // Los objetivos de ataque se dibujan al final y encima de todo: tienen que leerse siempre.
    atacar.renderOrder = 5;
    tomarAro.renderOrder = 5;
    grupoResaltes.add(mover, trabajadas, tomarDisco, atacar, tomarAro);
    esc.pedirDibujo();
  }

  function casillaEn(px: number, py: number): number | null {
    const { ancho, alto } = esc.tamano();
    if (casillas !== null) {
      const rayo = esc.camara.prepararRayo(px, py, ancho, alto);
      const golpe = rayo.intersectObject(casillas, false)[0];
      // instanceId = índice de la casilla (se armaron en el mismo orden que mundo.casillas).
      // Con el recorte por trozos, la instancia k del búfer no es la casilla k: trozos lo traduce.
      if (golpe?.instanceId !== undefined) {
        const i = trozos.original(casillas, golpe.instanceId);
        if (i < mundo.casillas.length) return i;
      }
    }
    // Respaldo (si el dedo cayó en la ranura entre dos casillas): plano del llano + pixelAHex.
    const punto = esc.camara.puntoEnMesa(px, py, ancho, alto);
    if (punto === null) return null;
    return indiceDeHex(mundo, pixelAHex({ x: punto.x, y: punto.z }, TAMANO));
  }

  function centroDe(indice: number): { x: number; z: number } {
    const { x, y } = hexAPixel(hexDeIndice(mundo, indice), TAMANO);
    return { x, z: y };
  }

  function puntoSobre(indice: number, alto = 0.1): Vector3 {
    const { x, z } = centroDe(indice);
    return new Vector3(x, Math.max(alturas[indice] ?? 0, 0) + alto, z);
  }

  construir();

  return {
    get mundo() {
      return idMundo;
    },
    limites: () => limites,
    centroInicio: () => ({ x: inicio.x, z: inicio.y }),
    casillaEn,
    seleccionar,
    resaltar: (r) => {
      resaltes = r;
      dibujarResaltes();
    },
    puntoSobre,
    centroDe,
    actualizar: (nuevo) => {
      const eventos = olas ? diferencias(estado, nuevo) : [];
      estado = nuevo;
      construir(eventos);
      esc.pedirDibujo();
    },
    reiniciar: (nuevo) => {
      estado = nuevo;
      idMundo = jugadorPantalla(nuevo).inicio.mundo;
      mundo = obtenerMundo(nuevo, idMundo);
      limites = calcularLimites(mundo);
      inicio = hexAPixel(jugadorPantalla(nuevo).inicio.hex, TAMANO);
      seleccion = null;
      libera(grupoCaminos); // mapa nuevo: los caminos de antes no sirven
      caminosHechos = null;
      resaltes = null;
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

/**
 * Variante 2 de la niebla ("papel quemado"): color de cada casilla de niebla según su distancia
 * a lo ya explorado (1 = tostado, 2 = intermedio, 3 o más = casi negro). Devuelve null si la
 * variante no usa borde. Solo mira la forma de la niebla, nunca el terreno de abajo.
 */
function colorBordeNiebla(
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  estilo: EstiloNiebla,
): (i: number) => Color | null {
  if (estilo.borde === undefined) return () => null;
  const base = new Color(estilo.aspecto.color);
  const tonos = [base, new Color(estilo.borde), new Color(estilo.borde).lerp(base, 0.55)];
  // Búsqueda en anchura desde lo explorado, solo 2 pasos (como un BFS con deque en Python).
  const distancia = new Array<number>(mundo.casillas.length).fill(Infinity);
  let frente: number[] = [];
  mundo.casillas.forEach((_, i) => {
    if (nivel(i) !== 0) {
      distancia[i] = 0;
      frente.push(i);
    }
  });
  for (let paso = 1; paso <= 2; paso++) {
    const siguiente: number[] = [];
    for (const i of frente) {
      for (const v of vecinosEnMapa(mundo, mundo.casillas[i]!.hex)) {
        const j = indiceDeHex(mundo, v);
        if (j === null || distancia[j] !== Infinity) continue;
        distancia[j] = paso;
        siguiente.push(j);
      }
    }
    frente = siguiente;
  }
  // Infinity (3 o más pasos) cae fuera de la lista: queda el casi negro de base.
  return (i) => (tonos[distancia[i] ?? 0] ?? base).clone();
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
  return [instanciar(G_RIO, MATERIAL_PLANO, franjas), instanciar(G_NUDO_RIO, MATERIAL_PLANO, nudos)];
}

/** Mancha de sombra redonda de diámetro `ancho` apoyada en el suelo (y) de una casilla. */
function mancha(x: number, y: number, z: number, ancho: number): Pieza {
  return { x, y: y + 0.006, z, color: new Color(0xffffff), escala: new Vector3(ancho, 1, ancho) };
}

/**
 * Espuma de costa: en cada casilla de agua visible, un listón claro en cada lado que toca tierra
 * visible. Va del lado del agua, sobre la ranura entre casillas, como ola que rompe en la orilla.
 */
function construirEspuma(
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  esAguaVisible: readonly boolean[],
): InstancedMesh {
  const tramos: Pieza[] = [];
  const apotema = (RADIO_CASILLA * Math.sqrt(3)) / 2;
  mundo.casillas.forEach((c, i) => {
    if (!esAguaVisible[i]) return;
    const centro = hexAPixel(c.hex, TAMANO);
    const color = apagar(new Color(COLOR_ESPUMA), nivel(i));
    for (const v of vecinosEnMapa(mundo, c.hex)) {
      const j = indiceDeHex(mundo, v);
      if (j === null || nivel(j) === 0 || esAguaVisible[j]) continue; // solo donde toca tierra vista
      const p = hexAPixel(v, TAMANO);
      const dx = (p.x - centro.x) / Math.sqrt(3);
      const dz = (p.y - centro.y) / Math.sqrt(3);
      const rotY = Math.atan2(-dx, -dz); // a lo largo del lado (como las fronteras)
      const d = apotema + 0.01;
      tramos.push({ x: centro.x + dx * d, y: 0, z: centro.y + dz * d, color, rotY, escala: new Vector3(RADIO_CASILLA * 0.98, 1, 1) });
    }
  });
  return instanciar(G_ESPUMA, MATERIAL_PLANO, tramos);
}

/**
 * Flora, rocas y picos de cada casilla visible (docs/biblia-arte.md §4.1). La posición sale de
 * azarDecorativo: fija por casilla y semilla. Se deja libre el centro si hay unidad, ciudad,
 * asentamiento o vestigio, la marca del recurso y el cauce de los ríos.
 */
function construirDecorado(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  esAguaVisible: readonly boolean[],
  manchas: Pieza[],
  mats: MaterialesModelo,
  /** Ángulos de los tramos de camino por casilla (caminos3d.ts): el decorado les deja paso. */
  angulosCamino: ReadonlyMap<number, readonly number[]>,
): InstancedMesh[] {
  // Map de tipo → lista de piezas (≈ defaultdict(list)).
  const animales = new Map<IdModelo, Pieza[]>(IDS_MODELO.map((m) => [m, []]));
  const voladores = new Map<TipoVolador, Pieza[]>(TIPOS_VOLADOR.map((t) => [t, []]));
  const porTipo = new Map<TipoDecorado, Pieza[]>(TIPOS_DECORADO.map((t) => [t, []]));
  // Mejoras (etapa 4d): piezas de cada escena, por tipo (mejoras3d.ts).
  const porPieza = new Map<PiezaMejora, Pieza[]>(PIEZAS_MEJORA.map((t) => [t, []]));
  const conCiudad = new Set<string>();
  const conUnidad = new Set<string>();
  for (const c of Object.values(estado.ciudades)) if (c.mundo === idMundo) conCiudad.add(`${c.posicion.q},${c.posicion.r}`);
  for (const u of Object.values(estado.unidades)) if (u.mundo === idMundo) conUnidad.add(`${u.posicion.q},${u.posicion.r}`);
  mundo.casillas.forEach((c, i) => {
    const n = nivel(i);
    if (n === 0) return;
    const clave = `${c.hex.q},${c.hex.r}`;
    // Mejora con escena propia (no en la casilla de una ciudad: ahí van las casas). Solo con niebla 2:
    // la mejora no es "lo recordado" (contrato, etapa 2); con niebla 1 va la flora normal.
    const mejora = n === 2 && c.mejora !== null && esMejora3d(c.mejora) && !conCiudad.has(clave) ? c.mejora : null;
    // Fauna: solo en lo que se ve AHORA y sin nada parado en la casilla (ni mejora: ahí trabaja gente).
    const conFauna = n === 2 && mejora === null && !conCiudad.has(clave) && !conUnidad.has(clave) && c.asentamiento === null && c.vestigio === null;
    if (mejora !== null) {
      const centroM = hexAPixel(c.hex, TAMANO);
      const yM = Math.max(alturas[i] ?? 0, 0);
      // El muelle mira a la primera vecina de tierra (vista).
      let haciaTierra: number | null = null;
      if (esAguaVisible[i]) {
        for (const v of vecinosEnMapa(mundo, c.hex)) {
          const j = indiceDeHex(mundo, v);
          if (j === null || nivel(j) === 0 || esAguaVisible[j]) continue;
          const p = hexAPixel(v, TAMANO);
          haciaTierra = Math.atan2(p.y - centroM.y, p.x - centroM.x);
          break;
        }
      }
      // Franjas que la escena deja libres: caminos y cauces de río (mismo criterio que construirRios).
      const franjas: number[] = [...(angulosCamino.get(i) ?? [])];
      if (c.rio && !esAguaVisible[i]) {
        for (const v of vecinosEnMapa(mundo, c.hex)) {
          const j = indiceDeHex(mundo, v);
          if (j === null || nivel(j) === 0) continue;
          const vecina = mundo.casillas[j];
          if (vecina === undefined || !(vecina.rio || esAguaVisible[j])) continue;
          const p = hexAPixel(v, TAMANO);
          franjas.push(Math.atan2(p.y - centroM.y, p.x - centroM.x));
        }
      }
      const escena = escenaDeMejora({
        mejora,
        indice: i,
        semilla: estado.semilla,
        terreno: c.terreno,
        recurso: c.recurso,
        caminos: franjas.length > 0 || angulosCamino.has(i) || c.rio ? franjas : null,
        haciaTierra,
      });
      for (const p of escena.piezas) {
        const x = centroM.x + p.dx;
        const z = centroM.y + p.dz;
        const e = p.escala ?? 1;
        porPieza.get(p.tipo)!.push({
          x,
          y: yM + (p.dy ?? 0),
          z,
          rotY: p.rotY,
          color: apagar(new Color(PIEZAS_CON_COLOR.has(p.tipo) && p.color !== undefined ? p.color : 0xffffff), n),
          escala: new Vector3((p.largo ?? 1) * e, e, e),
        });
        if (PIEZAS_CON_SOMBRA_MEJORA.has(p.tipo)) manchas.push(mancha(x, yM, z, 0.4));
      }
      // Los animales del corral solo con la casilla a la vista (como toda la fauna).
      if (n === 2) {
        for (const a of escena.animales) {
          const x = centroM.x + a.dx;
          const z = centroM.y + a.dz;
          animales.get(a.modelo)!.push({ x, y: yM, z, color: new Color(0xffffff), rotY: a.rotY });
          manchas.push(mancha(x, yM, z, 0.2));
        }
      }
    }
    if (esAguaVisible[i]) {
      if (conFauna) {
        const centroAgua = hexAPixel(c.hex, TAMANO);
        const f = faunaDeCasilla(c.terreno, i, estado.semilla, [], () => true);
        for (const v of f.aire) voladores.get(v.tipo)!.push({ x: centroAgua.x + v.dx, y: 0.0, z: centroAgua.y + v.dz, color: new Color(0xffffff), rotY: v.rotY });
      }
      return;
    }
    const centro = hexAPixel(c.hex, TAMANO);
    // Ríos: ángulo de cada tramo que sale del centro (mismo criterio que construirRios).
    let rios: number[] | null = null;
    if (c.rio) {
      rios = [];
      for (const v of vecinosEnMapa(mundo, c.hex)) {
        const j = indiceDeHex(mundo, v);
        if (j === null || nivel(j) === 0) continue;
        const vecina = mundo.casillas[j];
        if (vecina === undefined || !(vecina.rio || esAguaVisible[j])) continue;
        const p = hexAPixel(v, TAMANO);
        rios.push(Math.atan2(p.y - centro.y, p.x - centro.x));
      }
    }
    // Lo que no se ve (niebla 1) no delata unidades: solo se libera el centro con niebla 2.
    const visible = n === 2;
    const ocupacion: Ocupacion = {
      ciudad: conCiudad.has(clave),
      centroOcupado: visible && (conUnidad.has(clave) || c.asentamiento !== null || c.vestigio !== null),
      recurso: c.recurso !== null,
      rios,
      caminos: angulosCamino.get(i) ?? null,
    };
    const y = alturas[i] ?? 0;
    const todoDecorado = decoradoDeCasilla(c.terreno, i, estado.semilla, ocupacion);
    // Con mejora, la escena reemplaza la flora (el aserradero deja un par de árboles).
    const piezasDecorado = mejora !== null ? floraConMejora(mejora, todoDecorado) : todoDecorado;
    if (conFauna) {
      const f = faunaDeCasilla(c.terreno, i, estado.semilla, piezasDecorado, (dx, dz, r) => libre(dx, dz, r, ocupacion));
      for (const a of f.tierra) {
        const x = centro.x + a.dx;
        const z = centro.y + a.dz;
        animales.get(a.modelo)!.push({ x, y, z, color: new Color(0xffffff), rotY: a.rotY, escala: new Vector3(a.escala, a.escala, a.escala) });
        manchas.push(mancha(x, y, z, 0.2 * a.escala));
      }
      for (const v of f.aire) voladores.get(v.tipo)!.push({ x: centro.x + v.dx, y: y + v.alto, z: centro.y + v.dz, color: new Color(0xffffff), rotY: v.rotY });
    }
    for (const p of piezasDecorado) {
      const x = centro.x + p.dx;
      const z = centro.y + p.dz;
      porTipo.get(p.tipo)!.push({
        x,
        y,
        z,
        color: apagar(new Color(p.color), n),
        rotY: p.rotY,
        escala: new Vector3(p.escala, p.escala, p.escala),
      });
      if (p.mancha > 0) manchas.push(mancha(x, y, z, p.mancha * 2 * p.escala));
    }
  });
  const mallas: InstancedMesh[] = [];
  for (const t of TIPOS_DECORADO) {
    const piezas = porTipo.get(t)!;
    if (piezas.length === 0) continue;
    // Los árboles del kit traen su color por vértice: van con el material de los modelos.
    const material = decoradoConColorPropio(t) ? mats.quieto : MATERIAL_PLANO;
    const malla = instanciar(geometriaDecorado(t), material, piezas, DECORADO_CON_SOMBRA.has(t));
    malla.userData['alcance'] = ALCANCE_DECORADO[t] ?? 'todo';
    mallas.push(malla);
  }
  // Piezas de las mejoras: un InstancedMesh por tipo de pieza, todas con el material de los modelos.
  for (const t of PIEZAS_MEJORA) {
    const piezas = porPieza.get(t)!;
    if (piezas.length === 0) continue;
    const malla = instanciar(geometriaPiezaMejora(t), mats.quieto, piezas, PIEZAS_CON_SOMBRA_MEJORA.has(t));
    malla.userData['alcance'] = ALCANCE_MEJORA[t] ?? 'todo';
    mallas.push(malla);
  }
  // Animales: un InstancedMesh por especie; no proyectan sombra real (llevan mancha).
  for (const [m, piezas] of animales) {
    if (piezas.length === 0) continue;
    const malla = instanciar(geometriaModelo(m), mats.respira, piezas);
    malla.userData['alcance'] = 'fauna'; // de lejos, la fauna no se distingue: solo cerca de la cámara
    mallas.push(malla);
  }
  for (const [t, piezas] of voladores) {
    if (piezas.length === 0) continue;
    const malla = instanciar(geometriaVolador(t), mats.vuelo[t], piezas);
    // Vuelan alrededor de su punto (el shader los mueve): el margen de cada trozo los cubre.
    malla.userData['alcance'] = 'fauna';
    mallas.push(malla);
  }
  return mallas;
}

/** Piezas altas de las mejoras: proyectan sombra real y llevan mancha. */
const PIEZAS_CON_SOMBRA_MEJORA: ReadonlySet<PiezaMejora> = new Set<PiezaMejora>(['granero', 'cabana', 'cantera', 'mina', 'cobertizo']);
/** Las piezas chicas de las mejoras, solo cerca de la cámara (como la fauna). */
const ALCANCE_MEJORA: Partial<Record<PiezaMejora, Alcance>> = {
  tocon: 'fauna',
  boya: 'fauna',
  fruta: 'fauna',
  carga: 'fauna',
  tablas: 'fauna',
  bebedero: 'fauna',
};

/**
 * Hasta dónde se dibuja cada pieza del decorado (trozos.ts). La flora chica y las piedritas solo
 * cerca de la cámara: con el zoom normal del juego se ve toda; de lejos medirían 1 o 2 píxeles.
 */
const ALCANCE_DECORADO: Partial<Record<TipoDecorado, Alcance>> = {
  pasto: 'chico',
  flor: 'chico',
  junco: 'chico',
  charco: 'chico',
  'tronco-caido': 'chico',
  arbusto: 'fauna',
  roca: 'fauna',
};

/**
 * Recursos (docs/biblia-arte.md §4.2): la figura de cada recurso (un InstancedMesh por tipo) y, en
 * el suelo, un aro fino del color de su categoría si está sin explotar o una cerca de estacas si ya
 * tiene su mejora. Los peces nadan en círculo y llevan espuma alrededor.
 */
function construirRecursos(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
  mats: MaterialesModelo,
  manchas: Pieza[],
): InstancedMesh[] {
  const porRecurso = new Map<string, Pieza[]>();
  const aros: Pieza[] = [];
  const cercas: Pieza[] = [];
  const espumas: Pieza[] = [];
  // En la casilla de una ciudad las casas ocupan todo: queda solo el aro (o la cerca).
  const conCiudad = new Set<string>();
  for (const c of Object.values(estado.ciudades)) if (c.mundo === idMundo) conCiudad.add(`${c.posicion.q},${c.posicion.r}`);
  mundo.casillas.forEach((c, i) => {
    const n = nivel(i);
    if (c.recurso === null || n === 0) return;
    const def = datos.recursos[c.recurso];
    const categoria = def?.categoria ?? 'basico';
    const centro = hexAPixel(c.hex, TAMANO);
    const x = centro.x + LUGAR_RECURSO.dx;
    const z = centro.y + LUGAR_RECURSO.dz;
    const y = Math.max(alturas[i] ?? 0, 0);
    const rotY = azarDecorativo(i, estado.semilla, 777) * Math.PI * 2;
    let lista = porRecurso.get(c.recurso);
    if (lista === undefined) porRecurso.set(c.recurso, (lista = []));
    const escala = new Vector3(ESCALA_RECURSO, ESCALA_RECURSO, ESCALA_RECURSO);
    const enCiudad = conCiudad.has(`${c.hex.q},${c.hex.r}`);
    // Mejora con escena (mejoras3d.ts): si la escena ya muestra el recurso (trigo en la granja, vetas
    // en la vagoneta, fruta en los frutales…), la figura suelta sobra; y ya no va aro ni cerca.
    // La mejora solo se ve con niebla 2: con niebla 1 el recurso se dibuja sin explotar (aro).
    const mejoraVista = n === 2 ? c.mejora : null;
    const conEscena = mejoraVista !== null && esMejora3d(mejoraVista) && !enCiudad;
    if (conEscena && integraRecurso(mejoraVista, def?.mejora, c.recurso)) return;
    if (!enCiudad) lista.push({ x, y, z, color: apagar(new Color(0xffffff), n), rotY, escala });
    const agua = (alturas[i] ?? 0) <= 0;
    if (agua) espumas.push({ x, y, z, color: apagar(new Color(COLOR_ESPUMA), n), escala });
    else manchas.push(mancha(x, y, z, 0.36 * ESCALA_RECURSO));
    if (conEscena) {
      // Recurso de otra mejora (p. ej. caballos en una granja): sigue sin explotar → aro.
      if (def?.mejora !== mejoraVista) aros.push({ x, y: agua ? y + 0.02 : y, z, color: apagar(new Color(COLOR_CATEGORIA[categoria]), n), escala });
    } else if (mejoraVista !== null) cercas.push({ x, y, z, color: apagar(new Color('#8a6040'), n), rotY, escala });
    else aros.push({ x, y: agua ? y + 0.02 : y, z, color: apagar(new Color(COLOR_CATEGORIA[categoria]), n), escala });
  });
  const mallas: InstancedMesh[] = [];
  for (const [id, piezas] of porRecurso) {
    const fig = figuraRecurso(id, datos.recursos[id]?.categoria ?? 'basico');
    const material = fig.animacion === 'respira' ? mats.respira : fig.animacion === 'nada' ? mats.peces : mats.quieto;
    mallas.push(instanciar(fig.geometria, material, piezas));
  }
  mallas.push(instanciar(G_ARO, MATERIAL_PLANO, aros), instanciar(G_CERCA, MATERIAL_PLANO, cercas), instanciar(G_ESPUMA_PECES, MATERIAL_PLANO, espumas));
  return mallas;
}

/** Piezas de una barra de vida (fondo oscuro + parte llena) a la altura y, centrada en x. */
function barraVida(x: number, y: number, z: number, fraccion: number, fondo: Pieza[], llena: Pieza[]): void {
  const f = Math.min(1, Math.max(0, fraccion));
  const largo = 0.42;
  const color = new Color(f > 0.6 ? '#7ccf5a' : f > 0.3 ? '#f2c94c' : '#e0503a');
  fondo.push({ x, y, z: z - 0.005, color: new Color('#2a1d17'), escala: new Vector3(largo + 0.04, 1.4, 1) });
  // La parte llena empieza a la izquierda: se corre la mitad de lo que falta.
  llena.push({ x: x - (largo * (1 - f)) / 2, y, z: z + 0.012, color, escala: new Vector3(Math.max(0.001, largo * f), 1, 1) });
}

/** Asentamientos libres (3 chozas) y vestigios (3 piedras paradas): solo con niebla 2. */
function construirAsentamientosYVestigios(
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  semilla: number,
  manchas: Pieza[],
): InstancedMesh[] {
  // Formato 5: los asentamientos ya no tienen vida (se toman entrando): sin barra.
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
        manchas.push(mancha(px, y, pz, 0.42));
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
    instanciar(G_CHOZA, MATERIAL_PLANO, paredes, true),
    instanciar(G_TECHO_CHOZA, MATERIAL_PLANO, techos, true),
    instanciar(G_PIEDRA, MATERIAL_PLANO, piedras, true),
  ];
}

/**
 * Frontera: un listón del color del dueño en cada lado de casilla donde cambia el dueño.
 * Solo en casillas visibles (con niebla 1 no se recuerda la frontera).
 */
function construirFronteras(
  estado: SoloLectura<EstadoJuego>,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
): InstancedMesh {
  const tramos: Pieza[] = [];
  // Distancia del centro al medio de un lado (apotema), un poco hacia adentro.
  const apotema = ((RADIO_CASILLA * Math.sqrt(3)) / 2) * 0.93;
  const largo = RADIO_CASILLA * 0.95;
  mundo.casillas.forEach((c, i) => {
    if (c.dueno === null || nivel(i) !== 2) return;
    const color = colorJugador(estado, c.dueno).multiplyScalar(1.15);
    const centro = hexAPixel(c.hex, TAMANO);
    const y = Math.max(alturas[i] ?? 0, 0) + 0.03;
    // `vecinos` incluye las de fuera del mapa: en el borde la frontera también se cierra.
    for (const h of vecinos(c.hex)) {
      const j = indiceDeHex(mundo, h);
      const otro = j === null ? null : mundo.casillas[j];
      if (otro !== null && otro !== undefined && otro.dueno === c.dueno) continue;
      const p = hexAPixel(h, TAMANO);
      const dx = (p.x - centro.x) / Math.sqrt(3);
      const dz = (p.y - centro.y) / Math.sqrt(3); // largo 1: los centros están a √3
      // El listón va a lo largo del lado: perpendicular a la dirección hacia la vecina.
      const rotY = Math.atan2(-dx, -dz);
      tramos.push({ x: centro.x + dx * apotema, y, z: centro.y + dz * apotema, color, rotY, escala: new Vector3(largo, 1, 1) });
    }
  });
  return instanciar(G_BORDE, MATERIAL_PLANO, tramos);
}

/** Lista de piezas por geometría, recordando a quién pertenece cada una (para animarla después). */
interface Grupo {
  geometria: BufferGeometry;
  material: Material;
  piezas: Pieza[];
  claves: string[];
  sombra: boolean;
}

function agregarA(grupos: Map<string, Grupo>, id: string, geometria: BufferGeometry, material: Material, pieza: Pieza, clave: string, sombra = true): void {
  let g = grupos.get(id);
  if (g === undefined) grupos.set(id, (g = { geometria, material, piezas: [], claves: [], sombra }));
  g.piezas.push(pieza);
  g.claves.push(clave);
}

/** Un InstancedMesh por grupo, anotando en `donde` la instancia de cada clave. */
function instanciarGrupos(grupos: Map<string, Grupo>, donde: Map<string, Ubicacion>): InstancedMesh[] {
  const mallas: InstancedMesh[] = [];
  for (const g of grupos.values()) {
    const malla = instanciar(g.geometria, g.material, g.piezas, g.sombra);
    g.claves.forEach((c, i) => donde.set(c, { malla, indice: i }));
    mallas.push(malla);
  }
  return mallas;
}

/** Punto a `radio` casillas del centro, en la dirección `angulo` (grados desde +z hacia +x). */
function enRacimo(x: number, z: number, angulo: number, radio: number): { x: number; z: number } {
  const a = (angulo * Math.PI) / 180;
  return { x: x + Math.sin(a) * radio * TAMANO, z: z + Math.cos(a) * radio * TAMANO };
}

/**
 * Ciudades visibles (docs/biblia-arte.md §4.3): casas con el techo del pueblo que crecen con el
 * nivel y la era, torre con bandera en la capital (pozo en las demás), los edificios construidos en
 * su lugar fijo del racimo, la muralla almenada, el puerto mirando a la costa, la cumbre del
 * pueblo cuando el dueño la investigó, y humo en las chimeneas.
 */
function construirCiudades(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
  banderas: PiezaBandera[],
  manchas: Pieza[],
  esAguaVisible: readonly boolean[],
  mats: MaterialesModelo,
  indices: Indices,
): InstancedMesh[] {
  const paredes: Pieza[] = [];
  // Record con una lista por forma de techo (≈ defaultdict(list) de Python).
  const porTecho = Object.fromEntries(FORMAS_TECHO.map((f) => [f, [] as Pieza[]])) as Record<FormaTecho, Pieza[]>;
  const torres: Pieza[] = [];
  const puntas: Pieza[] = [];
  const muros: Pieza[] = [];
  const humos: Pieza[] = [];
  const fondos: Pieza[] = [];
  const llenas: Pieza[] = [];
  const edificios = new Map<string, Grupo>();
  const colorPiedra = new Color(COLOR_PIEDRA);
  const gris = new Color(0xffffff);
  /** Una columna de humo: 3 bocanadas en el mismo punto, con la fase en el giro (ciudad3d.ts). */
  const columnaHumo = (x: number, y: number, z: number, escala: number): void => {
    for (let k = 0; k < 3; k++) humos.push({ x, y, z, color: gris, rotY: (k / 3) * Math.PI * 2 + 0.2, escala: new Vector3(escala, escala, escala) });
  };
  for (const c of Object.values(estado.ciudades)) {
    if (c.mundo !== idMundo) continue;
    const i = indiceDeHex(mundo, c.posicion);
    if (i === null || nivel(i) !== 2) continue;
    const { x, y: z } = hexAPixel(c.posicion, TAMANO);
    const y = Math.max(alturas[i] ?? 0, 0);
    const color = colorJugador(estado, c.dueno);
    const dueno = estado.jugadores[c.dueno];
    const pueblo = datos.pueblos[dueno?.pueblo ?? ''];
    const forma = formaTecho(pueblo?.aspecto.techo);
    const era = indiceEra(datos, dueno);
    const colorPared = new Color(PARED_POR_ERA[era]!);
    const crece = ESCALA_CASA_POR_ERA[era]!;
    const giro = (azarDecorativo(i, estado.semilla, 2) - 0.5) * 0.4; // un poco torcidas, fijo por casilla
    /** Lo que ya ocupa lugar en el racimo (para que las casas no se metan encima). */
    const ocupados: { x: number; z: number; r: number }[] = [{ x, z: z - 0.1, r: 0.15 }];
    const ponerEdificio = (id: string, px: number, pz: number, rotY: number, escala: number): void => {
      agregarA(edificios, id, geometriaEdificio(id), mats.figuras.quieto, { x: px, y, z: pz, color, rotY, escala: new Vector3(escala, escala, escala) }, `${c.id}/${id}`);
      manchas.push(mancha(px, y, pz, 0.34 * escala));
      ocupados.push({ x: px, z: pz, r: 0.15 * escala });
      const h = humoDe(id);
      if (h !== null) columnaHumo(px + h[0] * escala, y + h[1] * escala, pz + h[2] * escala, 1.6);
    };

    let unicos = 0;
    for (const e of c.edificios) {
      if (e === 'muralla') {
        const r = 0.76;
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6; // medio de cada lado del hexágono
          muros.push({ x: x + Math.sin(a) * r, y, z: z + Math.cos(a) * r, color, rotY: a, escala: new Vector3(0.86, 1, 1) });
        }
        continue;
      }
      if (e === 'puerto') {
        // Mirando a la primera vecina que se ve como agua; el muelle sale desde la orilla.
        let dir: { x: number; z: number } | null = null;
        for (const v of vecinosEnMapa(mundo, c.posicion)) {
          const j = indiceDeHex(mundo, v);
          if (j === null || !esAguaVisible[j]) continue;
          const p = hexAPixel(v, TAMANO);
          dir = { x: (p.x - x) / Math.sqrt(3), z: (p.y - z) / Math.sqrt(3) };
          break;
        }
        dir ??= { x: 0, z: -1 };
        const px = x + dir.x * 0.5;
        const pz = z + dir.z * 0.5;
        agregarA(edificios, 'puerto', geometriaEdificio('puerto'), mats.figuras.quieto, { x: px, y, z: pz, color, rotY: Math.atan2(dir.x, dir.z) }, `${c.id}/puerto`);
        ocupados.push({ x: px, z: pz, r: 0.12 });
        continue;
      }
      const unico = datos.edificios[e]?.pueblo !== undefined;
      const lugar = LUGAR_EDIFICIO[e] ?? (unico ? LUGAR_EDIFICIO[unicos++ === 0 ? 'unico1' : 'unico2'] : LUGAR_EDIFICIO['otro'])!;
      const p = enRacimo(x, z, lugar.angulo, lugar.radio);
      ponerEdificio(e, p.x, p.z, giro * 0.5, 1);
    }
    // La cumbre del pueblo, en la capital, cuando el dueño ya la investigó.
    const cumbre = pueblo?.cumbre;
    if (c.esCapitalOriginal && cumbre !== undefined && dueno?.tecnologiasConocidas.includes(cumbre) === true) {
      const p = enRacimo(x, z, LUGAR_CUMBRE.angulo, LUGAR_CUMBRE.radio);
      ponerEdificio(CUMBRES_CONOCIDAS.has(cumbre) ? cumbre : 'cumbre', p.x, p.z, 0, ESCALA_CUMBRE);
    }

    // Casas: las primeras libres de la lista, más grandes al centro. 2 + nivel (crece hacia afuera).
    const cuantas = Math.max(0, 2 + c.nivel);
    let k = 0;
    for (const l of LUGARES_CASAS_RACIMO) {
      if (k >= cuantas) break;
      const p = enRacimo(x, z, l.angulo, l.radio);
      if (ocupados.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.1)) continue;
      const s = (k < 3 ? 0.9 : 0.78) * crece;
      const escala = new Vector3(s, s * (k % 2 === 0 ? 1 : 0.85), s);
      paredes.push({ x: p.x, y, z: p.z, color: colorPared, rotY: giro, escala });
      manchas.push(mancha(p.x, y, p.z, 0.42 * s));
      porTecho[forma].push({ x: p.x, y: y + 0.2 * escala.y, z: p.z, color, rotY: giro, escala: new Vector3(s, s, s) });
      // Humo: en la primera casa de toda ciudad y en dos con techo a dos aguas (chimeneas de Tarqa).
      if (k === 0 || (forma === 'dos-aguas' && k === 1)) columnaHumo(p.x + 0.05 * s, y + 0.36 * s, p.z - 0.04 * s, 1);
      ocupados.push({ x: p.x, z: p.z, r: 0.12 * s });
      k++;
    }

    if (c.esCapitalOriginal) {
      // La torre sube con la era y lleva arriba la bandera del pueblo.
      const alto = 1 + era * 0.15;
      const escala = new Vector3(1, alto, 1);
      torres.push({ x, y, z: z - 0.1, color: colorPiedra, escala });
      manchas.push(mancha(x, y, z - 0.1, 0.36));
      puntas.push({ x, y, z: z - 0.1, color, escala });
      banderas.push({ x, y: y + ALTO_TORRE * alto - 0.03, z: z - 0.1, color, emblema: emblema(pueblo?.aspecto.emblema), escala: 0.5, rotY: 0 });
    } else {
      // Ciudad sin torre: pozo en la plaza y una bandera chica con el emblema del pueblo.
      agregarA(edificios, 'pozo', geometriaEdificio('pozo'), mats.figuras.quieto, { x, y, z: z - 0.1, color, rotY: giro }, `${c.id}/pozo`);
      manchas.push(mancha(x, y, z - 0.1, 0.24));
      banderas.push({ x: x + 0.1, y, z: z - 0.16, color, emblema: emblema(pueblo?.aspecto.emblema), escala: 0.42, rotY: 0 });
    }
    const max = datos.reglas.vidaCiudadBase;
    if (max > 0 && c.vida < max) barraVida(x, y + 0.95, z, c.vida / max, fondos, llenas);
  }
  const t = torre();
  const humo = instanciar(geometriaHumo(), mats.humo, humos);
  humo.frustumCulled = false; // el shader lo sube por encima de su esfera
  return [
    instanciar(pared(), MATERIAL_PLANO, paredes, true),
    ...FORMAS_TECHO.map((f) => instanciar(techo(f), MATERIAL_PLANO, porTecho[f], true)),
    instanciar(t.equipo, MATERIAL_PLANO, torres, true),
    instanciar(t.dueno, MATERIAL_PLANO, puntas, true),
    instanciar(geometriaTramoMuralla(), mats.figuras.quieto, muros, true),
    ...instanciarGrupos(edificios, indices.edificios),
    humo,
    instanciar(G_BARRA, MATERIAL_PLANO, fondos),
    instanciar(G_BARRA, MATERIAL_PLANO, llenas),
  ];
}

/**
 * Unidades visibles (niebla 2): una figura por tipo (unidades3d.ts) sobre una ficha redonda. La
 * ficha de las unidades propias que todavía pueden actuar es clara; la de las demás, del color del
 * dueño. La figura lleva el color del dueño en su máscara y el detalle de su pueblo. Barra de vida
 * solo si están heridas.
 */
function construirUnidades(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
  yo: string,
  manchas: Pieza[],
  mats: MaterialesModelo,
  indices: Indices,
): InstancedMesh[] {
  const figuras = new Map<string, Grupo>();
  const fichas: Pieza[] = [];
  const fondos: Pieza[] = [];
  const llenas: Pieza[] = [];
  const lista = new Color(COLOR_LISTA);
  // Casillas con ciudad: la unidad se corre hacia adelante para no quedar entre las casas.
  const conCiudad = new Set<string>();
  for (const c of Object.values(estado.ciudades)) if (c.mundo === idMundo) conCiudad.add(`${c.posicion.q},${c.posicion.r}`);

  for (const u of Object.values(estado.unidades)) {
    if (u.mundo !== idMundo) continue;
    const i = indiceDeHex(mundo, u.posicion);
    if (i === null || nivel(i) !== 2) continue;
    const def = datos.unidades[u.tipo];
    const receta = recetaDe(def);
    const barco = esBarcoForma(receta.forma);
    const color = colorJugador(estado, u.dueno);
    const dueno = estado.jugadores[u.dueno];
    const detalle = detalleUnidad(datos.pueblos[dueno?.pueblo ?? '']?.aspecto.detalleUnidad);
    const { x: cx, y: cz } = hexAPixel(u.posicion, TAMANO);
    const enCiudad = conCiudad.has(`${u.posicion.q},${u.posicion.r}`);
    const x = cx;
    const z = cz + (enCiudad ? 0.42 : 0.05);
    const y = Math.max(alturas[i] ?? 0, 0);
    const puedeActuar = u.dueno === yo && !u.haActuado && u.movimientosRestantes > 0;
    // Los barcos van en diagonal (se ven el casco a lo largo y las velas de frente) y su ficha
    // queda a ras del agua, como una onda.
    const rotY = barco ? 0.75 + (azarDecorativo(i, estado.semilla, 3) - 0.5) * 0.4 : 0;
    fichas.push({
      x,
      y: barco ? y - 0.035 : y,
      z,
      color: puedeActuar ? lista : color.clone().multiplyScalar(0.7),
      escala: barco ? new Vector3(1.2, 1, 1.2) : undefined,
    });
    const g = geometriaUnidad(def, detalle);
    const material = barco ? mats.figuras.mecer : mats.figuras.respira;
    // Un poco más grandes que a tamaño de maqueta: la silueta tiene que leerse desde lejos.
    const s = barco ? 1.15 : receta.forma === 'persona' ? ESCALA_PERSONA : 1.12;
    agregarA(figuras, g.uuid, g, material, { x, y, z, color, rotY, escala: new Vector3(s, s, s) }, u.id);
    if (!barco) manchas.push(mancha(x, y, z, receta.forma === 'jinete' || receta.forma === 'bombarda' ? 0.7 : 0.58));
    const max = datos.reglas.vidaUnidad;
    if (max > 0 && u.vida < max) barraVida(x, y + 0.92, z, u.vida / max, fondos, llenas);
  }
  return [
    instanciar(G_FICHA, MATERIAL_PLANO, fichas),
    ...instanciarGrupos(figuras, indices.unidades),
    instanciar(G_BARRA, MATERIAL_PLANO, fondos),
    instanciar(G_BARRA, MATERIAL_PLANO, llenas),
  ];
}

/** Chispa de golpe: estrella clara de 8 puntas (dos pirámides cruzadas), escondida hasta animarse. */
const G_CHISPA = compartida(
  mergeGeometries([new OctahedronGeometry(0.09, 0).scale(1, 1.6, 0.35), new OctahedronGeometry(0.09, 0).scale(1.6, 1, 0.35).rotateZ(Math.PI / 4)].map((g) => g.toNonIndexed()))!,
);
const MATERIAL_CHISPA = new MeshBasicMaterial({ color: '#fff3b0' });
COMPARTIDOS.add(MATERIAL_CHISPA);

function crearChispas(cuantas: number): InstancedMesh | null {
  if (cuantas === 0) return null;
  const malla = new InstancedMesh(G_CHISPA, MATERIAL_CHISPA, cuantas);
  const cero = new Matrix4().makeScale(0, 0, 0);
  for (let k = 0; k < cuantas; k++) malla.setMatrixAt(k, cero);
  malla.frustumCulled = false;
  malla.renderOrder = 6;
  return malla;
}

/**
 * Banderas de pueblo (inicio del jugador y torres de las capitales): mástil, paño del color del
 * dueño y emblema crema según DefPueblo.aspecto.emblema. Todas en InstancedMesh compartidos.
 */
function construirBanderas(lista: readonly PiezaBandera[]): InstancedMesh[] {
  const b = bandera();
  const mastil = new Color(COLOR_MASTIL);
  const crema = new Color(COLOR_EMBLEMA);
  const conEscala = (p: PiezaBandera, color: Color): Pieza => ({ x: p.x, y: p.y, z: p.z, color, rotY: p.rotY, escala: new Vector3(p.escala, p.escala, p.escala) });
  const mallas = [
    instanciar(b.equipo, MATERIAL_PLANO, lista.map((p) => conEscala(p, mastil))),
    instanciar(b.dueno, MATERIAL_PLANO, lista.map((p) => conEscala(p, p.color))),
  ];
  for (const e of EMBLEMAS) {
    const deEste = lista.filter((p) => p.emblema === e);
    if (deEste.length > 0) mallas.push(instanciar(geometriaEmblema(e), MATERIAL_PLANO, deEste.map((p) => conEscala(p, crema))));
  }
  return mallas;
}
