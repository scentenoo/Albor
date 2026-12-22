// El ÚNICO lugar de la UI que guarda la partida actual (regla del contrato).
// Nadie cambia campos del estado: se reemplaza entero por lo que devuelve el motor.
import { datos } from '../data/index.ts';
import { crearMotor } from '../engine/motor.ts';
import type { Accion, ConfigPartida, DefPueblo, Dificultad, EstadoJuego, Evento, IdPueblo, Motor, SoloLectura, TamanoMapa } from '../engine/types.ts';

export const motor: Motor = crearMotor(datos);

// `let` de módulo ≈ una variable global del módulo en Python. null hasta crear la partida.
// SoloLectura: el estado que devuelve el motor comparte partes con el anterior; no se cambia a mano.
let estado: SoloLectura<EstadoJuego> | null = null;

/** Funciones a llamar cuando el estado cambia (≈ una lista de callbacks en Python). */
type Oyente = (nuevo: SoloLectura<EstadoJuego>, eventos: readonly Evento[]) => void;
const oyentes: Oyente[] = [];

/** Semilla de `?semilla=` si es un entero de 0 a 2³²−1; si no (o no viene), null. */
export function semillaDeUrl(params: URLSearchParams): number | null {
  const texto = params.get('semilla');
  if (texto === null || !/^\d{1,10}$/.test(texto.trim())) return null;
  const n = Number(texto.trim());
  return n <= 0xffffffff ? n : null;
}

