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
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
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
  libre,
  materialCasillas,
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
import { COLOR_CATEGORIA, ESCALA_RECURSO, G_ARO, G_CERCA, G_ESPUMA_PECES, LUGAR_RECURSO, figuraRecurso, olvidarFiguras } from './recursos3d.ts';
import type { Escena } from './escena.ts';
import { jugadorPantalla } from './jugadorPantalla.ts';
import {
  ALTO_TORRE,
  COLOR_DETALLE,
  DETALLES,
  EMBLEMAS,
  LUGARES_CASAS,
  SILUETAS,
  bandera,
  casasPorNivel,
  detalleUnidad,
  emblema,
  esBarco,
  figura,
  formaTecho,
  FORMAS_TECHO,
  geometriaDetalle,
  geometriaEmblema,
  pared,
  siluetaDeUnidad,
  techo,
  torre,
  type DetalleUnidad,
  type Emblema,
  type FormaTecho,
  type Silueta,
} from './piezas.ts';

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
/** Base de las unidades propias que todavía pueden hacer algo este turno. */
const COLOR_LISTA = '#fff1c4';
const COLOR_PIEDRA = '#b9ae98';
const COLOR_MASTIL = '#efe4cf';
const COLOR_EMBLEMA = '#fff6e6';
const COLOR_ESPUMA = '#eaf4f0';

/**
 * Lo que cambia con la era del dueño (eraDeJugador; índice 0 = aldeas … 3 = engranajes):
 * las paredes pasan de adobe a piedra y a ladrillo, las casas y la torre crecen, y el equipo de
 * las unidades pasa de madera a bronce, hierro y acero. Solo cambia colores y escalas: no cuesta
 * llamadas de dibujo nuevas.
 */
const PARED_POR_ERA = ['#e6d3ad', '#d2c6ae', '#c4b49a', '#b8735a'];
const EQUIPO_POR_ERA = ['#6b4a2f', '#9a6a33', '#70757b', '#4b5058'];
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
}

/** Casillas a resaltar al elegir una unidad o una ciudad (índices de `Mundo.casillas`). */
export interface Resaltes {
  readonly mover: readonly number[];
  readonly atacar: readonly number[];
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
const G_MURO = compartida(new BoxGeometry(1, 0.12, 0.06).translate(0, 0.06, 0)); // muralla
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
  const mats: MaterialesModelo = olas
    ? {
        quieto,
        respira: materialRespira(),
        peces: materialOrbita({ radio: 0, velocidad: 0.5, aleteo: 0, sube: 0.006, clave: 'peces' }),
        vuelo: porVolador((t) => materialOrbita({ ...VUELO[t], clave: t })),
      }
    : { quieto, respira: quieto, peces: quieto, vuelo: porVolador(() => quieto) };
  for (const m of [mats.quieto, mats.respira, mats.peces, ...Object.values(mats.vuelo)]) COMPARTIDOS.add(m);
  if (olas) {
    esc.animar = (segundos) => {
      TIEMPO_OLAS.value = segundos;
      return true;
    };
  }
  let idMundo = jugadorPantalla(estadoInicial).inicio.mundo;

  const grupo = new Group(); // todo lo que depende del estado; se rearma en actualizar()
  const grupoResaltes = new Group(); // destinos y objetivos: cambian sin rearmar el mapa
  esc.escena.add(grupo, grupoResaltes);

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

  // Modelos 3D en segundo plano: el mapa ya se dibuja con las figuras de código; cuando llegan,
  // se rearma una vez con los modelos. Si fallan, queda todo como está (sin errores).
  const lienzo = esc.renderer.domElement;
  void cargarModelos().then((llegaron) => {
    if (llegaron) {
      olvidarFiguras();
      construir();
    }
    // Señal para scripts/capturas.mjs: ya se sabe si hay modelos (1) o quedaron las figuras (0).
    lienzo.dataset['modelos'] = llegaron ? '1' : '0';
    esc.pedirDibujo();
  });
  let inicio = hexAPixel(jugadorPantalla(estado).inicio.hex, TAMANO);

