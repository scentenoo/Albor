// Tarjeta de casilla: HTML sobre el canvas, junto a la casilla tocada.
// Muestra solo lo que la niebla deja ver (tabla "Niebla" de docs/contratos.md).
import type { Casilla, CategoriaRecurso, DatosJuego, EstadoNiebla, SoloLectura } from '../engine/types.ts';

/** Record con todas las categorías: si la unión crece, tsc avisa aquí. */
const TEXTO_CATEGORIA: Record<CategoriaRecurso, string> = {
  basico: 'Básico',
  estrategico: 'Estratégico',
  lujo: 'Lujo',
  'natural-unico': 'Único',
};

export interface Tarjeta {
  /** Muestra la tarjeta de una casilla (niebla 1 o 2). */
  mostrar(casilla: SoloLectura<Casilla>, niebla: Exclude<EstadoNiebla, 0>): void;
  cerrar(): void;
  abierta(): boolean;
  /** Coloca la tarjeta al lado del punto (x, y) en píxeles, sin salirse de la zona segura. */
  colocar(x: number, y: number): void;
}

/** Crea un elemento con clase y texto (textContent: el texto nunca se interpreta como HTML). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function fila(etiqueta: string, valor: string): HTMLElement {
  const f = el('div', 'tarjeta-fila');
  f.append(el('span', 'tarjeta-etiqueta', etiqueta), el('span', 'tarjeta-valor', valor));
  return f;
}

/** "+25 %", "−10 %" (con signo menos tipográfico) o "0 %". */
function porcentaje(n: number): string {
  if (n > 0) return `+${n} %`;
  if (n < 0) return `\u2212${Math.abs(n)} %`;
  return '0 %';
}

export function crearTarjeta(raiz: HTMLElement, datos: SoloLectura<DatosJuego>, alCerrar: () => void): Tarjeta {
  const caja = el('div', 'tarjeta');
  caja.setAttribute('role', 'dialog');
  caja.hidden = true;
  const cerrarBtn = el('button', 'tarjeta-cerrar', '\u00d7'); // ×
  cerrarBtn.type = 'button';
  cerrarBtn.setAttribute('aria-label', 'Cerrar');
  const cuerpo = el('div', 'tarjeta-cuerpo');
  caja.append(cerrarBtn, cuerpo);
  const zonaSegura = el('div', 'zona-segura');
  zonaSegura.setAttribute('aria-hidden', 'true');
  raiz.append(zonaSegura, caja);

  // pointerup en vez de click: en Safari responde sin esperar y no deja pasar el toque al mapa.
  cerrarBtn.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    cerrar();
  });

  function cerrar(): void {
    if (caja.hidden) return;
    caja.hidden = true;
    alCerrar();
  }

  function mostrar(c: SoloLectura<Casilla>, niebla: 1 | 2): void {
    cuerpo.replaceChildren(); // vacía la tarjeta
    const t = datos.terrenos[c.terreno];
    cuerpo.append(el('h2', 'tarjeta-titulo', t?.nombre ?? c.terreno));
    if (niebla === 1) cuerpo.append(el('div', 'tarjeta-nota', 'Visto antes'));

    if (t !== undefined) {
      const r = t.rendimiento;
      const rend = el('div', 'tarjeta-rendimiento');
      // `?? 0`: lo que falta en el JSON vale 0 (como dict.get(clave, 0)).
      for (const [clase, nombre, valor] of [
        ['comida', 'Comida', r.comida ?? 0],
        ['oro', 'Oro', r.oro ?? 0],
        ['ciencia', 'Ciencia', r.ciencia ?? 0],
        ['cultura', 'Cultura', r.cultura ?? 0],
      ] as const) {
        const chip = el('span', `chip chip-${clase}${valor === 0 ? ' chip-cero' : ''}`);
        chip.append(el('b', '', String(valor)), document.createTextNode(` ${nombre}`));
        rend.append(chip);
      }
      cuerpo.append(rend);
      cuerpo.append(fila('Defensa', porcentaje(t.defensa)));
      cuerpo.append(fila('Movimiento', t.transitable ? `cuesta ${t.costoMovimiento}` : 'no se puede entrar'));
    }

    // El bono del río (+1 comida) se suma recién en la etapa 3: aquí solo se avisa que hay río.
    if (c.rio) cuerpo.append(fila('Río', 'sí'));
    if (c.recurso !== null) {
      const r = datos.recursos[c.recurso];
      cuerpo.append(fila('Recurso', r !== undefined ? `${r.nombre} (${TEXTO_CATEGORIA[r.categoria]})` : c.recurso));
    }

    // Con niebla 1 no se muestra lo que puede haber cambiado desde que se vio.
    if (niebla === 2) {
      if (c.mejora !== null) cuerpo.append(fila('Mejora', datos.mejoras[c.mejora]?.nombre ?? c.mejora));
      if (c.vestigio !== null) cuerpo.append(fila('Vestigio', 'hay algo aquí'));
      if (c.asentamiento !== null) {
        cuerpo.append(fila('Asentamiento', `${c.asentamiento.nombre} · población ${c.asentamiento.poblacion}`));
      }
    }
    caja.hidden = false;
  }

  function colocar(x: number, y: number): void {
    if (caja.hidden) return;
    const margen = 12;
    // Zona segura del iPad medida con una caja invisible que usa env(safe-area-inset-*) en CSS.
    const seguro = zonaSegura.getBoundingClientRect();
    const izq = seguro.left + margen;
    const der = seguro.right - margen;
    const arr = seguro.top + 44 + margen; // deja libre la línea de recursos de arriba
    const aba = seguro.bottom - margen;
    const w = caja.offsetWidth;
    const h = caja.offsetHeight;
    // Preferencia: a la derecha de la casilla; si no cabe, a la izquierda.
    let left = x + 36;
    if (left + w > der) left = x - 36 - w;
    left = Math.min(Math.max(left, izq), Math.max(izq, der - w));
    let top = y - h / 2;
    top = Math.min(Math.max(top, arr), Math.max(arr, aba - h));
    caja.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  return { mostrar, cerrar, abierta: () => !caja.hidden, colocar };
}
