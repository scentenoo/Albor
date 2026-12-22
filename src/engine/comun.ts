// Reglas pequeñas que usan varias acciones: buscar qué hay en una casilla, nivel y rango,
// dónde cabe una unidad nueva, crear ciudades y tomar territorio (docs/contratos.md, "Turnos y ciudades").
//
// Convención: las funciones que reciben `EstadoJuego` (sin SoloLectura) MODIFICAN ese objeto.
// Solo se llaman sobre la copia que hizo aplicarAccion (nunca sobre el estado que entró).
import { hexesEnRadio, igualHex, indiceDeHex } from './hex.ts';
import { nombreDeLista } from './nombres.ts';
import { efectosDeCiudad, efectosDeJugador, vidaMaxCiudad } from './rendimiento.ts';
import { copiaHex, idsOrdenados, lugar, redondear, tiene, type Datos, type Estado } from './util.ts';
import type {
  Casilla,
  Ciudad,
  DefTerreno,
  EstadoJuego,
  Evento,
  Hex,
  IdCiudad,
  IdJugador,
  IdMundo,
  IdTipoUnidad,
  Mundo,
  SoloLectura,
  Unidad,
} from './types.ts';

// ---------------------------------------------------------------------------
// Lectura del mapa
// ---------------------------------------------------------------------------

export function casillaEn(estado: Estado, mundo: IdMundo, h: Hex): SoloLectura<Casilla> | null {
  if (!tiene(estado.mundos, mundo)) return null;
  const m = estado.mundos[mundo]!;
  const i = indiceDeHex(m, h);
  return i === null ? null : m.casillas[i]!;
}

/** Versión modificable (sobre la copia). */
export function casillaMut(estado: EstadoJuego, mundo: IdMundo, h: Hex): Casilla | null {
  const m = estado.mundos[mundo];
  if (m === undefined) return null;
  const i = indiceDeHex(m, h);
  return i === null ? null : m.casillas[i]!;
}

export function terrenoDe(datos: Datos, casilla: SoloLectura<Casilla>): SoloLectura<DefTerreno> | null {
  return tiene(datos.terrenos, casilla.terreno) ? datos.terrenos[casilla.terreno]! : null;
}

/** La unidad parada en esa casilla (hay como mucho una, P-3), o null. */
export function unidadEn(estado: Estado, mundo: IdMundo, h: Hex): SoloLectura<Unidad> | null {
  // Hay como mucho una por casilla, así que el orden de búsqueda no cambia el resultado.
  for (const u of Object.values(estado.unidades)) {
    if (u.mundo === mundo && igualHex(u.posicion, h)) return u;
  }
  return null;
}

export function ciudadEn(estado: Estado, mundo: IdMundo, h: Hex): SoloLectura<Ciudad> | null {
  // Nunca hay dos ciudades en la misma casilla (distancia mínima), así que el orden no importa.
  for (const c of Object.values(estado.ciudades)) {
    if (c.mundo === mundo && igualHex(c.posicion, h)) return c;
  }
  return null;
}

/** Banda de altura del terreno según los datos (o null si no tiene `generacion`). */
export function bandaDe(t: SoloLectura<DefTerreno> | null): string | null {
  return t?.generacion?.banda ?? null;
}

/** ¿Están en guerra? (Clave de diplomacia "jA|jB" con A antes que B en ordenJugadores.) */
export function enGuerra(estado: Estado, a: IdJugador, b: IdJugador): boolean {
  const ia = estado.ordenJugadores.indexOf(a);
  const ib = estado.ordenJugadores.indexOf(b);
  if (ia < 0 || ib < 0 || ia === ib) return false;
  const clave = ia < ib ? `${a}|${b}` : `${b}|${a}`;
  return tiene(estado.diplomacia, clave) && estado.diplomacia[clave]!.estado === 'guerra';
}

// ---------------------------------------------------------------------------
// Nivel y rango
// ---------------------------------------------------------------------------

/** Mayor n con poblacionPorNivel[n] ≤ poblacion. */
export function nivelDePoblacion(datos: Datos, poblacion: number): number {
  let nivel = 0;
  datos.reglas.poblacionPorNivel.forEach((umbral, n) => {
    if (umbral <= poblacion) nivel = n;
  });
  return nivel;
}

/** Sube el rango mientras experiencia ≥ experienciaPorRango[rango + 1]. */
export function rangoDeExperiencia(datos: Datos, experiencia: number, rangoActual = 0): number {
  const tabla = datos.reglas.experienciaPorRango;
  let rango = rangoActual;
  while (rango + 1 < tabla.length && experiencia >= tabla[rango + 1]!) rango++;
  return rango;
}

