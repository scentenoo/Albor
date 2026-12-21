// Pantalla de inicio (P4-7): tres tarjetas grandes, una por pueblo, con su color, emblema, ventaja
// y cumbre. Tocar una empieza la partida con ese pueblo. `?pueblo=tarqa|aveli|kauri` la salta.
// Los pueblos de prueba (soloPruebas, como "plantilla") no aparecen.
import type { DatosJuego, DefPueblo, IdPueblo, SoloLectura, ViaVictoria } from '../engine/types.ts';
import { el } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { pueblosElegibles } from './partida.ts';
import { nombreUnidad } from './textos.ts';

/** A qué victoria empuja la cumbre, dicho para el jugador (Record: si la unión crece, tsc avisa). */
export const TEXTO_VIA: Record<ViaVictoria, string> = {
  dominio: 'empuja a la victoria por dominio',
  ciencia: 'empuja a la victoria por ciencia',
  puntuacion: 'suma puntos',
  economia: 'empuja a la economía',
  cultura: 'empuja a la cultura',
  diplomacia: 'empuja a la diplomacia',
};

export interface PantallaElegirPueblo {
  /** Muestra las tarjetas; al tocar una se cierra y llama a `alElegir` con el pueblo. */
  mostrar(alElegir: (pueblo: IdPueblo) => void): void;
  abierta(): boolean;
}

function tarjetaPueblo(datos: SoloLectura<DatosJuego>, p: SoloLectura<DefPueblo>, alTocar: () => void): HTMLButtonElement {
  const b = el('button', 'pueblo');
  b.type = 'button';
  // Variable CSS con el color del pueblo: la usan el borde, la franja y el botón (ver estilos.css).
  b.style.setProperty('--color-pueblo', p.color);
  const cabeza = el('div', 'pueblo-cabeza');
  const bioma = p.terrenosOrigen.map((t) => datos.terrenos[t]?.nombre ?? t).join(', ');
  const titulo = el('div', 'pueblo-titulo');
  titulo.append(el('div', 'pueblo-nombre', p.nombre), el('div', 'pueblo-bioma', bioma));
  cabeza.append(emblemaSvg(p.aspecto.emblema, p.color, 'emblema emblema-grande'), titulo);

  const cumbre = datos.tecnologias[p.cumbre];
  const via = cumbre?.empujaVictoria !== undefined ? ` (${TEXTO_VIA[cumbre.empujaVictoria]})` : '';
  const unicas = p.unidadesUnicas.map((u) => nombreUnidad(datos, u)).join(', ');

  const cuerpo = el('div', 'pueblo-cuerpo');
  const ventaja = el('div', 'pueblo-dato');
  ventaja.append(el('b', '', 'Ventaja: '), document.createTextNode(p.ventaja.descripcion));
  const cumbreDato = el('div', 'pueblo-dato pueblo-cumbre');
  cumbreDato.append(el('b', '', 'Cumbre: '), document.createTextNode(`${cumbre?.nombre ?? p.cumbre}${via}`));
  cuerpo.append(ventaja, cumbreDato);
  if (unicas !== '') {
    const u = el('div', 'pueblo-dato pueblo-unicas');
    u.append(el('b', '', 'Unidades propias: '), document.createTextNode(unicas));
    cuerpo.append(u);
  }
  b.append(cabeza, cuerpo, el('span', 'pueblo-jugar', `Jugar con ${p.nombre}`));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    alTocar();
  });
  return b;
}

export function crearPantallaElegirPueblo(raiz: HTMLElement, datos: SoloLectura<DatosJuego>): PantallaElegirPueblo {
  const fondo = el('div', 'pantalla pantalla-pueblos');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja pueblos-hoja');
  fondo.append(hoja);
  raiz.append(fondo);

  return {
    mostrar(alElegir) {
      const lista = el('div', 'pueblos-lista');
      for (const p of pueblosElegibles()) {
        lista.append(
          tarjetaPueblo(datos, p, () => {
            fondo.hidden = true;
            alElegir(p.id);
          }),
        );
      }
      hoja.replaceChildren(
        el('h1', 'pueblos-titulo', 'Albor'),
        el('div', 'pueblos-sub', 'Elige tu pueblo: cada uno tiene su propio árbol y su cumbre.'),
        lista,
      );
      fondo.hidden = false;
      hoja.scrollTop = 0;
    },
    abierta: () => !fondo.hidden,
  };
}
