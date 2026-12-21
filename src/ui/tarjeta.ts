// Tarjeta: caja HTML pequeña sobre el canvas, junto a lo que se tocó. Se cierra con la × o al
// tocar fuera (eso lo decide quien la usa). El contenido lo arma contenidos.ts.
import { el } from './dom.ts';

export interface Tarjeta {
  /** Reemplaza el contenido y la muestra. */
  mostrar(nodos: readonly Node[]): void;
  cerrar(): void;
  abierta(): boolean;
  /** Coloca la tarjeta al lado del punto (x, y) en píxeles, sin salirse de la zona segura. */
  colocar(x: number, y: number): void;
}

export function crearTarjeta(raiz: HTMLElement, alCerrar: () => void, clase = ''): Tarjeta {
  const caja = el('div', `tarjeta ${clase}`.trim());
  caja.setAttribute('role', 'dialog');
  caja.hidden = true;
  const cerrarBtn = el('button', 'tarjeta-cerrar', '\u00d7'); // ×
  cerrarBtn.type = 'button';
  cerrarBtn.setAttribute('aria-label', 'Cerrar');
  const cuerpo = el('div', 'tarjeta-cuerpo');
  caja.append(cerrarBtn, cuerpo);
  // Una sola caja invisible con la zona segura para todas las tarjetas.
  let zonaSegura = raiz.querySelector<HTMLElement>('.zona-segura');
  if (zonaSegura === null) {
    zonaSegura = el('div', 'zona-segura');
    zonaSegura.setAttribute('aria-hidden', 'true');
    raiz.append(zonaSegura);
  }
  const zona = zonaSegura;
  raiz.append(caja);

  cerrarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cerrar();
  });

  function cerrar(): void {
    if (caja.hidden) return;
    caja.hidden = true;
    alCerrar();
  }

  function mostrar(nodos: readonly Node[]): void {
    const desplazado = caja.hidden ? 0 : caja.scrollTop; // al refrescar, no salta arriba
    cuerpo.replaceChildren(...nodos);
    caja.hidden = false;
    caja.scrollTop = desplazado;
  }

  function colocar(x: number, y: number): void {
    if (caja.hidden) return;
    const margen = 12;
    // Zona segura del iPad medida con una caja invisible que usa env(safe-area-inset-*) en CSS.
    const seguro = zona.getBoundingClientRect();
    const izq = seguro.left + margen;
    const der = seguro.right - margen;
    const arr = seguro.top + 52 + margen; // deja libre la línea de recursos de arriba
    // Nunca tapa la franja de abajo: los botones de turno ni el aviso (que va a su izquierda).
    let aba = seguro.bottom - margen;
    for (const sel of ['.zona-turno', '.aviso']) {
      const otro = raiz.querySelector<HTMLElement>(sel);
      if (otro === null || otro.hidden) continue;
      const r = otro.getBoundingClientRect();
      if (r.height > 0) aba = Math.min(aba, r.top - margen);
    }
    // Alto máximo = el espacio libre; si el contenido es más largo, la tarjeta se desplaza con el dedo.
    caja.style.maxHeight = `${Math.max(120, Math.floor(aba - arr))}px`;
    const w = caja.offsetWidth;
    const h = caja.offsetHeight;
    // Preferencia: a la derecha de la casilla; si no cabe, a la izquierda.
    let left = x + 40;
    if (left + w > der) left = x - 40 - w;
    left = Math.min(Math.max(left, izq), Math.max(izq, der - w));
    let top = y - h / 2;
    top = Math.min(Math.max(top, arr), Math.max(arr, aba - h));
    caja.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  return { mostrar, cerrar, abierta: () => !caja.hidden, colocar };
}
