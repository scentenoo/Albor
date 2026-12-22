// Azar LOCAL de la IA (contrato, comentario de ApiIA en types.ts): un mulberry32 propio del turno,
// sembrado con semillaIA. No toca estado.rng, así lo que decide la IA no cambia el mapa ni el
// combate, y la misma partida da las mismas decisiones en Node y en Safari.
import { aleatorio } from '../aleatorio.ts';
import type { EstadoAleatorio, EstadoJuego, IdJugador, SoloLectura } from '../types.ts';

/** semillaIA = (rng ^ imul(n + 1, 0x9e3779b1) ^ imul(turno, 0x85ebca6b)) >>> 0 (n = índice en ordenJugadores). */
export function semillaIA(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): EstadoAleatorio {
  const n = estado.ordenJugadores.indexOf(jugador);
  // Math.imul = multiplicación de enteros de 32 bits (como en C); `>>> 0` la deja sin signo.
  return (estado.rng ^ Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(estado.turno, 0x85ebca6b)) >>> 0;
}

/**
 * Generador con estado propio (≈ un random.Random(semilla) de Python, pero hecho a mano para que
 * sea igual en todos los navegadores). Solo vive mientras se decide un turno.
 */
export class AzarLocal {
  private rng: EstadoAleatorio;
  constructor(semilla: EstadoAleatorio) {
    this.rng = semilla >>> 0;
  }
  /** Número en [0, 1). */
  siguiente(): number {
    const s = aleatorio(this.rng);
    this.rng = s.rng;
    return s.valor;
  }
}
