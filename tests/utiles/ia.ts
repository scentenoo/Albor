// Utilidades de la etapa 5 para probar la IA (src/engine/ai): partidas solo de IA como las del
// simulador, y un bucle que juega turno a turno. No termina en .test.ts: Vitest no lo corre solo.
import type { ConfigPartida, Dificultad, EstadoJuego, SoloLectura, TamanoMapa } from '../../src/engine/types.ts';
import { PUEBLOS_REALES } from './partidas.ts';

/**
 * Config con `n` jugadores, todos IA (personalidad null: la sortea el motor), pueblos reales en
 * rueda desde `semilla` (se repiten en mediano), las 3 victorias y seguirTrasVictoria false (como el sim).
 */
export function configIA(semilla: number, tamano: TamanoMapa, n: number, dificultad: Dificultad = 'dificil'): ConfigPartida {
  return {
    semilla,
    tamano,
    jugadores: Array.from({ length: n }, (_, k) => ({
      pueblo: PUEBLOS_REALES[(semilla + k) % PUEBLOS_REALES.length]!,
      esHumano: false,
      personalidad: null,
    })),
    dificultad,
    victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
    seguirTrasVictoria: false,
  };
}

/** Tope de turnos de jugador para no quedar en un bucle si algo falla: límite × jugadores + margen. */
export function topeTurnos(e: SoloLectura<EstadoJuego>): number {
  return e.limiteTurnos * e.ordenJugadores.length + 10;
}
