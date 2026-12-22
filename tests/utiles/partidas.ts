// Utilidades para las pruebas de la etapa 3 (turnos, ciudades, combate, partidas completas).
// No termina en .test.ts: Vitest no lo corre solo; lo importan las pruebas.
//
// Dos formas de tener un estado para probar:
// 1. `motor.crearPartida(config)` + acciones: lo normal (partidas reales).
// 2. `tableroLimpio()`: una COPIA de una partida real con el mapa "pintado" a mano (todo pradera,
//    sin ríos, recursos, vestigios ni asentamientos, nadie con nada y todo visible). Sirve para
//    armar casos exactos (una ciudad de población 4, un guerrero herido al lado de otro…).
//    Editar la copia a mano solo se hace aquí, en pruebas; el motor y la UI nunca lo hacen.
import { datos } from '../../src/data/index.ts';
import { distancia, hexDeIndice, hexesEnRadio, indiceDeHex } from '../../src/engine/hex.ts';
import { aleatorio, rngDesdeSemilla } from '../../src/engine/aleatorio.ts';
import { crearMotor } from '../../src/engine/motor.ts';
import type {
  Accion,
  Casilla,
  Ciudad,
  ConfigPartida,
  EstadoJuego,
  Evento,
  Hex,
  IdJugador,
  Mundo,
  SoloLectura,
  TamanoMapa,
  Unidad,
} from '../../src/engine/types.ts';

export { datos };
export const motor = crearMotor(datos);
export const reglas = datos.reglas;

/** Config de partida con `jugadores` jugadores (el primero humano), todos con la plantilla. */
export function configPartida(semilla: number, tamano: TamanoMapa = 'pequeno', jugadores = 1): ConfigPartida {
  return {
    semilla,
    tamano,
    // Formato 6: personalidad null (humano siempre; rival = la sortea el motor aparte).
    jugadores: Array.from({ length: jugadores }, (_, k) => ({ pueblo: 'plantilla', esHumano: k === 0, personalidad: null })),
    dificultad: 'facil',
    victoriasActivas: ['puntuacion'],
    seguirTrasVictoria: true,
  };
}

/** Config con los pueblos dados (el primero humano), p. ej. configPueblos(3, 'mediano', ['aveli', 'tarqa']). */
export function configPueblos(semilla: number, tamano: TamanoMapa, pueblos: readonly string[]): ConfigPartida {
  return { ...configPartida(semilla, tamano, 1), jugadores: pueblos.map((pueblo, k) => ({ pueblo, esHumano: k === 0, personalidad: null })) };
}

/** Los pueblos jugables (sin los `soloPruebas`), en orden alfabético. */
export const PUEBLOS_REALES: readonly string[] = Object.keys(datos.pueblos)
  .filter((id) => datos.pueblos[id]!.soloPruebas !== true)
  .sort();

/** Requisitos cerrados de una tecnología (requisitos de requisitos…), sin incluirla. */
export function requisitosCerrados(id: string): Set<string> {
  const vistos = new Set<string>();
  const pila = [...(datos.tecnologias[id]?.requisitos ?? [])];
  while (pila.length > 0) {
    const r = pila.pop()!;
    if (vistos.has(r)) continue;
    vistos.add(r);
    pila.push(...(datos.tecnologias[r]?.requisitos ?? []));
  }
  return vistos;
}

/** Generador de azar para las pruebas (aleatorio.ts con semilla; no toca estado.rng). Da números en [0, 1). */
export function azarCon(semilla: number): () => number {
  let rng = rngDesdeSemilla(semilla);
  return () => {
    const s = aleatorio(rng);
    rng = s.rng;
    return s.valor;
  };
}

/** Congela un objeto y todo lo de adentro: escribir en él lanza TypeError (los módulos ES son estrictos). */
export function congelar<T>(x: T): T {
  if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) congelar(v);
  }
  return x;
}

/** Copia modificable (≈ copy.deepcopy). `as EstadoJuego`: la copia es nueva, se puede editar. */
export function copia(e: SoloLectura<EstadoJuego>): EstadoJuego {
  return structuredClone(e) as EstadoJuego;
}

/**
 * Aplica una acción que DEBE ser aceptada; si el motor la rechaza, la prueba falla con su motivo
 * (así el mensaje de Vitest dice por qué). Devuelve el estado nuevo y los eventos.
 * El estado del motor es SoloLectura (copia ligera: comparte partes con `e`); aquí se devuelve
 * una copia profunda para que las pruebas puedan editarlo sin tocar el estado de entrada.
 */
