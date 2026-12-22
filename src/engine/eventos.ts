// Quién se entera de cada evento (docs/contratos.md → "Eventos públicos y avisos"). Cumple `ApiEventos`.
// Solo lee: lo usan la UI (avisos, reproducción del turno rival, resumen) y las pruebas.
import { nivelNiebla } from './niebla.ts';
import { tiene, type Datos, type Estado } from './util.ts';
import type { Evento, IdJugador, SoloLectura, TipoEvento } from './types.ts';

/** 1. Públicos: los ve todo el mundo, conozca o no a los pueblos (son noticias del mundo). */
const PUBLICOS: readonly TipoEvento[] = [
  'guerra-declarada',
  'paz-firmada',
  'tregua-terminada',
  'victoria',
  'partida-terminada',
  'cerca-de-ganar',
  'jugador-eliminado',
];

export function eventoVisiblePara(datos: Datos, estado: Estado, ev: SoloLectura<Evento>, yo: IdJugador): boolean {
  // 1. Públicos (y la cumbre terminada).
  if (PUBLICOS.includes(ev.tipo)) return true;
  if (ev.tipo === 'tecnologia-completada' && tiene(datos.tecnologias, ev.tecnologia) && datos.tecnologias[ev.tecnologia]!.esCumbre === true) {
    return true;
  }
  // 2. Personales (sin mirar niebla). Dentro de cada `if` TypeScript ya sabe qué campos tiene `ev`.
  if (ev.jugador === yo) return true;
  if (ev.tipo === 'guerra-avisada' && ev.contra === yo) return true;
  if (ev.tipo === 'paz-propuesta' && ev.a === yo) return true;
  // Quien avisa o propone también ve lo suyo (contratos, (I)).
  if ((ev.tipo === 'guerra-avisada' || ev.tipo === 'paz-propuesta') && ev.por === yo) return true;
  if (ev.tipo === 'paz-rechazada' && ev.a === yo) return true;
  if (ev.tipo === 'ciudad-capturada' && ev.deJugador === yo) return true; // "ciudad perdida"
  // 3. A la vista: el lugar (o, para unidad-movida, alguna casilla del camino) con niebla 2 para `yo`.
  if (ev.lugar !== null) {
    const mundo = ev.lugar.mundo;
    if (ev.tipo === 'unidad-movida') {
      if (ev.camino.some((h) => nivelNiebla(estado, yo, { mundo, hex: h }) === 2)) return true;
    }
    if (nivelNiebla(estado, yo, ev.lugar) === 2) return true;
  }
  // 4. Si no, no se entera.
  return false;
}
