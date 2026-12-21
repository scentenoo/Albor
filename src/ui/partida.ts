// El ÚNICO lugar de la UI que guarda la partida actual (regla del contrato).
// Nadie cambia campos del estado: se reemplaza entero por lo que devuelve el motor.
import { datos } from '../data/index.ts';
import { crearMotor } from '../engine/motor.ts';
import type { Accion, ConfigPartida, EstadoJuego, Evento, Motor, SoloLectura, TamanoMapa } from '../engine/types.ts';

export const motor: Motor = crearMotor(datos);

// `let` de módulo ≈ una variable global del módulo en Python. null hasta crear la partida.
let estado: EstadoJuego | null = null;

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

/** Config de la etapa 3: un solo jugador (humano, pueblo "plantilla"), victoria solo por puntos. */
export function configEtapa3(semilla: number, tamano: TamanoMapa): ConfigPartida {
  return {
    semilla,
    tamano,
    jugadores: [{ pueblo: 'plantilla', esHumano: true }],
    dificultad: 'facil',
    victoriasActivas: ['puntuacion'],
    seguirTrasVictoria: true,
  };
}

/** Crea la partida según la dirección (?semilla=, ?tamano=) y la guarda como la actual. */
export function nuevaPartida(params: URLSearchParams, semillaForzada: number | null = null): SoloLectura<EstadoJuego> {
  const semilla = semillaForzada ?? semillaDeUrl(params) ?? sortearSemilla();
  estado = motor.crearPartida(configEtapa3(semilla, tamanoDeUrl(params)));
  for (const o of oyentes) o(estado, []);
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

export function alCambiar(o: Oyente): void {
  oyentes.push(o);
}
