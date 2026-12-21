// Quién mira la pantalla: el primero de `ordenJugadores` con esHumano (regla del contrato).
// Su niebla decide qué se dibuja y qué dice la tarjeta.
import type { EstadoJuego, Jugador, SoloLectura } from '../engine/types.ts';

export function jugadorPantalla(estado: SoloLectura<EstadoJuego>): SoloLectura<Jugador> {
  for (const id of estado.ordenJugadores) {
    const j = estado.jugadores[id];
    if (j !== undefined && j.esHumano) return j;
  }
  throw new Error('La partida no tiene jugador humano: no sé desde qué ojos dibujar el mapa.');
}