export function aplicar(e: SoloLectura<EstadoJuego>, accion: Accion): { estado: EstadoJuego; eventos: Evento[] } {
  const r = motor.aplicarAccion(e, accion);
  if (!r.ok) throw new Error(`El motor rechazó ${JSON.stringify(accion)}: ${r.motivo}`);
  return { estado: copia(r.estado), eventos: r.eventos };
}

/** Motivo del rechazo, o null si la acción se acepta (para `expect(rechazo(...)).not.toBeNull()`). */
export function rechazo(e: SoloLectura<EstadoJuego>, accion: Accion): string | null {
  const r = motor.aplicarAccion(e, accion);
  return r.ok ? null : r.motivo;
}

/** Termina el turno del jugador activo. */
export function terminar(e: SoloLectura<EstadoJuego>): { estado: EstadoJuego; eventos: Evento[] } {
  return aplicar(e, { tipo: 'terminar-turno', jugador: e.jugadorActivo });
}

export const origen = (e: SoloLectura<EstadoJuego>): SoloLectura<Mundo> => e.mundos['origen']!;

/**
 * Casilla de `h` en el mundo origen (Error si cae fuera: en las pruebas es un descuido).
 * Dos "sobrecargas" (overloads): con un estado modificable devuelve una casilla modificable; con uno
 * de solo lectura, una de solo lectura. TypeScript elige la primera firma que calza.
 */
export function casilla(e: EstadoJuego, h: Hex): Casilla;
export function casilla(e: SoloLectura<EstadoJuego>, h: Hex): SoloLectura<Casilla>;
export function casilla(e: SoloLectura<EstadoJuego>, h: Hex): SoloLectura<Casilla> {
  const m = e.mundos['origen']!;
  const i = indiceDeHex(m, h);
  if (i === null) throw new Error(`Casilla fuera del mapa: ${JSON.stringify(h)}`);
  return m.casillas[i]!;
}

/** Hex por columna y fila del mapa rectangular (más fácil de pensar que q, r). */
export function hexCF(e: SoloLectura<EstadoJuego>, columna: number, fila: number): Hex {
  const m = origen(e);
  return hexDeIndice(m, fila * m.ancho + columna);
}