  function construir(): void {
    libera(grupo);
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
    grupo.add(...construirRios(mundo, nivel, esAguaVisible, alturas));
    grupo.add(construirEspuma(mundo, nivel, esAguaVisible));
    grupo.add(...construirRecursos(estado, idMundo, mundo, nivel, alturas, datos, mats, manchas));
    grupo.add(...construirDecorado(estado, idMundo, mundo, nivel, alturas, esAguaVisible, manchas, mats));
    grupo.add(...construirAsentamientosYVestigios(mundo, nivel, alturas, estado.semilla, datos, manchas));
    grupo.add(construirFronteras(estado, mundo, nivel, alturas));
    const banderas: PiezaBandera[] = [];
    grupo.add(...construirCiudades(estado, idMundo, mundo, nivel, alturas, datos, banderas, manchas));
    grupo.add(...construirUnidades(estado, idMundo, mundo, nivel, alturas, datos, jugador.id, manchas));
    const sombras = instanciar(G_MANCHA, materialManchas, manchas);
    sombras.renderOrder = 1; // después del suelo y antes de los resaltes
    grupo.add(sombras);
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
    // Los objetivos de ataque se dibujan al final y encima de todo: tienen que leerse siempre.
    atacar.renderOrder = 5;
    grupoResaltes.add(mover, trabajadas, atacar);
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
      estado = nuevo;
      construir();
      esc.pedirDibujo();
    },
    reiniciar: (nuevo) => {
      estado = nuevo;
      idMundo = jugadorPantalla(nuevo).inicio.mundo;
      mundo = obtenerMundo(nuevo, idMundo);
      limites = calcularLimites(mundo);
      inicio = hexAPixel(jugadorPantalla(nuevo).inicio.hex, TAMANO);
      seleccion = null;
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
): InstancedMesh[] {
  // Map de tipo → lista de piezas (≈ defaultdict(list)).
  const animales = new Map<IdModelo, Pieza[]>(IDS_MODELO.map((m) => [m, []]));
  const voladores = new Map<TipoVolador, Pieza[]>(TIPOS_VOLADOR.map((t) => [t, []]));
  const porTipo = new Map<TipoDecorado, Pieza[]>(TIPOS_DECORADO.map((t) => [t, []]));
  const conCiudad = new Set<string>();
  const conUnidad = new Set<string>();
  for (const c of Object.values(estado.ciudades)) if (c.mundo === idMundo) conCiudad.add(`${c.posicion.q},${c.posicion.r}`);
  for (const u of Object.values(estado.unidades)) if (u.mundo === idMundo) conUnidad.add(`${u.posicion.q},${u.posicion.r}`);
  mundo.casillas.forEach((c, i) => {
    const n = nivel(i);
    if (n === 0) return;
    const clave = `${c.hex.q},${c.hex.r}`;
    // Fauna: solo en lo que se ve AHORA y sin nada parado en la casilla.
    const conFauna = n === 2 && !conCiudad.has(clave) && !conUnidad.has(clave) && c.asentamiento === null && c.vestigio === null;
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
    };
    const y = alturas[i] ?? 0;
    const piezasDecorado = decoradoDeCasilla(c.terreno, i, estado.semilla, ocupacion);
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
    if (piezas.length > 0) mallas.push(instanciar(geometriaDecorado(t), MATERIAL_PLANO, piezas, DECORADO_CON_SOMBRA.has(t)));
  }
  // Animales: un InstancedMesh por especie; no proyectan sombra real (llevan mancha).
  for (const [m, piezas] of animales) if (piezas.length > 0) mallas.push(instanciar(geometriaModelo(m), mats.respira, piezas));
  for (const [t, piezas] of voladores) {
    if (piezas.length === 0) continue;
    const malla = instanciar(geometriaVolador(t), mats.vuelo[t], piezas);
    // Vuelan lejos de su punto (el shader los mueve): que no los descarte por estar "fuera de cámara".
    malla.frustumCulled = false;
    mallas.push(malla);
  }
  return mallas;
}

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
    if (!conCiudad.has(`${c.hex.q},${c.hex.r}`)) lista.push({ x, y, z, color: apagar(new Color(0xffffff), n), rotY, escala });
    const agua = (alturas[i] ?? 0) <= 0;
    if (agua) espumas.push({ x, y, z, color: apagar(new Color(COLOR_ESPUMA), n), escala });
    else manchas.push(mancha(x, y, z, 0.36 * ESCALA_RECURSO));
    if (c.mejora !== null) cercas.push({ x, y, z, color: apagar(new Color('#8a6040'), n), rotY, escala });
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
  datos: SoloLectura<DatosJuego>,
  manchas: Pieza[],
): InstancedMesh[] {
  const paredes: Pieza[] = [];
  const techos: Pieza[] = [];
  const piedras: Pieza[] = [];
  const fondos: Pieza[] = [];
  const llenas: Pieza[] = [];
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
      const max = datos.reglas.vidaAsentamiento;
      if (max > 0 && c.asentamiento.vida < max) barraVida(x, y + 0.62, z, c.asentamiento.vida / max, fondos, llenas);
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
    instanciar(G_BARRA, MATERIAL_PLANO, fondos),
    instanciar(G_BARRA, MATERIAL_PLANO, llenas),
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

/** Ciudades visibles: casas que crecen con el nivel, techos con la forma del pueblo, torre en la capital. */
function construirCiudades(
  estado: SoloLectura<EstadoJuego>,
  idMundo: IdMundo,
  mundo: SoloLectura<Mundo>,
  nivel: (i: number) => EstadoNiebla,
  alturas: readonly number[],
  datos: SoloLectura<DatosJuego>,
  banderas: PiezaBandera[],
  manchas: Pieza[],
): InstancedMesh[] {
  const paredes: Pieza[] = [];
  // Record con una lista por forma de techo (≈ defaultdict(list) de Python).
  const porTecho = Object.fromEntries(FORMAS_TECHO.map((f) => [f, [] as Pieza[]])) as Record<FormaTecho, Pieza[]>;
  const torres: Pieza[] = [];
  const puntas: Pieza[] = [];
  const muros: Pieza[] = [];
  const fondos: Pieza[] = [];
  const llenas: Pieza[] = [];
  const colorPiedra = new Color(COLOR_PIEDRA);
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
    const giro = (azarDecorativo(i, estado.semilla, 2) - 0.5) * 0.6; // un poco torcidas, fijo por casilla
    // Las casas grandes primero (las del centro), más chicas hacia afuera.
    LUGARES_CASAS.slice(0, casasPorNivel(c.nivel)).forEach((l, k) => {
      const s = (k < 3 ? 1 : 0.85) * crece;
      const escala = new Vector3(s, s * (k % 2 === 0 ? 1 : 0.85), s);
      const px = x + l.dx;
      const pz = z + l.dz;
      paredes.push({ x: px, y, z: pz, color: colorPared, rotY: giro, escala });
      manchas.push(mancha(px, y, pz, 0.42 * s));
      porTecho[forma].push({ x: px, y: y + 0.2 * escala.y, z: pz, color, rotY: giro, escala: new Vector3(s, s, s) });
    });
    if (c.esCapitalOriginal) {
      // La torre sube con la era y lleva arriba la bandera del pueblo.
      const alto = 1 + era * 0.15;
      const escala = new Vector3(1, alto, 1);
      torres.push({ x, y, z: z - 0.1, color: colorPiedra, escala });
      manchas.push(mancha(x, y, z - 0.1, 0.36));
      puntas.push({ x, y, z: z - 0.1, color, escala });
      banderas.push({ x, y: y + ALTO_TORRE * alto - 0.03, z: z - 0.1, color, emblema: emblema(pueblo?.aspecto.emblema), escala: 0.5, rotY: 0 });
    } else {
      // Ciudad sin torre: un pozo de piedra en la plaza.
      torres.push({ x, y, z: z - 0.1, color: colorPiedra, escala: new Vector3(0.8, 0.3, 0.8) });
    }
    if (c.edificios.includes('muralla')) {
      const r = 0.72;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6; // medio de cada lado del hexágono
        muros.push({ x: x + Math.sin(a) * r, y, z: z + Math.cos(a) * r, color: colorPiedra, rotY: a, escala: new Vector3(0.78, 1, 1) });
      }
    }
    const max = datos.reglas.vidaCiudadBase;
    if (max > 0 && c.vida < max) barraVida(x, y + 0.95, z, c.vida / max, fondos, llenas);
  }
  const t = torre();
  return [
    instanciar(pared(), MATERIAL_PLANO, paredes, true),
    ...FORMAS_TECHO.map((f) => instanciar(techo(f), MATERIAL_PLANO, porTecho[f], true)),
    instanciar(t.equipo, MATERIAL_PLANO, torres, true),
    instanciar(t.dueno, MATERIAL_PLANO, puntas, true),
    instanciar(G_MURO, MATERIAL_PLANO, muros, true),
    instanciar(G_BARRA, MATERIAL_PLANO, fondos),
    instanciar(G_BARRA, MATERIAL_PLANO, llenas),
  ];
}

