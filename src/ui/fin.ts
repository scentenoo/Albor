// Final de la partida y anuncio de victoria (etapa 5, P5-9).
// - Anuncio grande al primer 'victoria': "Kauri ganó por Ciencia" (o "¡Ganaste…!") con "Ver final"
//   y "Seguir jugando" (se sigue hasta el límite; otras vías cuentan como medallas).
// - "Ver final" (o el límite de turnos): puntos de todos, quién ganó y por qué vía, y las medallas.
//   Etapa 6: ganador, tabla, gráficas de la crónica (src/ui/cronica.ts), semilla y botones.
//   Mientras la partida sigue, la gráfica muestra solo a ti y a tus conocidos. Mirar el final no cambia el estado.
import type { EstadoJuego, IdJugador, Motor, SoloLectura, VictoriaLograda } from '../engine/types.ts';
import { crearGraficaCronica } from './cronica.ts';
import { boton, el, fila } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { NOMBRE_VIA, nombreJugador } from './rivales.ts';

export interface PantallaFin {
  mostrar(estado: SoloLectura<EstadoJuego>, yo: IdJugador): void;
  /** Anuncio grande de la primera victoria (con la partida aún abierta si seguirTrasVictoria). */
  anunciar(estado: SoloLectura<EstadoJuego>, yo: IdJugador, victoria: SoloLectura<VictoriaLograda>): void;
  cerrar(): void;
  abierta(): boolean;
}

export function crearPantallaFin(raiz: HTMLElement, motor: Motor, alNuevaPartida: () => void): PantallaFin {
  const fondo = el('div', 'pantalla pantalla-fin');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja');
  fondo.append(hoja);
  raiz.append(fondo);

  function cerrar(): void {
    fondo.hidden = true;
  }

  function mostrar(estado: SoloLectura<EstadoJuego>, yo: IdJugador): void {
    const final = estado.final;
    const terminada = final.estado === 'terminada';
    const nodos: Node[] = [el('h2', 'pantalla-titulo', terminada ? 'Fin de la partida' : 'Así va la partida')];
    if (final.estado !== 'en-curso') {
      const gane = final.ganador === yo;
      const quien = gane ? 'Ganaste' : `Ganó ${nombreJugador(estado, final.ganador)}`;
      nodos.push(el('div', `fin-ganador${gane ? ' fin-gane' : ''}`, `${quien} por ${NOMBRE_VIA[final.via]} (turno ${final.turno})`));
    }
    // Todos los pueblos, de más a menos puntos, con sus medallas (vías logradas).
    const filas = estado.ordenJugadores
      .map((id) => ({ id, j: estado.jugadores[id], puntos: motor.puntos(estado, id) }))
      .filter((x) => x.j !== undefined)
      .sort((a, b) => b.puntos - a.puntos);
    const tabla = el('div', 'fin-tabla');
    for (const { id, j, puntos } of filas) {
      if (j === undefined) continue;
      const f = el('div', `fin-fila${id === yo ? ' fin-fila-mia' : ''}`);
      const medallas = estado.victorias.filter((v) => v.jugador === id).map((v) => NOMBRE_VIA[v.via]);
      const nombre = el('span', 'fin-nombre', id === yo ? `${j.nombre} (tú)` : j.nombre);
      if (j.eliminado) nombre.append(el('span', 'progreso-marca progreso-fuera', 'fuera'));
      f.append(
        emblemaSvg(motor.datos.pueblos[j.pueblo]?.aspecto.emblema, j.color, 'emblema emblema-chico'),
        nombre,
        el('span', 'fin-medallas', medallas.length > 0 ? medallas.join(' · ') : ''),
        el('b', 'fin-puntos-fila', `${puntos} pts`),
      );
      tabla.append(f);
    }
    nodos.push(tabla);
    // 3. Gráfica de la crónica (una variable a la vez). La línea punteada del turno decisivo y
    //    la lista de momentos clave llegan cuando el motor tenga cronica.ts (siguiente ronda).
    nodos.push(el('h3', 'pantalla-seccion', 'Cómo fue la partida'), crearGraficaCronica(estado, yo));
    nodos.push(fila('Semilla del mapa', String(estado.semilla)));
    const botones = el('div', 'botones-fila');
    botones.append(boton(terminada ? 'Ver el mapa' : 'Seguir jugando', null, true, cerrar), boton('Nueva partida', null, true, alNuevaPartida, 'boton-principal'));
    nodos.push(botones);
    hoja.replaceChildren(...nodos);
    fondo.hidden = false;
    hoja.scrollTop = 0;
  }

  return {
    mostrar,
    anunciar(estado, yo, v) {
      const j = estado.jugadores[v.jugador];
      const gane = v.jugador === yo;
      const cabeza = el('div', 'anuncio-cabeza');
      if (j !== undefined) cabeza.append(emblemaSvg(motor.datos.pueblos[j.pueblo]?.aspecto.emblema, j.color, 'emblema emblema-grande'));
      cabeza.append(el('h2', 'pantalla-titulo anuncio-titulo', gane ? `¡Ganaste por ${NOMBRE_VIA[v.via]}!` : `${nombreJugador(estado, v.jugador)} ganó por ${NOMBRE_VIA[v.via]}`));
      const nota = estado.final.estado === 'terminada' ? 'La partida terminó.' : `Puedes seguir hasta el turno ${estado.limiteTurnos}: otra vía que logres cuenta como medalla.`;
      const botones = el('div', 'botones-fila');
      botones.append(
        boton('Ver final', null, true, () => mostrar(estado, yo)),
        boton(estado.final.estado === 'terminada' ? 'Ver el mapa' : 'Seguir jugando', null, true, cerrar, 'boton-principal'),
      );
      hoja.replaceChildren(cabeza, el('div', 'pantalla-nota', nota), botones);
      fondo.hidden = false;
    },
    cerrar,
    abierta: () => !fondo.hidden,
  };
}