/** Semilla sorteada en el navegador (el motor solo recibe el número ya elegido). */
export function sortearSemilla(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

/** Etapa 3: pequeño por defecto; `?tamano=mediano` sigue funcionando. */
export function tamanoDeUrl(params: URLSearchParams): TamanoMapa {
  return params.get('tamano') === 'mediano' ? 'mediano' : 'pequeno';
}

/** Orden en que se muestran los pueblos al elegir (los que no estén aquí van después, por nombre). */
const ORDEN_PUEBLOS: readonly IdPueblo[] = ['tarqa', 'aveli', 'kauri'];

/** Pueblos que se pueden elegir: todos menos los de prueba (soloPruebas, como "plantilla"). */
export function pueblosElegibles(): SoloLectura<DefPueblo>[] {
  const lugar = (id: string): number => {
    const k = ORDEN_PUEBLOS.indexOf(id);
    return k === -1 ? ORDEN_PUEBLOS.length : k;
  };
  return Object.values(datos.pueblos)
    .filter((p) => p.soloPruebas !== true)
    .sort((a, b) => lugar(a.id) - lugar(b.id) || a.nombre.localeCompare(b.nombre));
}

/** `?pueblo=tarqa|aveli|kauri` si es un pueblo elegible; si no (o no viene), null. */
export function puebloDeUrl(params: URLSearchParams): IdPueblo | null {
  const id = params.get('pueblo')?.trim().toLowerCase() ?? '';
  return pueblosElegibles().some((p) => p.id === id) ? id : null;
}

/** Lo que se elige al empezar (pantalla de inicio o dirección). */
export interface Eleccion {
  pueblo: IdPueblo;
  tamano: TamanoMapa;
  /** Entre reglasPorTamano[tamano].rivalesMinimo y .rivales. */
  rivales: number;
  dificultad: Dificultad;
}

/** Rango de rivales que ofrece la UI para un tamaño (P5-1). */
export function rangoRivales(tamano: TamanoMapa): { min: number; max: number } {
  const r = datos.reglasPorTamano[tamano];
  return { min: Math.min(r.rivalesMinimo, r.rivales), max: r.rivales };
}

/** `?rivales=N` si cabe en el rango del tamaño; si no, el máximo (por defecto). */
export function rivalesDeUrl(params: URLSearchParams, tamano: TamanoMapa): number {
  const { min, max } = rangoRivales(tamano);
  const n = Number(params.get('rivales'));
  return params.has('rivales') && Number.isInteger(n) && n >= min && n <= max ? n : max;
}

/** `?dificultad=facil|normal|dificil`; por defecto Normal (A). */
export function dificultadDeUrl(params: URLSearchParams): Dificultad {
  const d = params.get('dificultad');
  return d === 'facil' || d === 'dificil' ? d : 'normal';
}

/**
 * Generador chico (mulberry32) solo para sortear los pueblos de los rivales en la UI: sale de la
 * semilla, así la misma semilla da los mismos rivales. Nunca Math.random. (>>> 0 ≈ pasar a entero
 * sin signo de 32 bits; Math.imul = multiplicar como enteros de 32 bits, igual que en C.)
 */
function azarUi(semilla: number): () => number {
  let a = (semilla ^ 0x2f6b1d3) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pueblos de los rivales: primero los otros pueblos elegibles en orden sorteado; si hacen falta más,
 * se repiten (también sorteados). El motor les pone "del Norte" o color alterno al repetirse.
 */
export function pueblosRivales(semilla: number, mio: IdPueblo, cuantos: number): IdPueblo[] {
  const azar = azarUi(semilla);
  const barajar = (lista: IdPueblo[]): IdPueblo[] => {
    // Fisher-Yates (como random.shuffle de Python, pero con nuestro generador).
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [lista[i], lista[j]] = [lista[j]!, lista[i]!];
    }
    return lista;
  };
  const todos = pueblosElegibles().map((p) => p.id);
  const salida = barajar(todos.filter((id) => id !== mio));
  while (salida.length < cuantos && todos.length > 0) salida.push(...barajar([...todos]));
  return salida.slice(0, cuantos);
}

/** Config de la etapa 5: el humano primero, los rivales con personalidad null (la sortea el motor). */
export function configPartida(semilla: number, eleccion: Eleccion): ConfigPartida {
  const rivales = pueblosRivales(semilla, eleccion.pueblo, eleccion.rivales);
  return {
    semilla,
    tamano: eleccion.tamano,
    jugadores: [
      { pueblo: eleccion.pueblo, esHumano: true, personalidad: null },
      ...rivales.map((pueblo) => ({ pueblo, esHumano: false, personalidad: null })),
    ],
    dificultad: eleccion.dificultad,
    victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
    seguirTrasVictoria: true,
  };
}

/** Lo elegido según la dirección (para ?pueblo=, que salta la pantalla de inicio). */
export function eleccionDeUrl(params: URLSearchParams, pueblo: IdPueblo): Eleccion {
  const tamano = tamanoDeUrl(params);
  return { pueblo, tamano, rivales: rivalesDeUrl(params, tamano), dificultad: dificultadDeUrl(params) };
}

/** Crea la partida con lo elegido (semilla de ?semilla= o sorteada) y la guarda como la actual. */
export function nuevaPartida(params: URLSearchParams, eleccion: Eleccion, semillaForzada: number | null = null): SoloLectura<EstadoJuego> {
  const semilla = semillaForzada ?? semillaDeUrl(params) ?? sortearSemilla();
  estado = motor.crearPartida(configPartida(semilla, eleccion));
  for (const o of oyentes) o(estado, []);
  return estado;
}

/**
 * Etapa 6: entra una partida guardada (ya revisada por cargarPartida del motor) como la actual,
 * igual que entra la de crearPartida.
 */
export function cargar(guardada: SoloLectura<EstadoJuego>): SoloLectura<EstadoJuego> {
  estado = guardada;
  for (const o of oyentes) o(estado, []);
  return estado;
}

/** La partida actual o null si todavía no hay (para guardar al esconder la página). */
export function partidaSiHay(): SoloLectura<EstadoJuego> | null {
  return estado;
}

/** La partida actual, solo para leer. */
export function partidaActual(): SoloLectura<EstadoJuego> {
  if (estado === null) throw new Error('Todavía no hay partida.');
  return estado;
}

/**
 * Manda una acción al motor. Si la acepta, el estado nuevo REEMPLAZA al actual y se avisa a los
 * oyentes; si no, el estado queda igual y se devuelve el motivo para mostrarlo.
 */
export function enviar(accion: Accion): { ok: true; eventos: readonly Evento[] } | { ok: false; motivo: string } {
  const r = motor.aplicarAccion(partidaActual(), accion);
  if (!r.ok) return r;
  estado = r.estado;
  for (const o of oyentes) o(estado, r.eventos);
  return { ok: true, eventos: r.eventos };
}

/**
 * Por qué no se puede una acción, sin cambiar nada: aplicarAccion es puro y aquí el resultado
 * no se guarda. null = sí se puede.
 */
export function motivoRechazo(accion: Accion): string | null {
  const r = motor.aplicarAccion(partidaActual(), accion);
  return r.ok ? null : r.motivo;
}

/**
 * Turno rival (UI4): aplica una acción y reemplaza el estado SIN avisar a los oyentes (así no se
 * redibuja el mapa por cada acción que el jugador no ve). Después hay que llamar a `publicar`.
 */
export function aplicarCallado(accion: Accion): { ok: true; eventos: readonly Evento[] } | { ok: false; motivo: string } {
  const r = motor.aplicarAccion(partidaActual(), accion);
  if (!r.ok) return r;
  estado = r.estado;
  return { ok: true, eventos: r.eventos };
}

/** Avisa a los oyentes con el estado actual y los eventos juntados desde el último aviso. */
export function publicar(eventos: readonly Evento[]): void {
  const e = partidaActual();
  for (const o of oyentes) o(e, eventos);
}

export function alCambiar(o: Oyente): void {
  oyentes.push(o);
}