/** Suma de efectos 'experiencia-inicial' del jugador (y de la ciudad que compra, si hay). */
export function experienciaInicial(datos: Datos, estado: Estado, jugador: IdJugador, ciudad: IdCiudad | null): number {
  let extra = 0;
  if (tiene(estado.jugadores, jugador)) {
    for (const e of efectosDeJugador(datos, estado.jugadores[jugador]!)) if (e.tipo === 'experiencia-inicial') extra += e.extra;
  }
  if (ciudad !== null && tiene(estado.ciudades, ciudad)) {
    for (const e of efectosDeCiudad(datos, estado.ciudades[ciudad]!)) if (e.tipo === 'experiencia-inicial') extra += e.extra;
  }
  return Math.max(0, extra);
}

// ---------------------------------------------------------------------------
// Lugar para una unidad nueva (regla de las unidades iniciales)
// ---------------------------------------------------------------------------

const BANDAS_UNIDAD_NUEVA: readonly string[] = ['llano', 'colina'];

/**
 * Regla de las unidades iniciales (contrato): tierra transitable de banda 'llano' o 'colina'
 * (nunca agua ni montaña), sin vestigio, sin asentamiento y sin otra unidad.
 * Además (decisión de motor) no puede ser la ciudad de otro jugador.
 */
export function sirveParaUnidadNueva(
  datos: Datos,
  estado: Estado,
  mundo: SoloLectura<Mundo>,
  h: Hex,
  dueno: IdJugador,
  ocupadas: readonly Hex[] = [],
): boolean {
  const i = indiceDeHex(mundo, h);
  if (i === null) return false;
  const cas = mundo.casillas[i]!;
  const t = terrenoDe(datos, cas);
  if (t === null || t.esAgua || !t.transitable) return false;
  const banda = bandaDe(t);
  if (banda === null || !BANDAS_UNIDAD_NUEVA.includes(banda)) return false;
  if (cas.vestigio !== null || cas.asentamiento !== null) return false;
  if (ocupadas.some((o) => igualHex(o, h))) return false;
  if (unidadEn(estado, mundo.id, h) !== null) return false;
  const c = ciudadEn(estado, mundo.id, h);
  return c === null || c.dueno === dueno;
}

/**
 * Regla de las unidades 'naval' nuevas (iniciales y compradas): casilla de agua transitable sin
 * unidad (contrato, "Barcos"). En el agua no hay ciudades, vestigios ni asentamientos.
 */
export function sirveParaBarcoNuevo(datos: Datos, estado: Estado, mundo: SoloLectura<Mundo>, h: Hex): boolean {
  const i = indiceDeHex(mundo, h);
  if (i === null) return false;
  const cas = mundo.casillas[i]!;
  const t = terrenoDe(datos, cas);
  if (t === null || !t.esAgua || !t.transitable) return false;
  if (cas.vestigio !== null || cas.asentamiento !== null) return false;
  return unidadEn(estado, mundo.id, h) === null;
}

/** ¿El tipo de unidad es un barco? (false si no existe en los datos) */
export function esNaval(datos: Datos, tipo: IdTipoUnidad): boolean {
  return tiene(datos.unidades, tipo) && datos.unidades[tipo]!.clase === 'naval';
}

/**
 * Movimiento máximo por turno de una unidad de ese tipo para `dueno`: DefUnidad.movimiento + Σ extra
 * de los efectos 'movimiento-extra' del jugador que calzan con su clase (o sin clase). Nunca < 0.
 */
export function movimientoMaximo(datos: Datos, estado: Estado, dueno: IdJugador, tipo: IdTipoUnidad): number {
  if (!tiene(datos.unidades, tipo)) return 0;
  const def = datos.unidades[tipo]!;
  let extra = 0;
  if (tiene(estado.jugadores, dueno)) {
    for (const e of efectosDeJugador(datos, estado.jugadores[dueno]!)) {
      if (e.tipo === 'movimiento-extra' && (e.clase === undefined || e.clase === def.clase)) extra += e.extra;
    }
  }
  return Math.max(0, def.movimiento + extra);
}

/** Crea una unidad nueva en la copia (id de contadores) y la devuelve. */
export function agregarUnidad(
  datos: Datos,
  estado: EstadoJuego,
  tipo: IdTipoUnidad,
  dueno: IdJugador,
  mundo: IdMundo,
  h: Hex,
  movimiento: number,
  experiencia: number,
): Unidad {
  const id = `u${estado.contadores.unidad}`;
  estado.contadores.unidad++;
  const u: Unidad = {
    id,
    tipo,
    dueno,
    mundo,
    posicion: copiaHex(h),
    vida: datos.reglas.vidaUnidad,
    movimientosRestantes: movimiento,
    haActuado: false,
    experiencia,
    rango: rangoDeExperiencia(datos, experiencia),
  };
  estado.unidades[id] = u;
  return u;
}

