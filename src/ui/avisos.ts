// Avisos: uno a la vez, abajo, a la izquierda de los botones de turno (nunca encima de la tarjeta,
// que deja libre esa franja). Se van solos o al tocarlos; los que esperan van en fila.
import { el } from './dom.ts';
import type { TonoAviso } from './textos.ts';

export interface Avisos {
  /** Pone el aviso al final de la fila. */
  agregar(texto: string, tono?: TonoAviso): void;
  /** Muestra ya este aviso (p. ej. por qué no se pudo algo) y vacía la fila. */
  urgente(texto: string): void;
  limpiar(): void;
}

const DURACION_MS = 2600;
const DURACION_URGENTE_MS = 3400;

/** alCambiar: se llama al aparecer o irse un aviso (la tarjeta se vuelve a colocar). */
export function crearAvisos(raiz: HTMLElement, alCambiar: () => void = () => {}): Avisos {
  const caja = el('div', 'aviso');
  caja.setAttribute('role', 'status'); // los lectores de pantalla lo leen al cambiar
  caja.hidden = true;
  raiz.append(caja);

  const fila: { texto: string; tono: TonoAviso }[] = [];
  let reloj: number | null = null;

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
    mostrar(a.texto, a.tono, DURACION_MS);
  }

  function mostrar(texto: string, tono: TonoAviso, ms: number): void {
    caja.textContent = texto;
    caja.className = `aviso aviso-${tono}`;
    caja.hidden = false;
    ajustarLado();
    alCambiar();
    reloj = window.setTimeout(siguiente, ms);
  }

  caja.addEventListener('click', (e) => {
    e.stopPropagation();
    siguiente();
  });

  return {
    agregar(texto, tono = 'info') {
      fila.push({ texto, tono });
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
