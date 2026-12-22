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
  // Etapa 5: emblemas de las personalidades de la IA (DefPersonalidad.emblema), para la diplomacia.
  // Lanza Firme: punta en hoja, asta y guarda cruzada.
  lanza: ['M50 2 L68 32 L56 40 L56 96 L44 96 L44 40 L32 32 Z', 'M28 42 L72 42 L72 51 L28 51 Z'],
  // Piedra Paciente: un pilar con capitel y basa, y dos estrías.
  pilar: [
    'M22 12 L78 12 L78 23 L66 23 L66 77 L78 77 L78 90 L22 90 L22 77 L34 77 L34 23 L22 23 Z',
    'M42 28 L46 28 L46 72 L42 72 Z M54 28 L58 28 L58 72 L54 72 Z',
  ],
  // Viento Curioso: rosa de los vientos de cuatro puntas, con puntas diagonales cortas y el centro.
  'rosa-de-vientos': [
    'M50 2 L58 42 L98 50 L58 58 L50 98 L42 58 L2 50 L42 42 Z M74 26 L56 50 L50 44 Z M74 74 L50 56 L56 50 Z M26 74 L44 50 L50 56 Z M26 26 L50 44 L44 50 Z',
    'M50 41 A9 9 0 1 1 49.99 41 Z',
  ],
};

/** Color de fondo de los emblemas de personalidad (no son de un pueblo: tono de cuero neutro). */
export const COLOR_EMBLEMA_PERSONALIDAD = '#6b5640';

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
