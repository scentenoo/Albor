// Gestos con pointer events (sirven igual para dedo, lápiz y ratón; nada depende del hover):
// - un dedo que se mueve más que UMBRAL_TOQUE → arrastra la cámara
// - dos dedos → pellizcar acerca/aleja (y moverlos juntos arrastra)
// - tocar y soltar sin moverse → seleccionar
// - rueda del ratón → acercar/alejar (para probar en la PC)

/** Píxeles que puede moverse el dedo y que siga contando como "tocar". */
const UMBRAL_TOQUE = 10;

export interface ManejadorGestos {
  arrastrar(x0: number, y0: number, x1: number, y1: number): void;
  acercar(x: number, y: number, factor: number): void;
  tocar(x: number, y: number): void;
}

interface Dedo {
  x: number;
  y: number;
}

export function escucharGestos(canvas: HTMLCanvasElement, m: ManejadorGestos): () => void {
  // Map ≈ dict de Python: id del puntero → posición actual (en píxeles del canvas).
  const dedos = new Map<number, Dedo>();
  // Posible toque: dónde empezó. Se anula si el dedo se mueve mucho o se apoya otro dedo.
  let toque: { id: number; x: number; y: number } | null = null;

  function local(e: PointerEvent | WheelEvent): Dedo {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** Centro y separación de los dos primeros dedos. */
  function par(): { cx: number; cy: number; dist: number } | null {
    const [a, b] = [...dedos.values()];
    if (a === undefined || b === undefined) return null;
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  function alBajar(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // solo botón izquierdo
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId); // seguimos recibiendo el dedo aunque salga del canvas
    const p = local(e);
    dedos.set(e.pointerId, p);
    toque = dedos.size === 1 ? { id: e.pointerId, x: p.x, y: p.y } : null;
  }

  function alMover(e: PointerEvent): void {
    const antes = dedos.get(e.pointerId);
    if (antes === undefined) return;
    e.preventDefault();
    const ahora = local(e);

    if (dedos.size === 1) {
      if (toque !== null) {
        if (Math.hypot(ahora.x - toque.x, ahora.y - toque.y) < UMBRAL_TOQUE) return; // aún es un toque
        // Pasó a ser arrastre: arranca desde donde se apoyó el dedo (sin salto).
        antes.x = toque.x;
        antes.y = toque.y;
        toque = null;
      }
      dedos.set(e.pointerId, ahora);
      m.arrastrar(antes.x, antes.y, ahora.x, ahora.y);
      return;
    }

    // Dos dedos o más: comparar el par antes y después de mover este dedo.
    const previo = par();
    dedos.set(e.pointerId, ahora);
    const nuevo = par();
    if (previo === null || nuevo === null) return;
    m.arrastrar(previo.cx, previo.cy, nuevo.cx, nuevo.cy);
    if (previo.dist > 0 && nuevo.dist > 0) m.acercar(nuevo.cx, nuevo.cy, nuevo.dist / previo.dist);
  }

  function alSubir(e: PointerEvent): void {
    if (!dedos.has(e.pointerId)) return;
    dedos.delete(e.pointerId);
    if (toque !== null && toque.id === e.pointerId && e.type === 'pointerup') {
      const p = local(e);
      if (Math.hypot(p.x - toque.x, p.y - toque.y) < UMBRAL_TOQUE) m.tocar(toque.x, toque.y);
    }
    toque = null; // al quedar un dedo tras pellizcar, sigue arrastrando pero ya no es toque
  }

  function alRueda(e: WheelEvent): void {
    e.preventDefault();
    const p = local(e);
    // deltaY > 0 = rueda hacia uno = alejar. exp() hace el paso suave y simétrico.
    m.acercar(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  }

  // Safari del iPad: sin esto el pellizco puede intentar hacer zoom de la página entera.
  const sinGesto = (e: Event): void => e.preventDefault();

  canvas.addEventListener('pointerdown', alBajar);
  canvas.addEventListener('pointermove', alMover);
  canvas.addEventListener('pointerup', alSubir);
  canvas.addEventListener('pointercancel', alSubir);
  canvas.addEventListener('wheel', alRueda, { passive: false });
  canvas.addEventListener('contextmenu', sinGesto);
  document.addEventListener('gesturestart', sinGesto);

  return () => {
    canvas.removeEventListener('pointerdown', alBajar);
    canvas.removeEventListener('pointermove', alMover);
    canvas.removeEventListener('pointerup', alSubir);
    canvas.removeEventListener('pointercancel', alSubir);
    canvas.removeEventListener('wheel', alRueda);
    canvas.removeEventListener('contextmenu', sinGesto);
    document.removeEventListener('gesturestart', sinGesto);
  };
}
