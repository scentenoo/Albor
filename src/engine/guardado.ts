// Guardado de partidas, parte pura (etapa 6; docs/contratos.md → "Pulir y crónica", "Guardado").
// Cumple `ApiGuardado`: pasar el estado a texto y validarlo al volver. Sin DOM: quien usa localStorage
// es src/ui/guardado.ts. `cargarPartida` NUNCA lanza: todo problema vuelve como { ok: false, motivo }.
import { VERSION_FORMATO } from './partida.ts';
import { idsOrdenados, tiene, type Datos, type Estado } from './util.ts';
import type { ApiGuardado, EstadoJuego, ResultadoCarga } from './types.ts';

const DANADA = 'La partida guardada está dañada y no se puede abrir.';

/**
 * Todas las claves de EstadoJuego. `satisfies Record<keyof EstadoJuego, true>` hace que tsc avise si
 * EstadoJuego gana o pierde un campo y esta lista no se actualiza (ni más ni menos).
 */
const CLAVES_ESTADO = {
  versionFormato: true,
  versionDatos: true,
  config: true,
  semilla: true,
  rng: true,
  turno: true,
  limiteTurnos: true,
  tamano: true,
  ordenJugadores: true,
  jugadorActivo: true,
  jugadores: true,
  mundos: true,
  ciudades: true,
  unidades: true,
  contadores: true,
  diplomacia: true,
  cronica: true,
  victorias: true,
  final: true,
} as const satisfies Record<keyof EstadoJuego, true>;
const LISTA_CLAVES: readonly string[] = Object.keys(CLAVES_ESTADO);

/** Error interno para cortar la revisión en el primer problema (se atrapa siempre aquí adentro). */
class Rechazo extends Error {}

/** "Objeto plano" de JSON: ni null ni arreglo (≈ isinstance(x, dict) en Python). */
function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

export function serializar(estado: Estado): string {
  return JSON.stringify(estado);
}

export function cargarPartida(datos: Datos, texto: string): ResultadoCarga {
  try {
    return revisar(datos, texto);
  } catch {
    // Cualquier sorpresa (un campo con forma rara que la revisión no esperaba) = dañada. Nunca lanza.
    return { ok: false, motivo: DANADA };
  }
}

function revisar(datos: Datos, texto: string): ResultadoCarga {
  // 1. JSON válido y objeto plano.
  let x: unknown;
  try {
    x = JSON.parse(texto);
  } catch {
    return { ok: false, motivo: DANADA };
  }
  if (!esObjeto(x)) return { ok: false, motivo: DANADA };

  // 2 y 3. Versión del formato: entero, e igual a la de ahora (sin migraciones en el MVP).
  const version = x['versionFormato'];
  if (typeof version !== 'number' || !Number.isInteger(version)) return { ok: false, motivo: DANADA };
  if (version !== VERSION_FORMATO) {
    return {
      ok: false,
      motivo: `Esta partida es de otra versión del juego (formato ${version}; ahora es ${VERSION_FORMATO}) y no se puede abrir. Empieza una nueva.`,
    };
  }

  // 4. Forma mínima.
  if (!formaMinima(x)) return { ok: false, motivo: DANADA };
  // Desde aquí la forma de arriba está revisada; el resto se lee con cuidado (si algo raro lanza, el
  // try/catch de cargarPartida lo convierte en "dañada").
  const e = x as unknown as EstadoJuego;

  // 5. Ids de datos: el primero que falte.
  try {
    revisarIds(datos, e);
  } catch (err) {
    if (err instanceof Rechazo) return { ok: false, motivo: err.message };
    throw err;
  }

  // 6. Carga, con aviso si los datos del juego son otros.
  const aviso =
    e.versionDatos !== datos.version
      ? `Esta partida se guardó con otros datos del juego (${String(e.versionDatos)}); algunos números pueden haber cambiado.`
      : null;
  return { ok: true, estado: e, aviso };
}

