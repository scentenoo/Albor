// Avisos: uno a la vez, abajo, a la izquierda de los botones de turno (nunca encima de la tarjeta,
// que deja libre esa franja). Se van solos o al tocarlos; los que esperan van en fila.
import { el } from './dom.ts';
import type { TonoAviso } from './textos.ts';

export interface Avisos {
  /** Pone el aviso al final de la fila. `alTocar` (opcional) se llama si el jugador lo toca. */
  agregar(texto: string, tono?: TonoAviso, alTocar?: () => void): void;
  /**
   * Etapa 5: aviso con botones (p. ej. "Aceptar" / "Rechazar" la paz). Va a la fila como los otros,
   * dura más y se cierra al tocar un botón o el texto.
   */
  preguntar(texto: string, tono: TonoAviso, botones: readonly BotonAviso[]): void;
  /** Muestra ya este aviso (p. ej. por qué no se pudo algo) y vacía la fila. */
  urgente(texto: string): void;
  limpiar(): void;
}

/** Botón de un aviso con pregunta. */
export interface BotonAviso {
  texto: string;
  alTocar: () => void;
  principal?: boolean;
}

const DURACION_MS = 2600;
/** Un aviso con botones espera más: hay que leerlo y decidir. */
const DURACION_PREGUNTA_MS = 9000;
const DURACION_URGENTE_MS = 3400;

/** alCambiar: se llama al aparecer o irse un aviso (la tarjeta se vuelve a colocar). */
export function crearAvisos(raiz: HTMLElement, alCambiar: () => void = () => {}): Avisos {
  const caja = el('div', 'aviso');
  caja.setAttribute('role', 'status'); // los lectores de pantalla lo leen al cambiar
  caja.hidden = true;
  raiz.append(caja);

  const fila: { texto: string; tono: TonoAviso; alTocar: (() => void) | null; botones: readonly BotonAviso[] }[] = [];
  let reloj: number | null = null;
  /** Qué hacer si se toca el aviso que está a la vista (p. ej. centrar la cámara). */
  let accionActual: (() => void) | null = null;

  /** El borde derecho del aviso queda justo a la izquierda de los botones de abajo. */
  function ajustarLado(): void {
    const botones = raiz.querySelector<HTMLElement>('.zona-turno');
    if (botones === null) return;
    const r = botones.getBoundingClientRect();
    if (r.width === 0) return;
    caja.style.right = `${Math.round(window.innerWidth - r.left + 12)}px`;
  }
  window.addEventListener('resize', () => {
    if (!caja.hidden) ajustarLado();
  });

  function siguiente(): void {
    if (reloj !== null) window.clearTimeout(reloj);
    reloj = null;
    const a = fila.shift(); // shift ≈ pop(0) de Python
    if (a === undefined) {
      caja.hidden = true;
      alCambiar();
      return;
    }
    // Los que llevan a un lugar se quedan un poco más: da tiempo a tocarlos.
    const ms = a.botones.length > 0 ? DURACION_PREGUNTA_MS : a.alTocar !== null ? DURACION_URGENTE_MS : DURACION_MS;
    mostrar(a.texto, a.tono, ms, a.alTocar, a.botones);
  }

  function mostrar(texto: string, tono: TonoAviso, ms: number, alTocar: (() => void) | null = null, botones: readonly BotonAviso[] = []): void {
    accionActual = alTocar;
    caja.textContent = texto;
    if (botones.length > 0) {
      const fila = el('div', 'aviso-botones');
      for (const b of botones) {
        const boton = el('button', `boton${b.principal === true ? ' boton-principal' : ''}`);
        boton.type = 'button';
        boton.append(el('span', 'boton-texto', b.texto));
        boton.addEventListener('click', (e) => {
          e.stopPropagation(); // no llega al click de la caja (que solo pasa al siguiente)
          siguiente();
          b.alTocar();
        });
        fila.append(boton);
      }
      caja.append(fila);
    }
    caja.className = `aviso aviso-${tono}${alTocar !== null ? ' aviso-tocable' : ''}${botones.length > 0 ? ' aviso-pregunta' : ''}`;
    caja.hidden = false;
    ajustarLado();
    alCambiar();
    reloj = window.setTimeout(siguiente, ms);
  }

  caja.addEventListener('click', (e) => {
    e.stopPropagation();
    const accion = accionActual;
    siguiente();
    if (accion !== null) accion();
  });

  return {
    agregar(texto, tono = 'info', alTocar) {
      fila.push({ texto, tono, alTocar: alTocar ?? null, botones: [] });
      if (reloj === null) siguiente();
    },
    preguntar(texto, tono, botones) {
      fila.push({ texto, tono, alTocar: null, botones });
      if (reloj === null) siguiente();
    },
    urgente(texto) {
      fila.length = 0;
      if (reloj !== null) window.clearTimeout(reloj);
      mostrar(texto, 'malo', DURACION_URGENTE_MS);
    },
    limpiar() {
      fila.length = 0;
      if (reloj !== null) window.clearTimeout(reloj);
      reloj = null;
      caja.hidden = true;
      alCambiar();
    },
  };
}
