// Línea de arriba: oro, ciencia y cultura con lo que subieron el último turno, y el turno.
// Tocar la ciencia abre la investigación (una de las dos pantallas aparte). Etapa 5: al final van
// los puntos; tocarlos abre el panel "Camino a la victoria" (P5-10), con una marca si alguien está cerca.
import type { DatosJuego, Jugador, SoloLectura } from '../engine/types.ts';
import { el } from './dom.ts';

export interface LineaRecursos {
  /** `alerta` = algún pueblo conocido (o tú) está cerca de ganar: los puntos lo marcan. */
  actualizar(jugador: SoloLectura<Jugador>, turno: number, limite: number, puntos: number, alerta: boolean): void;
}

/** "+12", "0" o "−3" (lo que subió el último turno). */
function subida(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `\u2212${Math.abs(n)}`;
  return '+0';
}

export function crearLineaRecursos(raiz: HTMLElement, datos: SoloLectura<DatosJuego>, alTocarCiencia: () => void, alTocarPuntos: () => void): LineaRecursos {
  const linea = el('div', 'recursos');
  const oro = el('div', 'recurso recurso-oro');
  const ciencia = el('button', 'recurso recurso-ciencia');
  ciencia.type = 'button';
  ciencia.setAttribute('aria-label', 'Investigación');
  const cultura = el('div', 'recurso recurso-cultura');
  const turno = el('div', 'recurso recurso-turno');
  const puntos = el('button', 'recurso recurso-puntos');
  puntos.type = 'button';
  puntos.setAttribute('aria-label', 'Camino a la victoria');
  linea.append(oro, ciencia, cultura, turno, puntos);
  puntos.addEventListener('click', (e) => {
    e.stopPropagation();
    alTocarPuntos();
  });
  raiz.append(linea);

  ciencia.addEventListener('click', (e) => {
    e.stopPropagation();
    alTocarCiencia();
  });

  /** Rellena un recurso: punto de color, valor grande y la subida chica. */
  function poner(caja: HTMLElement, nombre: string, valor: string, mas: string | null): void {
    caja.replaceChildren(el('span', 'recurso-punto'), el('span', 'recurso-nombre', nombre), el('b', 'recurso-valor', valor));
    if (mas !== null) caja.append(el('span', 'recurso-mas', mas));
  }

  return {
    actualizar(j, t, limite, pts, alerta) {
      poner(oro, 'Oro', String(j.oro), subida(j.ultimoIngreso.oro));
      const tec = j.investigacionActual === null ? undefined : datos.tecnologias[j.investigacionActual];
      const valor = tec === undefined ? String(j.progresoInvestigacion) : `${Math.min(j.progresoInvestigacion, tec.costo)}/${tec.costo}`;
      poner(ciencia, 'Ciencia', valor, subida(j.ultimoIngreso.ciencia));
      // Sin investigación elegida, la ciencia lo pide (sin bloquear nada).
      ciencia.classList.toggle('recurso-pide', j.investigacionActual === null);
      if (j.investigacionActual === null) ciencia.append(el('span', 'recurso-elige', 'elige'));
      poner(cultura, 'Cultura', String(j.cultura), subida(j.ultimoIngreso.cultura));
      turno.replaceChildren(el('span', 'recurso-nombre', 'Turno'), el('b', 'recurso-valor', `${t}/${limite}`));
      puntos.replaceChildren(el('span', 'recurso-punto'), el('span', 'recurso-nombre', 'Puntos'), el('b', 'recurso-valor', String(pts)));
      puntos.classList.toggle('recurso-alerta', alerta);
      if (alerta) puntos.append(el('span', 'recurso-elige', '¡ojo!'));
    },
  };
}
