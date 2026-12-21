// Emblema del pueblo dibujado con SVG (formas simples, sin archivos de arte): montaña, ola u hoja.
// Es el mismo dibujo que lleva la bandera en el mapa 3D (src/render/piezas.ts), visto de frente.
import { el } from './dom.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Trazos de cada emblema en una caja de 0..100 (formas planas, como la maqueta). */
const TRAZOS: Record<string, string[]> = {
  // Dos picos, el grande con nieve.
  montana: ['M8 84 L40 26 L58 58 L68 42 L92 84 Z', 'M40 26 L50 44 L44 41 L38 48 L32 40 Z'],
  // Una ola que se enrosca y una línea de mar debajo.
  ola: ['M6 66 C20 66 24 36 48 30 C70 25 84 40 80 56 C76 68 60 66 60 56 C60 50 66 48 70 52 C68 40 48 38 40 52 C34 62 30 70 6 74 Z', 'M6 84 L94 84 L94 90 L6 90 Z'],
  // Hoja en punta con su nervio.
  hoja: ['M14 86 C12 46 40 14 88 12 C86 58 58 86 14 86 Z', 'M20 80 L74 26 L76 28 L22 82 Z'],
};

/**
 * Emblema en un círculo del color del pueblo. `emblema` desconocido u omitido = círculo liso.
 * createElementNS ≈ crear la etiqueta en el "espacio de nombres" de SVG (si no, el navegador no la dibuja).
 */
export function emblemaSvg(emblema: string | undefined, color: string, clase = 'emblema'): HTMLElement {
  const caja = el('span', clase);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  const fondo = document.createElementNS(SVG, 'circle');
  fondo.setAttribute('cx', '50');
  fondo.setAttribute('cy', '50');
  fondo.setAttribute('r', '48');
  fondo.setAttribute('fill', color);
  svg.append(fondo);
  const trazos = emblema !== undefined ? TRAZOS[emblema] : undefined;
  for (const [k, d] of (trazos ?? []).entries()) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    // Dentro del círculo, achicado para que no toque el borde.
    p.setAttribute('transform', 'translate(18 18) scale(0.64)');
    p.setAttribute('fill', k === 0 ? '#fff6e6' : 'rgba(42, 29, 23, 0.55)');
    svg.append(p);
  }
  caja.append(svg);
  return caja;
}
