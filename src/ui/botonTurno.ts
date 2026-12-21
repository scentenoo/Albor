// Abajo a la derecha: el botón grande de terminar turno y, si quedan unidades que pueden
// actuar, uno más chico para ir a la siguiente. Avisa pero nunca impide terminar.
import { el, plural } from './dom.ts';

export interface BotonTurno {
  /** pendientes = unidades propias que aún pueden moverse, atacar o fundar. */
  actualizar(pendientes: number, activo: boolean, terminada: boolean): void;
}

export function crearBotonTurno(raiz: HTMLElement, alTerminar: () => void, alSiguiente: () => void): BotonTurno {
  const zona = el('div', 'zona-turno');
  const siguiente = el('button', 'boton-siguiente');
  siguiente.type = 'button';
  const terminar = el('button', 'boton-turno');
  terminar.type = 'button';
  const texto = el('span', 'boton-turno-texto', 'Terminar turno');
  const detalle = el('span', 'boton-turno-detalle');
  terminar.append(texto, detalle);
  zona.append(siguiente, terminar);
  raiz.append(zona);

  let terminada = false;
  terminar.addEventListener('click', (e) => {
    e.stopPropagation();
    alTerminar();
  });
  siguiente.addEventListener('click', (e) => {
    e.stopPropagation();
    alSiguiente();
  });

  return {
    actualizar(pendientes, activo, fin) {
      terminada = fin;
      texto.textContent = terminada ? 'Ver resultado' : 'Terminar turno';
      detalle.textContent = !terminada && pendientes > 0 ? `${plural(pendientes, 'unidad puede', 'unidades pueden')} actuar` : '';
      terminar.classList.toggle('boton-turno-pendiente', !terminada && pendientes > 0);
      terminar.disabled = !activo && !terminada;
      siguiente.hidden = terminada || pendientes === 0;
      siguiente.textContent = 'Siguiente unidad';
    },
  };
}