/** Versión estable de JSON (claves ordenadas): para comparar acciones sin depender del orden de las claves. */
export function clave(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(clave).join(',')}]`;
  if (typeof x === 'object' && x !== null) {
    return `{${Object.keys(x)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${clave((x as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(x);
}

// -----------------------------------------------------------------------------
// Tablero limpio para casos armados a mano
// -----------------------------------------------------------------------------

/** Partida base de 2 jugadores en pequeño (semilla fija); el tablero limpio parte de una copia. */
const BASE_2 = motor.crearPartida(configPartida(5, 'pequeno', 2));
const BASE_1 = motor.crearPartida(configPartida(5, 'pequeno', 1));

export interface OpcionesTablero {
  /** 1 o 2 jugadores (j0, j1). */
  jugadores?: 1 | 2;
  /** Si j0 y j1 están en guerra (solo con 2). Por defecto true. */
  guerra?: boolean;
  /** Niebla de todos los jugadores: 2 (todo visible, por defecto) o 0. */
  niebla?: 0 | 2;
}

/**
 * Todo pradera, sin río, recurso, mejora, camino, dueño, vestigio ni asentamiento; sin unidades ni ciudades;
 * contadores en 100 (los ids que pongan las pruebas, "u1", "c1"…, no chocan con los nuevos).
 * Ojo: tras la primera acción aceptada, un jugador sin ciudades ni unidades queda eliminado.
 */
export function tableroLimpio(op: OpcionesTablero = {}): EstadoJuego {
  const e = limpiarTablero(copia(op.jugadores === 1 ? BASE_1 : BASE_2), op.niebla ?? 2);
  if (e.ordenJugadores.length === 2) e.diplomacia['j0|j1']!.estado = op.guerra === false ? 'paz' : 'guerra';
  return e;
}

/**
 * Lo que hace tableroLimpio sobre un estado cualquiera (de 1 a 5 jugadores; lo usa tests/utiles/rivales.ts):
 * todo pradera, sin unidades ni ciudades, niebla pareja. Modifica `e` y lo devuelve.
 */
export function limpiarTablero(e: EstadoJuego, niebla: 0 | 2 = 2): EstadoJuego {
  const op = { niebla };
  const m = e.mundos['origen']!;
  for (const c of m.casillas) {
    c.terreno = 'pradera';
    c.rio = false;
    c.recurso = null;
    c.mejora = null;
    c.dueno = null;
    c.ciudadDuena = null;
    c.vestigio = null;
    c.asentamiento = null;
    c.camino = false; // formato 5
  }
  // Formato 4: las ramas aparecidas e inspiraciones de la partida base venían de OTRO mapa. Se dejan
  // como quedarían en este tablero: con todo visible (niebla 2) y todo pradera, solo las ramas que
  // aparecen al ver pradera; con niebla 0, ninguna. Así una prueba no depende del mapa de la semilla 5.
  const vistasConPradera = Object.values(datos.tecnologias)
    .filter((t) => t.capa === 'terreno' && t.apareceCon?.tipo === 'terreno-visto' && t.apareceCon.terrenos.includes('pradera'))
    .map((t) => t.id)
    .sort();
  for (const id of e.ordenJugadores) {
    m.niebla[id] = m.casillas.map(() => op.niebla ?? 2);
    const j = e.jugadores[id]!;
    j.capitalOriginal = null;
    j.tecnologiasAparecidas = (op.niebla ?? 2) === 2 ? [...vistasConPradera] : [];
    j.inspiraciones = [];
  }
  e.unidades = {};
  e.ciudades = {};
  e.contadores = { ciudad: 100, unidad: 100 };
  return e;
}

/** Pone una unidad (con movimiento completo, vida llena, sin experiencia) y la devuelve para ajustarla. */
export function ponerUnidad(e: EstadoJuego, id: string, tipo: string, dueno: IdJugador, h: Hex, extra: Partial<Unidad> = {}): Unidad {
  const def = datos.unidades[tipo];
  if (def === undefined) throw new Error(`Tipo de unidad '${tipo}' no existe`);
  const u: Unidad = {
    id,
    tipo,
    dueno,
    mundo: 'origen',
    posicion: { q: h.q, r: h.r },
    vida: reglas.vidaUnidad,
    movimientosRestantes: def.movimiento,
    haActuado: false,
    experiencia: 0,
    rango: 0,
    ...extra,
  };
  e.unidades[id] = u;
  return u;
}

/**
 * Pone una ciudad con su territorio de radio `radioTerritorio` (casillas sin dueño) y la devuelve.
 * Nivel según la población (reglas.poblacionPorNivel). Vida llena salvo que `extra` diga otra cosa.
 */
export function ponerCiudad(e: EstadoJuego, id: string, dueno: IdJugador, h: Hex, extra: Partial<Ciudad> = {}): Ciudad {
  const poblacion = extra.poblacion ?? 1;
  const c: Ciudad = {
    id,
    nombre: `Ciudad ${id}`,
    dueno,
    fundador: dueno,
    esCapitalOriginal: false,
    mundo: 'origen',
    posicion: { q: h.q, r: h.r },
    poblacion,
    comida: 0,
    nivel: nivelEsperado(poblacion),
    radioTerritorio: 1,
    edificios: [],
    especializacion: null,
    etapasHorizonte: 0,
    vida: reglas.vidaCiudadBase,
    comprasEsteTurno: 0,
    // Formato 5: el motor recalcula conectada tras cada acción; false = como recién fundada
    // (una ciudad sola no está unida a nada, así no sale un ciudad-desconectada al primer paso).
    conectada: false,
    ...extra,
  };
  e.ciudades[id] = c;
  const m = e.mundos['origen']!;
  for (const x of hexesEnRadio(h, c.radioTerritorio)) {
    const i = indiceDeHex(m, x);
    if (i === null) continue;
    const cas = m.casillas[i]!;
    if (cas.dueno === null || distancia(x, h) === 0) {
      cas.dueno = dueno;
      cas.ciudadDuena = id;
    }
  }
  return c;
}

/** Cambia el terreno de una casilla del tablero. */
export function pintar(e: EstadoJuego, h: Hex, terreno: string, extra: Partial<Casilla> = {}): void {
  if (datos.terrenos[terreno] === undefined) throw new Error(`Terreno '${terreno}' no existe`);
  Object.assign(casilla(e, h), { terreno, ...extra });
}

/** Nivel que pide el contrato: el mayor n con poblacionPorNivel[n] ≤ población. */
export function nivelEsperado(poblacion: number): number {
  let nivel = 0;
  reglas.poblacionPorNivel.forEach((u, n) => {
    if (u <= poblacion) nivel = n;
  });
  return nivel;
}

/** redondear del contrato: floor(x + 0.5) (en Python round(2.5) da 2; aquí 3). */
export const redondear = (x: number): number => Math.floor(x + 0.5);

/** Eventos de un tipo, con el tipo ya "angostado" (TypeScript sabe qué campos tiene). */
export function eventosDe<T extends Evento['tipo']>(eventos: readonly Evento[], tipo: T): Extract<Evento, { tipo: T }>[] {
  return eventos.filter((ev): ev is Extract<Evento, { tipo: T }> => ev.tipo === tipo);
}
