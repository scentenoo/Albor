// Ayudantes chicos para armar HTML con código (sin framework).
// textContent: el texto nunca se interpreta como HTML (no hay riesgo de inyectar etiquetas).

/** Crea un elemento con clase y texto. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase: string, texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

/** Fila "etiqueta ........ valor" de las tarjetas. */
export function fila(etiqueta: string, valor: string): HTMLElement {
  const f = el('div', 'tarjeta-fila');
  f.append(el('span', 'tarjeta-etiqueta', etiqueta), el('span', 'tarjeta-valor', valor));
  return f;
}

/** Barra de progreso (0..1) con un texto encima. */
export function barra(fraccion: number, texto: string, clase = ''): HTMLElement {
  const caja = el('div', `barra ${clase}`.trim());
  const llena = el('div', 'barra-llena');
  llena.style.width = `${Math.round(Math.min(1, Math.max(0, fraccion)) * 100)}%`;
  caja.append(llena, el('span', 'barra-texto', texto));
  return caja;
}

/**
 * Botón táctil (mínimo 44 px de alto en CSS). Si no está `habilitado` se ve apagado pero se puede
 * tocar igual: así el jugador ve el motivo en un aviso (en el iPad no hay "pasar el mouse por encima").
 */
export function boton(texto: string, detalle: string | null, habilitado: boolean, alTocar: () => void, clase = ''): HTMLButtonElement {
  const b = el('button', `boton ${habilitado ? '' : 'boton-apagado'} ${clase}`.replace(/\s+/g, ' ').trim());
  b.type = 'button';
  b.append(el('span', 'boton-texto', texto));
  if (detalle !== null) b.append(el('span', 'boton-detalle', detalle));
  b.setAttribute('aria-disabled', habilitado ? 'false' : 'true');
  // click (no pointerup): con touch-action: manipulation Safari no espera, y un dedo que desplaza
  // la tarjeta no aprieta un botón sin querer.
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    alTocar();
  });
  return b;
}

/** Chips de comida/oro/ciencia/cultura. */
export function chipsRendimiento(r: { comida: number; oro: number; ciencia: number; cultura: number }, conSigno = false): HTMLElement {
  const rend = el('div', 'tarjeta-rendimiento');
  for (const [clase, nombre, valor] of [
    ['comida', 'Comida', r.comida],
    ['oro', 'Oro', r.oro],
    ['ciencia', 'Ciencia', r.ciencia],
    ['cultura', 'Cultura', r.cultura],
  ] as const) {
    const chip = el('span', `chip chip-${clase}${valor === 0 ? ' chip-cero' : ''}`);
    chip.append(el('b', '', conSigno && valor > 0 ? `+${valor}` : String(valor)), document.createTextNode(` ${nombre}`));
    rend.append(chip);
  }
  return rend;
}

/** "+25 %", "−10 %" (con signo menos tipográfico) o "0 %". */
export function porcentaje(n: number): string {
  if (n > 0) return `+${n} %`;
  if (n < 0) return `\u2212${Math.abs(n)} %`;
  return '0 %';
}

/** "1 turno" / "3 turnos". */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}