/**
 * Unidades visibles (niebla 2): cada clase con su silueta, sobre una ficha redonda.
 * La ficha de las unidades propias que todavía pueden actuar es clara; la de las demás, del color
 * del dueño. Barra de vida solo si están heridas.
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
): InstancedMesh[] {
  const cuerpos = new Map<Silueta, Pieza[]>(SILUETAS.map((s) => [s, []]));
  const equipos = new Map<Silueta, Pieza[]>(SILUETAS.map((s) => [s, []]));
  const fichas: Pieza[] = [];
  const fondos: Pieza[] = [];
  const llenas: Pieza[] = [];
  const lista = new Color(COLOR_LISTA);
  // Detalle de cada pueblo (casco, pañuelo, plumas): una lista por silueta y detalle.
  const porDetalle = new Map<string, Pieza[]>();
  const coloresDetalle = Object.fromEntries(DETALLES.map((d) => [d, new Color(COLOR_DETALLE[d])])) as Record<DetalleUnidad, Color>;
  // Casillas con ciudad: la unidad se corre hacia adelante para no quedar entre las casas.
  const conCiudad = new Set<string>();
  for (const c of Object.values(estado.ciudades)) if (c.mundo === idMundo) conCiudad.add(`${c.posicion.q},${c.posicion.r}`);

  for (const u of Object.values(estado.unidades)) {
    if (u.mundo !== idMundo) continue;
    const i = indiceDeHex(mundo, u.posicion);
    if (i === null || nivel(i) !== 2) continue;
    const silueta = siluetaDeUnidad(datos.unidades[u.tipo]);
    const color = colorJugador(estado, u.dueno);
    const dueno = estado.jugadores[u.dueno];
    const colorEquipo = new Color(EQUIPO_POR_ERA[indiceEra(datos, dueno)]!);
    const barco = esBarco(silueta);
    const { x: cx, y: cz } = hexAPixel(u.posicion, TAMANO);
    const enCiudad = conCiudad.has(`${u.posicion.q},${u.posicion.r}`);
    const x = cx;
    const z = cz + (enCiudad ? 0.42 : 0.05);
    const y = Math.max(alturas[i] ?? 0, 0);
    const puedeActuar = u.dueno === yo && !u.haActuado && u.movimientosRestantes > 0;
    // Los barcos van de lado (se leen mejor como barco) y su ficha queda a ras del agua, como una onda.
    const rotY = barco ? Math.PI / 2 + (azarDecorativo(i, estado.semilla, 3) - 0.5) * 0.5 : 0;
    fichas.push({
      x,
      y: barco ? y - 0.035 : y,
      z,
      color: puedeActuar ? lista : color.clone().multiplyScalar(0.7),
      escala: barco ? new Vector3(1.2, 1, 1.2) : undefined,
    });
    cuerpos.get(silueta)!.push({ x, y, z, color, rotY });
    if (!barco) manchas.push(mancha(x, y, z, 0.62));
    equipos.get(silueta)!.push({ x, y, z, color: colorEquipo, rotY });
    const detalle = detalleUnidad(datos.pueblos[dueno?.pueblo ?? '']?.aspecto.detalleUnidad);
    if (detalle !== null && !barco) {
      const clave = `${silueta}/${detalle}`;
      let l = porDetalle.get(clave);
      if (l === undefined) porDetalle.set(clave, (l = []));
      l.push({ x, y, z, color: coloresDetalle[detalle], rotY });
    }
    const max = datos.reglas.vidaUnidad;
    if (max > 0 && u.vida < max) barraVida(x, y + 0.9, z, u.vida / max, fondos, llenas);
  }
  const mallas = [instanciar(G_FICHA, MATERIAL_PLANO, fichas)];
  for (const s of SILUETAS) {
    const f = figura(s);
    mallas.push(instanciar(f.dueno, MATERIAL_PLANO, cuerpos.get(s)!, true), instanciar(f.equipo, MATERIAL_PLANO, equipos.get(s)!, true));
    for (const d of DETALLES) {
      const piezas = porDetalle.get(`${s}/${d}`);
      const g = geometriaDetalle(s, d);
      // Solo se crea la malla si alguien lleva ese detalle: lo que no está no cuesta nada.
      if (piezas !== undefined && g !== null) mallas.push(instanciar(g, MATERIAL_PLANO, piezas));
    }
  }
  mallas.push(instanciar(G_BARRA, MATERIAL_PLANO, fondos), instanciar(G_BARRA, MATERIAL_PLANO, llenas));
  return mallas;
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
