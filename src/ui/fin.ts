// Pantalla del final (al llegar al límite de turnos): puntos y un botón para empezar otra.
import type { EstadoJuego, IdJugador, Motor, SoloLectura } from '../engine/types.ts';
import { boton, el, fila } from './dom.ts';

export interface PantallaFin {
  mostrar(estado: SoloLectura<EstadoJuego>, yo: IdJugador): void;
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

  return {
    mostrar(estado, yo) {
      const final = estado.final;
      const j = estado.jugadores[yo];
      const puntos = motor.puntos(estado, yo);
      const ultimo = estado.cronica.turnos[estado.cronica.turnos.length - 1]?.porJugador[yo];
      const gane = final.estado !== 'en-curso' && final.ganador === yo;
      const nodos: Node[] = [
        el('h2', 'pantalla-titulo', 'Fin de la partida'),
        el('div', 'fin-puntos', `${puntos} puntos`),
        el('div', 'pantalla-nota', gane ? `${j?.nombre ?? 'Tu pueblo'} llegó al turno ${estado.limiteTurnos}.` : 'La partida terminó.'),
      ];
      if (ultimo !== undefined) {
        nodos.push(
          fila('Población', String(ultimo.poblacion)),
          fila('Ciudades', String(ultimo.ciudades)),
          fila('Tecnologías', String(ultimo.tecnologias)),
          fila('Territorio', `${ultimo.territorio} casillas`),
          fila('Oro en el tesoro', String(ultimo.tesoro)),
        );
      }
      nodos.push(fila('Semilla del mapa', String(estado.semilla)));
      const botones = el('div', 'botones-fila');
      botones.append(boton('Ver el mapa', null, true, cerrar), boton('Nueva partida', null, true, alNuevaPartida, 'boton-principal'));
      nodos.push(botones);
      hoja.replaceChildren(...nodos);
      fondo.hidden = false;
    },
    cerrar,
    abierta: () => !fondo.hidden,
  };
}