// ---------------------------------------------------------------------------
// Ciudades y territorio
// ---------------------------------------------------------------------------

/**
 * Toma para la ciudad las casillas de hexesEnRadio(centro, radio): la central siempre; las demás
 * solo si no tienen dueño y no tienen asentamiento libre.
 */
export function tomarTerritorio(estado: EstadoJuego, ciudad: Ciudad, radio: number): void {
  const m = estado.mundos[ciudad.mundo]!;
  for (const h of hexesEnRadio(ciudad.posicion, radio)) {
    const i = indiceDeHex(m, h);
    if (i === null) continue;
    const cas = m.casillas[i]!;
    const esCentro = igualHex(h, ciudad.posicion);
    if (esCentro || (cas.dueno === null && cas.asentamiento === null)) {
      cas.dueno = ciudad.dueno;
      cas.ciudadDuena = ciudad.id;
    }
  }
}

/** Nombre de la próxima ciudad fundada por alguien del pueblo de `jugador`. */
function nombreCiudadNueva(datos: Datos, estado: Estado, jugador: IdJugador): string {
  const pueblo = estado.jugadores[jugador]!.pueblo;
  let k = 0;
  for (const id of idsOrdenados(estado.ciudades)) {
    const f = estado.ciudades[id]!.fundador;
    if (f !== null && tiene(estado.jugadores, f) && estado.jugadores[f]!.pueblo === pueblo) k++;
  }
  const nombres = tiene(datos.pueblos, pueblo) ? datos.pueblos[pueblo]!.nombresCiudades : [];
  // Resguardo (decisión de motor): sin nombres en los datos, "Ciudad N" en vez de lanzar Error.
  return nombres.length > 0 ? nombreDeLista(nombres, k) : `Ciudad ${k + 1}`;
}

export interface OpcionesCiudad {
  /** null = viene de un asentamiento libre (usa su nombre y población). */
  fundador: IdJugador | null;
  nombre?: string;
  poblacion: number;
  /** Fracción de la vida máxima con que nace (1 al fundar o sumar; fraccionVidaTrasCaptura al conquistar). */
  fraccionVida: number;
}

/** Crea la ciudad de `dueno` en `h` (copia), toma su territorio y emite 'ciudad-fundada' o nada. */
export function crearCiudad(
  datos: Datos,
  estado: EstadoJuego,
  dueno: IdJugador,
  mundo: IdMundo,
  h: Hex,
  op: OpcionesCiudad,
): Ciudad {
  const id = `c${estado.contadores.ciudad}`;
  const nombre = op.nombre ?? nombreCiudadNueva(datos, estado, dueno);
  estado.contadores.ciudad++;
  const jugador = estado.jugadores[dueno]!;
  const esCapital = jugador.capitalOriginal === null;
  const ciudad: Ciudad = {
    id,
    nombre,
    dueno,
    fundador: op.fundador,
    esCapitalOriginal: esCapital,
    mundo,
    posicion: copiaHex(h),
    poblacion: op.poblacion,
    comida: 0,
    nivel: nivelDePoblacion(datos, op.poblacion),
    radioTerritorio: 1,
    edificios: [],
    especializacion: null,
    etapasHorizonte: 0,
    vida: 0,
    comprasEsteTurno: 0,
    // Formato 5: nace sin conexión; el motor la recalcula al final de la acción (caminos.ts).
    conectada: false,
  };
  ciudad.vida = redondear(vidaMaxCiudad(datos, ciudad) * op.fraccionVida);
  if (esCapital) jugador.capitalOriginal = id;
  estado.ciudades[id] = ciudad;
  const cas = casillaMut(estado, mundo, h);
  if (cas !== null) cas.asentamiento = null;
  tomarTerritorio(estado, ciudad, ciudad.radioTerritorio);
  return ciudad;
}

/** Evento con los campos comunes ya puestos. */
export function evento(estado: Estado, jugador: IdJugador | null, donde: { mundo: IdMundo; hex: Hex } | null, resto: DistribuirEvento): Evento {
  return { turno: estado.turno, jugador, lugar: donde === null ? null : lugar(donde.mundo, donde.hex), ...resto } as Evento;
}

/** La parte propia de cada evento (sin turno, jugador ni lugar). */
type SinBase<T> = T extends unknown ? Omit<T, 'turno' | 'jugador' | 'lugar'> : never;
export type DistribuirEvento = SinBase<Evento>;
