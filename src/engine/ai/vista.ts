// Lo que la IA "sabe" en un momento del turno: SOLO lo que su jugador puede ver o recordar.
// - Casillas: se leen solo si su niebla es ≥ 1 (vista alguna vez). Las de niebla 0 solo cuentan
//   como "por descubrir" (se mira el número de niebla del propio jugador, nunca su contenido).
// - Unidades ajenas: solo las que están en casillas con niebla 2 (visibles ahora).
// - Ciudades ajenas: las que tienen su centro con niebla ≥ 1 (se recuerda dónde están).
// - Público: puntos, progreso de victorias, diplomacia (contrato, comentario de ApiIA).
import { enGuerra, relacion } from '../diplomacia.ts';
import { distancia, indiceDeHex } from '../hex.ts';
import type {
  Ciudad,
  DefDificultadIA,
  DefPersonalidad,
  DefUnidad,
  EstadoJuego,
  EstadoNiebla,
  IdJugador,
  Jugador,
  Motor,
  Mundo,
  SoloLectura,
  Unidad,
} from '../types.ts';

export type Est = SoloLectura<EstadoJuego>;
export type UnidadL = SoloLectura<Unidad>;
export type CiudadL = SoloLectura<Ciudad>;

/** Clase de unidad que no pelea (no cuenta como fuerza militar). */
export function esMilitar(def: SoloLectura<DefUnidad> | undefined): boolean {
  return def !== undefined && def.clase !== 'civil' && def.clase !== 'exploracion';
}

/** Ordena ids "u2" antes que "u10" (no depender del orden de Object.keys para decidir). */
function numero(id: string): number {
  const n = Number(id.replace(/^\D+/, ''));
  return Number.isFinite(n) ? n : 0;
}
export function porId<T extends { readonly id: string }>(a: T, b: T): number {
  return numero(a.id) - numero(b.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export interface Vista {
  motor: Motor;
  e: Est;
  yo: IdJugador;
  j: SoloLectura<Jugador>;
  pers: SoloLectura<DefPersonalidad>;
  dif: SoloLectura<DefDificultadIA>;
  /** El mundo donde juega (el de su capital, o "origen"). */
  m: SoloLectura<Mundo>;
  niebla: readonly EstadoNiebla[];
  misCiudades: CiudadL[];
  misUnidades: UnidadL[];
  /** Unidades de otros jugadores en casillas con niebla 2. */
  ajenasVisibles: UnidadL[];
  /** Ciudades de otros con el centro visto alguna vez. */
  ciudadesAjenas: CiudadL[];
  /** Jugadores con los que está en guerra. */
  guerras: IdJugador[];
  /** Otros que le avisaron guerra (aviso vigente) o con los que está en guerra: posibles atacantes. */
  amenazantes: IdJugador[];
}

export function construirVista(motor: Motor, e: Est, yo: IdJugador): Vista {
  const datos = motor.datos;
  const j = e.jugadores[yo]!;
  const pers = datos.personalidades[j.personalidad ?? 'constructora'];
  const dif = datos.reglas.ia[j.dificultad ?? e.config.dificultad];
  const misCiudades = Object.values(e.ciudades).filter((c) => c.dueno === yo).sort(porId);
  const mundoId = misCiudades[0]?.mundo ?? j.inicio.mundo;
  const m = e.mundos[mundoId] ?? Object.values(e.mundos)[0]!;
  const niebla = m.niebla[yo] ?? [];
  const nieblaEn = (h: { q: number; r: number }): number => {
    const i = indiceDeHex(m, h);
    return i === null ? 0 : (niebla[i] ?? 0);
  };
  const misUnidades: UnidadL[] = [];
  const ajenasVisibles: UnidadL[] = [];
  for (const u of Object.values(e.unidades).sort(porId)) {
    if (u.dueno === yo) misUnidades.push(u);
    else if (u.mundo === m.id && nieblaEn(u.posicion) === 2) ajenasVisibles.push(u);
  }
  const ciudadesAjenas = Object.values(e.ciudades)
    .filter((c) => c.dueno !== yo && c.mundo === m.id && nieblaEn(c.posicion) >= 1)
    .sort(porId);
  const guerras: IdJugador[] = [];
  const amenazantes: IdJugador[] = [];
  for (const o of e.ordenJugadores) {
    if (o === yo || e.jugadores[o]!.eliminado) continue;
    if (enGuerra(e, yo, o)) {
      guerras.push(o);
      amenazantes.push(o);
    } else {
      const r = relacion(e, yo, o);
      if (r !== null && r.avisoGuerraPor === o) amenazantes.push(o);
    }
  }
  return { motor, e, yo, j, pers, dif, m, niebla, misCiudades, misUnidades, ajenasVisibles, ciudadesAjenas, guerras, amenazantes };
}

/** Niebla del jugador en una casilla (0 fuera del mapa). */
export function nieblaDe(v: Vista, h: { q: number; r: number }): number {
  const i = indiceDeHex(v.m, h);
  return i === null ? 0 : (v.niebla[i] ?? 0);
}

/** Fuerza de una unidad para comparar: fuerza × vida / vidaUnidad (contrato, "fuerza cerca del frente"). */
export function fuerzaUnidad(v: Vista, u: UnidadL): number {
  const def = v.motor.datos.unidades[u.tipo];
  if (!esMilitar(def)) return 0;
  return (def!.fuerza * u.vida) / v.motor.datos.reglas.vidaUnidad;
}

/**
 * "Fuerza cerca del frente" (A, contrato P5-7): Σ fuerza × vida / vidaUnidad de las unidades
 * militares de cada uno a distancia ≤ 5 de alguna ciudad de cualquiera de los dos. Las del otro,
 * solo las que la IA ve (niebla 2); las ciudades del otro, las que conoce.
 */
export const RADIO_FRENTE = 5;
export function fuerzasFrente(v: Vista, otro: IdJugador): { mia: number; suya: number } {
  const ciudades = [...v.misCiudades, ...v.ciudadesAjenas.filter((c) => c.dueno === otro)];
  const cerca = (u: UnidadL): boolean => ciudades.some((c) => c.mundo === u.mundo && distancia(c.posicion, u.posicion) <= RADIO_FRENTE);
  let mia = 0;
  let suya = 0;
  for (const u of v.misUnidades) if (cerca(u)) mia += fuerzaUnidad(v, u);
  for (const u of v.ajenasVisibles) if (u.dueno === otro && cerca(u)) suya += fuerzaUnidad(v, u);
  return { mia, suya };
}

/** Fuerza militar total propia (todas sus unidades). */
export function fuerzaTotal(v: Vista): number {
  let s = 0;
  for (const u of v.misUnidades) s += fuerzaUnidad(v, u);
  return s;
}
