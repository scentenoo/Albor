// Final de la partida y anuncio de victoria (etapa 5, P5-9).
// - Anuncio grande al primer 'victoria': "Kauri ganó por Ciencia" (o "¡Ganaste…!") con "Ver final"
//   y "Seguir jugando" (se sigue hasta el límite; otras vías cuentan como medallas).
// - "Ver final" (o el límite de turnos): puntos de todos, quién ganó y por qué vía, y las medallas.
//   Etapa 6: ganador, tabla, gráficas de la crónica (src/ui/cronica.ts), semilla y botones.
//   Mientras la partida sigue, la gráfica muestra solo a ti y a tus conocidos. Mirar el final no cambia el estado.
//   Etapa 6 (ronda 2): frase de turnoDecisivo con su línea punteada en la gráfica y los momentos clave.
import type { EstadoJuego, IdJugador, Motor, SoloLectura, VictoriaLograda } from '../engine/types.ts';
import { momentosClave, turnoDecisivo } from '../engine/cronica.ts';
import { crearGraficaCronica } from './cronica.ts';
import { boton, el, fila } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { fraseDecisiva, listaMomentos } from './momentos.ts';
import { NOMBRE_VIA, nombreJugador } from './rivales.ts';

export interface PantallaFin {
  mostrar(estado: SoloLectura<EstadoJuego>, yo: IdJugador): void;
  /** Anuncio grande de la primera victoria (con la partida aún abierta si seguirTrasVictoria). */
  anunciar(estado: SoloLectura<EstadoJuego>, yo: IdJugador, victoria: SoloLectura<VictoriaLograda>): void;
  cerrar(): void;
  abierta(): boolean;
}

export interface OpcionesFin {
  /** Texto del botón que cierra (por defecto "Ver el mapa" / "Seguir jugando"). En el inicio: "Volver". */
  textoCerrar?: string;
  /** Clase extra del fondo (p. ej. 'pantalla-fin-inicio', que va encima de las tarjetas de pueblo). */
  clase?: string;
}

export function crearPantallaFin(raiz: HTMLElement, motor: Motor, alNuevaPartida: () => void, op: OpcionesFin = {}): PantallaFin {
  const fondo = el('div', `pantalla pantalla-fin${op.clase !== undefined ? ` ${op.clase}` : ''}`);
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
    // 1b. "Se decidió en el turno k" (turnoDecisivo del motor; null mientras nadie ganó).
    const decisivo = turnoDecisivo(estado);
    const frase = decisivo === null ? null : fraseDecisiva(estado, decisivo, yo);
    if (decisivo !== null && frase !== null) {
      const caja = el('div', 'fin-decisivo');
      caja.append(el('b', 'fin-decisivo-turno', `Se decidió en el turno ${decisivo.turno}`), el('span', 'fin-decisivo-frase', frase));
      nodos.push(caja);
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
    // 3. Gráfica de la crónica (una variable a la vez) con la línea punteada del turno decisivo.
    nodos.push(el('h3', 'pantalla-seccion', 'Cómo fue la partida'), crearGraficaCronica(estado, yo, { turnoMarcado: decisivo?.turno ?? null }));
    // 4. Momentos clave (a lo sumo 12; mientras la partida sigue, solo lo que pudiste saber).
    nodos.push(el('h3', 'pantalla-seccion', 'Momentos clave'), listaMomentos(motor.datos, estado, momentosClave(motor.datos, estado, yo, 12), yo));
    nodos.push(fila('Semilla del mapa', String(estado.semilla)));
    const botones = el('div', 'botones-fila');
    botones.append(boton(op.textoCerrar ?? (terminada ? 'Ver el mapa' : 'Seguir jugando'), null, true, cerrar), boton('Nueva partida', null, true, alNuevaPartida, 'boton-principal'));
    nodos.push(botones);
    hoja.replaceChildren(...nodos);
    fondo.classList.remove('fin-anuncio'); // la pantalla final es opaca; el anuncio deja ver el mapa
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
      fondo.classList.add('fin-anuncio');
      fondo.hidden = false;
    },
    cerrar,
    abierta: () => !fondo.hidden,
  };
}
