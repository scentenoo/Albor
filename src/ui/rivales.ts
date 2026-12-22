// Textos de los rivales (etapa 5): nombre del líder, frases de su personalidad, estado diplomático
// y nombres de las vías de victoria. Todo es de solo lectura: sale de los datos y del estado.
import { relacion, turnosDeTregua } from '../engine/diplomacia.ts';
import type { DatosJuego, EstadoJuego, FrasesPersonalidad, IdJugador, SoloLectura, ViaVictoria } from '../engine/types.ts';

type Datos = SoloLectura<DatosJuego>;
type Estado = SoloLectura<EstadoJuego>;

/** Nombre de cada vía dicho para el jugador (Record: si la unión crece, tsc avisa). */
export const NOMBRE_VIA: Record<ViaVictoria, string> = {
  dominio: 'Dominio',
  ciencia: 'Ciencia',
  puntuacion: 'Puntuación',
  economia: 'Economía',
  cultura: 'Cultura',
  diplomacia: 'Diplomacia',
};

export function nombreJugador(estado: Estado, id: IdJugador | null): string {
  if (id === null) return 'Un pueblo';
  return estado.jugadores[id]?.nombre ?? 'Un pueblo';
}

/** Líder del pueblo del jugador ({ nombre, titulo }); sin líder en los datos, el nombre del jugador. */
export function liderDe(datos: Datos, estado: Estado, id: IdJugador): { nombre: string; titulo: string } {
  const j = estado.jugadores[id];
  const lider = j === undefined ? undefined : datos.pueblos[j.pueblo]?.lider;
  return lider ?? { nombre: j?.nombre ?? 'El líder', titulo: '' };
}

/**
 * Frase del líder `quien` (de su personalidad) con las marcas reemplazadas: {lider} = su líder,
 * {pueblo} = su nombre, {otro} = el nombre de `otro`. null si no tiene personalidad (humano).
 */
export function frase(datos: Datos, estado: Estado, quien: IdJugador, clave: keyof FrasesPersonalidad, otro: IdJugador): string | null {
  const p = estado.jugadores[quien]?.personalidad;
  const texto = p === null || p === undefined ? undefined : datos.personalidades[p]?.frases[clave];
  if (texto === undefined) return null;
  return texto
    .replaceAll('{lider}', liderDe(datos, estado, quien).nombre)
    .replaceAll('{pueblo}', nombreJugador(estado, quien))
    .replaceAll('{otro}', nombreJugador(estado, otro));
}

/** "«frase»" para pegar al final de un aviso, o "" si no hay frase. */
export function entreComillas(f: string | null): string {
  return f === null ? '' : `: «${f}»`;
}

/**
 * Qué frase de aceptar la paz corresponde (contrato, "Frases"): con la regla de P5-7 y lo que se ve,
 * "cansancio" si la guerra duró `turnosParaAceptarPaz` o más; si no, "va perdiendo".
 */
export function claveAceptaPaz(datos: Datos, estadoAntes: Estado, quien: IdJugador, otro: IdJugador): 'aceptaPazPerdiendo' | 'aceptaPazCansancio' {
  const r = relacion(estadoAntes, quien, otro);
  const p = estadoAntes.jugadores[quien]?.personalidad;
  const def = p === null || p === undefined ? undefined : datos.personalidades[p];
  if (r === null || def === undefined || r.estado !== 'guerra') return 'aceptaPazPerdiendo';
  return estadoAntes.turno - r.desdeTurno >= def.guerra.turnosParaAceptarPaz ? 'aceptaPazCansancio' : 'aceptaPazPerdiendo';
}

/** Estado de la relación dicho corto: "En paz", "En guerra desde el turno 12", "Tregua: 3 turnos más". */
export function textoRelacion(datos: Datos, estado: Estado, yo: IdJugador, otro: IdJugador): { texto: string; clase: 'paz' | 'guerra' | 'tregua' } {
  const r = relacion(estado, yo, otro);
  if (r === null) return { texto: 'Sin trato', clase: 'paz' };
  switch (r.estado) {
    case 'guerra':
      return { texto: `En guerra desde el turno ${r.desdeTurno}`, clase: 'guerra' };
    case 'tregua': {
      const n = turnosDeTregua(datos, estado, yo, otro);
      return { texto: `Tregua: ${n} ${n === 1 ? 'turno' : 'turnos'} más sin guerra`, clase: 'tregua' };
    }
    case 'paz':
    case 'alianza': // reservada (no se usa en el MVP)
      return { texto: 'En paz', clase: 'paz' };
  }
}