function formaMinima(x: Record<string, unknown>): boolean {
  // Exactamente las claves de EstadoJuego.
  const claves = Object.keys(x);
  if (claves.length !== LISTA_CLAVES.length || !LISTA_CLAVES.every((k) => Object.hasOwn(x, k))) return false;

  const { ordenJugadores: orden, jugadores, jugadorActivo, mundos, cronica } = x;
  if (!Array.isArray(orden) || orden.length === 0 || !esObjeto(jugadores)) return false;
  if (!orden.every((id) => tiene(jugadores, id))) return false;
  if (typeof jugadorActivo !== 'string' || !orden.includes(jugadorActivo)) return false;

  if (!esObjeto(mundos) || Object.keys(mundos).length === 0) return false;
  for (const id of Object.keys(mundos)) {
    const m = mundos[id];
    if (!esObjeto(m)) return false;
    const { ancho, alto, casillas, niebla } = m;
    if (typeof ancho !== 'number' || typeof alto !== 'number' || !Array.isArray(casillas)) return false;
    if (casillas.length !== ancho * alto || !esObjeto(niebla)) return false;
    for (const j of orden as string[]) {
      const n = niebla[j];
      if (!Array.isArray(n) || n.length !== casillas.length) return false;
    }
  }

  return esObjeto(cronica) && Array.isArray(cronica['turnos']) && Array.isArray(cronica['hitos']);
}

/**
 * Lanza Rechazo con el mensaje del contrato en el primer id que no exista en `datos`. Orden: campos en
 * el orden del contrato; dentro de cada campo, jugadores por ordenJugadores, unidades y ciudades por
 * id numérico, mundos por id y casillas por índice.
 */
function revisarIds(datos: Datos, e: EstadoJuego): void {
  const falta = (id: unknown): never => {
    throw new Rechazo(`La partida guardada usa contenido que este juego ya no tiene (${String(id)}) y no se puede abrir.`);
  };
  // Un id que no es texto no es "contenido que ya no está": es un guardado dañado.
  const exigir = (registro: object, id: unknown): void => {
    if (typeof id !== 'string') throw new Error('id que no es texto');
    if (!tiene(registro, id)) falta(id);
  };
  const lista = (x: unknown): unknown[] => {
    if (!Array.isArray(x)) throw new Error('se esperaba un arreglo');
    return x;
  };
  const jugadores = e.ordenJugadores.map((id) => e.jugadores[id]!);
  if (!esObjeto(e.unidades) || !esObjeto(e.ciudades)) throw new Error('unidades o ciudades');
  const mundos = idsOrdenados(e.mundos).map((id) => e.mundos[id]!);

  for (const j of jugadores) {
    exigir(datos.pueblos, j.pueblo);
    if (j.personalidad !== null) exigir(datos.personalidades, j.personalidad);
  }
  for (const id of idsOrdenados(e.unidades)) exigir(datos.unidades, e.unidades[id]!.tipo);
  for (const m of mundos) for (const c of m.casillas) exigir(datos.terrenos, c.terreno);
  for (const m of mundos) {
    for (const c of m.casillas) {
      if (c.recurso !== null) exigir(datos.recursos, c.recurso);
      if (c.mejora !== null) exigir(datos.mejoras, c.mejora);
    }
  }
  for (const id of idsOrdenados(e.ciudades)) for (const ed of lista(e.ciudades[id]!.edificios)) exigir(datos.edificios, ed);
  for (const j of jugadores) for (const t of lista(j.tecnologiasConocidas)) exigir(datos.tecnologias, t);
  for (const j of jugadores) for (const t of lista(j.tecnologiasAparecidas)) exigir(datos.tecnologias, t);
  for (const j of jugadores) for (const t of lista(j.inspiraciones)) exigir(datos.tecnologias, t);
  for (const j of jugadores) if (j.investigacionActual !== null) exigir(datos.tecnologias, j.investigacionActual);
}

// Revisión de tipos: el módulo cumple el contrato (si una firma cambia, tsc avisa aquí).
const _api: ApiGuardado = { serializar, cargarPartida };
void _api;
