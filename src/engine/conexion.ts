// Formato 5: mantener Ciudad.conectada igual a ciudadesConectadas (docs/contratos.md → "Conexión con
// la capital", "Cuándo"). Se llama después de CADA acción aceptada, antes de recalcular la niebla.
// Modifica la copia que hizo aplicarAccion (por eso recibe EstadoJuego, sin SoloLectura).
import { ciudadesConectadas } from './caminos.ts';
import { evento } from './comun.ts';
import { idsOrdenados, type Datos } from './util.ts';
import type { EstadoJuego, Evento } from './types.ts';

export function recalcularConexiones(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  for (const jugador of estado.ordenJugadores) {
    if (estado.jugadores[jugador]!.eliminado) continue;
    // Set ≈ set() de Python: preguntar "¿está?" sin recorrer la lista.
    const unidas = new Set(ciudadesConectadas(datos, estado, jugador));
    for (const id of idsOrdenados(estado.ciudades)) {
      const c = estado.ciudades[id]!;
      if (c.dueno !== jugador) continue;
      const ahora = unidas.has(id);
      if (c.conectada === ahora) continue; // eventos solo cuando cambia
      c.conectada = ahora;
      eventos.push(
        evento(estado, jugador, { mundo: c.mundo, hex: c.posicion }, { tipo: ahora ? 'ciudad-conectada' : 'ciudad-desconectada', ciudad: id }),
      );
    }
  }
}
