// Pantalla del árbol de investigación (se abre al tocar la ciencia).
//  - Arriba (compacto): lo que se investiga ahora y el consejero con sus 3 sugerencias (un toque = elegir).
//  - Abajo: el árbol RADIAL del jugador. El Fogón Común en el centro y un anillo por era (aldeas →
//    engranajes hacia afuera). Cada tecnología es una figura redonda con su ícono (iconosTecnologia.ts)
//    y su nombre; el color del disco es el tema y el borde, el estado de `infoTecnologia`. Las líneas
//    (ramas) van de cada requisito a la tecnología que lo pide.
//  - Arrastrar mueve el árbol, pellizcar acerca/aleja, tocar una figura abre su detalle abajo: qué pide,
//    qué abre y el botón Investigar (si el motor lo acepta, según accionesValidas) o el motivo.
// Las ramas de terreno que aún no aparecieron NO se muestran (P4-6): solo "Quedan N por descubrir".
// La disposición (dónde va cada figura) depende solo de los datos y del pueblo: siempre igual.
import { eraDeJugador, infoTecnologia, porcentajeInspiracion, ramasOcultas, tecnologiasDelArbol } from '../engine/investigacion.ts';
import type {
  Accion,
  CapaTecnologia,
  DatosJuego,
  DefTecnologia,
  EstadoJuego,
  IdJugador,
  IdPueblo,
  IdTecnologia,
  InfoTecnologia,
  Jugador,
  SoloLectura,
  SugerenciaInvestigacion,
} from '../engine/types.ts';
import { barra, boton, el, plural } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { TEXTO_VIA } from './elegirPueblo.ts';
import { COLOR_TEMA, NOMBRE_TEMA, iconoTecnologia, temaTecnologia } from './iconosTecnologia.ts';
import { nombreTecnologia, nombreUnidad } from './textos.ts';

export interface PantallaInvestigacion {
  abrir(): void;
  cerrar(): void;
  abierta(): boolean;
  /** Vuelve a dibujar si está abierta (tras cada cambio de estado). */
  refrescar(): void;
}

export interface FuenteInvestigacion {
  datos: SoloLectura<DatosJuego>;
  estado(): SoloLectura<EstadoJuego>;
  yo(): IdJugador;
  validas(): readonly Accion[];
  /** Las 3 del consejero (motor.sugerirInvestigacion). */
  sugerencias(): readonly SugerenciaInvestigacion[];
  hacer(accion: Accion): void;
}

type Datos = SoloLectura<DatosJuego>;
type Tec = SoloLectura<DefTecnologia>;

// =============================================================================================
// Disposición radial (pura: solo datos → posiciones). Exportada para poder probarla.
// =============================================================================================

/** Distancia mínima entre centros de dos figuras vecinas del mismo anillo (px del lienzo). */
const SEPARACION = 104;
/** Distancia mínima entre dos anillos seguidos. */
const PASO_ANILLO = 118;
/** Radio mínimo del primer anillo (deja aire alrededor del Fogón). */
const RADIO_MINIMO = 160;
/** Margen alrededor del último anillo (media figura + nombre). */
const MARGEN = 96;

export interface PuntoArbol {
  x: number;
  y: number;
  /** 0 = centro (Fogón), 1 = primera era, ... */
  anillo: number;
  /** Ángulo en radianes (0 = derecha, sentido de las agujas del reloj porque y crece hacia abajo). */
  angulo: number;
}

export interface DisposicionArbol {
  /** Centro (0, 0) = raíz. */
  puntos: ReadonlyMap<IdTecnologia, PuntoArbol>;
  /** radios[k] = radio del anillo k (radios[0] = 0). */
  radios: readonly number[];
  /** Ángulo del hueco más grande de cada anillo (ahí va el nombre de la era). */
  angulosEtiqueta: readonly number[];
  /** Lado del lienzo cuadrado que contiene todo. */
  lado: number;
  raiz: IdTecnologia | null;
}

const ORDEN_CAPA: Record<CapaTecnologia, number> = { tronco: 0, propia: 1, terreno: 2 };
const DOS_PI = Math.PI * 2;

/** Media de ángulos en un círculo (atan2 de la suma de vectores; evita el salto de 359° a 0°). */
function mediaCircular(angulos: readonly number[]): number {
  let sx = 0;
  let sy = 0;
  for (const a of angulos) {
    sx += Math.cos(a);
    sy += Math.sin(a);
  }
  return Math.atan2(sy, sx);
}

/** Lleva un ángulo al intervalo [desde, desde + 2π). */
function normalizar(a: number, desde: number): number {
  let r = (a - desde) % DOS_PI;
  if (r < 0) r += DOS_PI;
  return desde + r;
}

/** Centro del hueco más grande entre ángulos de un anillo (sin ángulos: arriba). */
export function anguloDelHueco(angulos: readonly number[]): number {
  if (angulos.length === 0) return -Math.PI / 2;
  const ordenados = angulos.map((x) => normalizar(x, 0)).sort((x, y) => x - y);
  let mejor = -Math.PI / 2;
  let mayor = -1;
  for (let i = 0; i < ordenados.length; i++) {
    const x = ordenados[i] ?? 0;
    const y = i + 1 < ordenados.length ? (ordenados[i + 1] ?? 0) : (ordenados[0] ?? 0) + DOS_PI;
    if (y - x > mayor) {
      mayor = y - x;
      mejor = (x + y) / 2;
    }
  }
  return mejor;
}

/**
 * Dónde va cada tecnología del árbol de `pueblo` (tronco + propias + TODAS las de terreno, aunque no
 * hayan aparecido: así las figuras no se mueven cuando aparece una rama nueva).
 * 1. Árbol por "requisito principal" (el primero que esté en el árbol; si no, la raíz). Cada rama que
 *    sale del Fogón recibe un sector proporcional a sus hojas; el tronco queda arriba.
 * 2. Anillo k = era k. En el primer anillo el ángulo es el centro de su sector; en los siguientes, la
 *    media de los ángulos de sus requisitos (queda cerca de lo que pide).
 * 3. Si dos figuras de un anillo quedan muy juntas, se separan empujándolas (sin cambiar el orden).
 * Todo es determinista: mismo pueblo y mismos datos → mismas posiciones.
 */
export function disponerArbol(datos: Datos, pueblo: IdPueblo): DisposicionArbol {
  const eras = [...datos.eras].sort((a, b) => a.orden - b.orden);
  const anilloDeEra = new Map<string, number>(eras.map((e, k) => [e.id, k + 1]));
  const nAnillos = Math.max(1, eras.length);
  // Object.values conserva el orden de los JSON: es el orden "natural" que dejó datos-pueblos.
  const todas = Object.values(datos.tecnologias).filter(
    (t) => t.capa === 'tronco' || t.capa === 'terreno' || (t.capa === 'propia' && t.pueblo === pueblo),
  );
  const enArbol = new Set(todas.map((t) => t.id));
  const raiz = todas.find((t) => t.capa === 'tronco' && t.requisitos.length === 0) ?? null;
  const RAIZ = raiz?.id ?? '';

  // 1. Hijos por requisito principal.
  const hijos = new Map<string, Tec[]>();
  for (const t of todas) {
    if (t.id === RAIZ) continue;
    const padre = t.requisitos.find((r) => enArbol.has(r) && r !== t.id) ?? RAIZ;
    const lista = hijos.get(padre) ?? [];
    lista.push(t);
    hijos.set(padre, lista);
  }
  // Los que salen del centro: primero el tronco, luego el árbol propio, luego el terreno.
  // (sort de JS es estable: dentro de cada capa queda el orden de los datos)
  hijos.get(RAIZ)?.sort((a, b) => ORDEN_CAPA[a.capa] - ORDEN_CAPA[b.capa]);

  const memoHojas = new Map<string, number>();
  const visitando = new Set<string>(); // defensa contra ciclos en datos rotos
  function hojas(id: string): number {
    const m = memoHojas.get(id);
    if (m !== undefined) return m;
    if (visitando.has(id)) return 1;
    visitando.add(id);
    const hs = hijos.get(id) ?? [];
    const n = hs.length === 0 ? 1 : hs.reduce((s, h) => s + hojas(h.id), 0);
    visitando.delete(id);
    memoHojas.set(id, n);
    return n;
  }

  // Sectores: el tronco centrado arriba (−90°).
  const deRaiz = hijos.get(RAIZ) ?? [];
  const total = Math.max(1, deRaiz.reduce((s, h) => s + hojas(h.id), 0));
  const hojasTronco = deRaiz.filter((h) => h.capa === 'tronco').reduce((s, h) => s + hojas(h.id), 0);
  const inicio = -Math.PI / 2 - Math.PI * (hojasTronco / total);
  const anguloSector = new Map<string, number>();
  const repartidos = new Set<string>();
  function repartir(id: string, a0: number, a1: number): void {
    if (repartidos.has(id)) return;
    repartidos.add(id);
    if (id !== RAIZ) anguloSector.set(id, (a0 + a1) / 2);
    const hs = hijos.get(id) ?? [];
    const suma = Math.max(1, hs.reduce((s, h) => s + hojas(h.id), 0));
    let a = a0;
    for (const h of hs) {
      const ancho = ((a1 - a0) * hojas(h.id)) / suma;
      repartir(h.id, a, a + ancho);
      a += ancho;
    }
  }
  repartir(RAIZ, inicio, inicio + DOS_PI);

  // 2 y 3. Anillo por anillo, de adentro hacia afuera.
  const angulo = new Map<string, number>();
  const radios: number[] = [0];
  const angulosEtiqueta: number[] = [0];
  const indice = new Map(todas.map((t, k) => [t.id, k]));
  for (let k = 1; k <= nAnillos; k++) {
    const delAnillo = todas.filter((t) => t.id !== RAIZ && Math.min(nAnillos, anilloDeEra.get(t.era) ?? nAnillos) === k);
    const deseado = new Map<string, number>();
    for (const t of delAnillo) {
      const previos = t.requisitos.flatMap((r) => {
        const a = angulo.get(r);
        return a === undefined ? [] : [a];
      });
      const base = anguloSector.get(t.id) ?? inicio;
      deseado.set(t.id, normalizar(previos.length > 0 ? mediaCircular(previos) : base, inicio));
    }
    const orden = [...delAnillo].sort(
      (a, b) => (deseado.get(a.id) ?? 0) - (deseado.get(b.id) ?? 0) || (indice.get(a.id) ?? 0) - (indice.get(b.id) ?? 0),
    );
    const n = orden.length;
    // Radio: lejos del anillo anterior y con lugar para todas sus figuras.
    const radio = Math.max(k === 1 ? RADIO_MINIMO : (radios[k - 1] ?? 0) + PASO_ANILLO, (n * SEPARACION * 1.1) / DOS_PI);
    radios.push(radio);
    const hueco = 2 * Math.asin(Math.min(1, SEPARACION / (2 * radio)));
    const a = orden.map((t) => deseado.get(t.id) ?? 0);
    if (n > 1) {
      // Empujar vecinos demasiado juntos (también el último con el primero, dando la vuelta).
      for (let vuelta = 0; vuelta < 300; vuelta++) {
        let movio = false;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const ai = a[i] ?? 0;
          const aj = (a[j] ?? 0) + (j === 0 ? DOS_PI : 0);
          const falta = hueco - (aj - ai);
          if (falta > 1e-6) {
            a[i] = ai - falta / 2;
            a[j] = (a[j] ?? 0) + falta / 2;
            movio = true;
          }
        }
        if (!movio) break;
      }
    }
    orden.forEach((t, i) => angulo.set(t.id, a[i] ?? 0));
    // Hueco más grande del anillo: ahí se escribe el nombre de la era.
    angulosEtiqueta.push(anguloDelHueco(a));
  }

  const puntos = new Map<IdTecnologia, PuntoArbol>();
  if (raiz !== null) puntos.set(raiz.id, { x: 0, y: 0, anillo: 0, angulo: 0 });
  for (const t of todas) {
    if (t.id === RAIZ) continue;
    const k = Math.min(nAnillos, anilloDeEra.get(t.era) ?? nAnillos);
    const ang = angulo.get(t.id) ?? 0;
    const r = radios[k] ?? 0;
    puntos.set(t.id, { x: r * Math.cos(ang), y: r * Math.sin(ang), anillo: k, angulo: ang });
  }
  const lado = 2 * ((radios[radios.length - 1] ?? 0) + MARGEN);
  return { puntos, radios, angulosEtiqueta, lado, raiz: raiz?.id ?? null };
}

// La disposición se calcula una vez por (datos, pueblo). WeakMap ≈ dict cuyas claves (objetos) no
// impiden que el recolector de basura libere los datos de una partida vieja.
const cacheDisposicion = new WeakMap<object, Map<IdPueblo, DisposicionArbol>>();
function disposicion(datos: Datos, pueblo: IdPueblo): DisposicionArbol {
  let porPueblo = cacheDisposicion.get(datos);
  if (porPueblo === undefined) {
    porPueblo = new Map();
    cacheDisposicion.set(datos, porPueblo);
  }
  let d = porPueblo.get(pueblo);
  if (d === undefined) {
    d = disponerArbol(datos, pueblo);
    porPueblo.set(pueblo, d);
  }
  return d;
}

// =============================================================================================
// Pantalla
// =============================================================================================

/** Nombres de lo que abre una tecnología: unidades, edificios y mejoras. */
function nombresDesbloquea(datos: Datos, t: Tec): string[] {
  return [
    ...(t.desbloquea.unidades ?? []).map((u) => nombreUnidad(datos, u)),
    ...(t.desbloquea.edificios ?? []).map((b) => datos.edificios[b]?.nombre ?? b),
    ...(t.desbloquea.mejoras ?? []).map((m) => datos.mejoras[m]?.nombre ?? m),
  ];
}

/** "unos 3 turnos" para juntar `costo` con lo que hay en la barra y lo que entra por turno. */
function turnosPara(j: SoloLectura<Jugador>, costo: number): string {
  const falta = Math.max(0, costo - j.progresoInvestigacion);
  if (falta === 0) return 'se completa al terminar el turno';
  const porTurno = j.ultimoIngreso.ciencia;
  if (porTurno <= 0) return 'sin ciencia por turno';
  return `unos ${plural(Math.ceil(falta / porTurno), 'turno', 'turnos')}`;
}

/** Costo para mostrar: "84" o, si está inspirada, el base tachado y el real. */
function nodoCosto(info: InfoTecnologia): HTMLElement {
  const caja = el('span', 'ficha-costo');
  if (info.inspirada && info.costo !== info.costoBase) {
    caja.append(el('s', 'ficha-costo-base', String(info.costoBase)), document.createTextNode(' '));
  }
  caja.append(el('b', '', String(info.costo)), document.createTextNode(' de ciencia'));
  return caja;
}

/** Texto corto del estado (para lectores de pantalla y el detalle). */
const ETIQUETA_ESTADO: Record<InfoTecnologia['estado'], string> = {
  conocida: 'Aprendida',
  'en-curso': 'En curso',
  investigable: 'Se puede investigar',
  bloqueada: 'Bloqueada',
  oculta: 'Oculta',
  ajena: 'De otro pueblo',
};

/** Color del bioma de una rama de terreno (el del primer terreno que la hace aparecer). */
function colorBioma(datos: Datos, t: Tec): string {
  const c = t.apareceCon;
  if (c !== undefined && c.tipo === 'terreno-visto') {
    const color = datos.terrenos[c.terrenos[0] ?? '']?.aspecto?.color;
    if (color !== undefined) return color;
  }
  return '#c9b48a'; // recursos vistos (caballos, hierro): color de tierra
}

/** Nombre corto de la era para el anillo: "Era de las Aldeas" → "Aldeas". */
function eraCorta(nombre: string): string {
  return nombre.replace(/^Era de (las |los |la |el )?/, '');
}

const SVG = 'http://www.w3.org/2000/svg';
function svgNodo(tag: string, attrs: Record<string, string | number>): SVGElement {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

// Zoom: por debajo de ESCALA_NOMBRES se esconden los nombres (para no mostrar texto de menos de 11 pt).
const ESCALA_MIN = 0.5;
const ESCALA_MAX = 1.8;
const ESCALA_NOMBRES = 0.85;
/** Píxeles que puede moverse el dedo y que siga contando como "tocar". */
const UMBRAL_TOQUE = 10;

export function crearPantallaInvestigacion(raiz: HTMLElement, f: FuenteInvestigacion): PantallaInvestigacion {
  const fondo = el('div', 'pantalla pantalla-arbol');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'arbol-hoja');
  const arriba = el('div', 'arbol-arriba');
  // La vista (con los gestos) se crea una sola vez; al redibujar solo cambia el lienzo de adentro.
  const vista = el('div', 'arbol-vista');
  const lienzo = el('div', 'arbol-lienzo');
  const notaRamas = el('div', 'arbol-nota-ramas');
  const centrar = el('button', 'arbol-centrar', '\u25ce');
  centrar.type = 'button';
  centrar.setAttribute('aria-label', 'Centrar el árbol');
  vista.append(lienzo, notaRamas, centrar);
  hoja.append(arriba, vista);
  const detalle = el('div', 'arbol-detalle');
  detalle.hidden = true;
  fondo.append(hoja, detalle);
  raiz.append(fondo);

  /** Tecnología con el detalle abierto (null = ninguna). */
  let elegida: IdTecnologia | null = null;
  detalle.addEventListener('click', (e) => e.stopPropagation());

  /** Acción `investigar` válida para esa tecnología (el motor decide; aquí no se recalcula). */
  function accionInvestigar(id: IdTecnologia): Accion | undefined {
    return f.validas().find((a) => a.tipo === 'investigar' && a.tecnologia === id);
  }

  function elegir(id: IdTecnologia | null): void {
    elegida = elegida === id ? null : id;
    dibujar();
    if (elegida !== null) mostrarSobreDetalle(elegida);
  }

  // --- Cámara del árbol: pantalla = (vx, vy) + escala · lienzo -----------------------------
  let escala = 1;
  let vx = 0;
  let vy = 0;
  let lado = 0; // lado del lienzo (de la disposición actual)
  let anchoVista = 0;
  let altoVista = 0;
  let cuadroPedido = false;

  /** Mantiene el centro de la vista dentro del lienzo (no se puede "perder" el árbol). */
  function limitar(): void {
    const s = escala * lado;
    // Si el árbol entero cabe en un eje, queda centrado en ese eje.
    vx = s <= anchoVista ? (anchoVista - s) / 2 : Math.min(anchoVista / 2, Math.max(anchoVista / 2 - s, vx));
    vy = s <= altoVista ? (altoVista - s) / 2 : Math.min(altoVista / 2, Math.max(altoVista / 2 - s, vy));
  }
  /**
   * Si la figura elegida quedó debajo del detalle (que sube desde abajo), desliza el árbol hacia
   * arriba con una transición corta para que se siga viendo.
   */
  function mostrarSobreDetalle(id: IdTecnologia): void {
    const j = f.estado().jugadores[f.yo()];
    if (j === undefined || detalle.hidden) return;
    const p = disposicion(f.datos, j.pueblo).puntos.get(id);
    if (p === undefined) return;
    const rv = vista.getBoundingClientRect();
    const techo = detalle.getBoundingClientRect().top - rv.top - 70; // 70: media figura y su nombre
    const yFig = vy + escala * (lado / 2 + p.y);
    if (yFig <= techo) return;
    vy -= yFig - Math.max(60, techo);
    limitar();
    lienzo.style.transition = 'transform 0.25s ease-out';
    aplicarVista();
    setTimeout(() => {
      lienzo.style.transition = '';
    }, 300);
  }
  function aplicarVista(): void {
    if (cuadroPedido) return;
    cuadroPedido = true;
    // requestAnimationFrame: junta varios movimientos del dedo en un solo cambio por cuadro.
    requestAnimationFrame(() => {
      cuadroPedido = false;
      lienzo.style.transform = `translate3d(${vx}px, ${vy}px, 0) scale(${escala})`;
      vista.classList.toggle('arbol-lejos', escala < ESCALA_NOMBRES);
    });
  }
  function centrarEn(lx: number, ly: number, s: number): void {
    escala = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, s));
    vx = anchoVista / 2 - escala * lx;
    vy = altoVista / 2 - escala * ly;
    limitar();
    aplicarVista();
  }
  function acercar(sx: number, sy: number, factor: number): void {
    const nueva = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, escala * factor));
    const lx = (sx - vx) / escala;
    const ly = (sy - vy) / escala;
    escala = nueva;
    vx = sx - escala * lx;
    vy = sy - escala * ly;
    limitar();
    aplicarVista();
  }

  /** Vista al abrir: centrada en lo que se investiga (o en lo que se puede), tamaño legible. */
  function vistaInicial(): void {
    anchoVista = vista.clientWidth;
    altoVista = vista.clientHeight;
    const j = f.estado().jugadores[f.yo()];
    if (j === undefined) return;
    const disp = disposicion(f.datos, j.pueblo);
    const mitad = disp.lado / 2;
    let foco: { x: number; y: number } = { x: 0, y: 0 };
    const enCurso = j.investigacionActual === null ? undefined : disp.puntos.get(j.investigacionActual);
    if (enCurso !== undefined) foco = enCurso;
    else {
      const ids = tecnologiasDelArbol(f.datos, j).filter((id) => infoTecnologia(f.datos, f.estado(), f.yo(), id).estado === 'investigable');
      const ps = ids.flatMap((id) => {
        const p = disp.puntos.get(id);
        return p === undefined ? [] : [p];
      });
      if (ps.length > 0) foco = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length };
    }
    const cabe = Math.min(anchoVista, altoVista) / Math.max(1, disp.lado);
    centrarEn(mitad + foco.x, mitad + foco.y, Math.min(1, Math.max(ESCALA_NOMBRES, cabe)));
  }
  centrar.addEventListener('click', (e) => {
    e.stopPropagation();
    vistaInicial();
  });

  // Si el iPad gira (o cambia el alto de arriba), se conserva el punto del centro.
  new ResizeObserver(() => {
    if (fondo.hidden) return;
    const w = vista.clientWidth;
    const h = vista.clientHeight;
    if (w === 0 || h === 0 || anchoVista === 0) return;
    const lx = (anchoVista / 2 - vx) / escala;
    const ly = (altoVista / 2 - vy) / escala;
    anchoVista = w;
    altoVista = h;
    centrarEn(lx, ly, escala);
  }).observe(vista);

  // --- Gestos (pointer events: dedo, lápiz y ratón; nada depende del hover) ----------------
  // Map ≈ dict de Python: id del puntero → posición actual (relativa a la vista).
  const dedos = new Map<number, { x: number; y: number }>();
  let inicioToque: { x: number; y: number } | null = null;
  let arrastrando = false;
  /** Tras un arrastre, el "click" que manda el navegador al soltar no debe elegir nada. */
  let ignorarClick = false;

  function local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = vista.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function empezarArrastre(): void {
    if (arrastrando) return;
    arrastrando = true;
    // will-change solo mientras se mueve: al soltar, Safari vuelve a dibujar nítido al nuevo zoom.
    lienzo.style.willChange = 'transform';
    for (const id of dedos.keys()) {
      // Capturar: los movimientos siguen llegando aunque el dedo salga de la vista.
      // (try: si ese puntero ya se soltó, el navegador lanza NotFoundError; no importa)
      try {
        if (!vista.hasPointerCapture(id)) vista.setPointerCapture(id);
      } catch {
        // nada
      }
    }
  }
  vista.addEventListener('pointerdown', (e) => {
    dedos.set(e.pointerId, local(e));
    if (dedos.size === 1) inicioToque = local(e);
    else {
      inicioToque = null; // dos dedos: ya no es un toque
      empezarArrastre();
    }
  });
  vista.addEventListener('pointermove', (e) => {
    const antes = dedos.get(e.pointerId);
    if (antes === undefined) return;
    const ahora = local(e);
    if (dedos.size === 1) {
      if (!arrastrando && inicioToque !== null && Math.hypot(ahora.x - inicioToque.x, ahora.y - inicioToque.y) > UMBRAL_TOQUE) {
        empezarArrastre();
      }
      if (arrastrando) {
        vx += ahora.x - antes.x;
        vy += ahora.y - antes.y;
        limitar();
        aplicarVista();
      }
    } else if (dedos.size === 2) {
      // Pellizco: el factor es cuánto cambió la distancia entre los dedos; el punto medio arrastra.
      const otro = [...dedos.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (otro !== undefined) {
        const dAntes = Math.hypot(antes.x - otro.x, antes.y - otro.y);
        const dAhora = Math.hypot(ahora.x - otro.x, ahora.y - otro.y);
        const mAntes = { x: (antes.x + otro.x) / 2, y: (antes.y + otro.y) / 2 };
        const mAhora = { x: (ahora.x + otro.x) / 2, y: (ahora.y + otro.y) / 2 };
        vx += mAhora.x - mAntes.x;
        vy += mAhora.y - mAntes.y;
        if (dAntes > 0) acercar(mAhora.x, mAhora.y, dAhora / dAntes);
        else aplicarVista();
      }
    }
    dedos.set(e.pointerId, ahora);
  });
  function soltar(e: PointerEvent): void {
    if (!dedos.delete(e.pointerId)) return;
    if (dedos.size === 0) {
      if (arrastrando) {
        ignorarClick = true;
        // setTimeout 0: el click (si llega) se despacha antes; luego se vuelve a aceptar toques.
        setTimeout(() => {
          ignorarClick = false;
        }, 0);
        lienzo.style.willChange = '';
      }
      arrastrando = false;
      inicioToque = null;
    }
  }
  vista.addEventListener('pointerup', soltar);
  vista.addEventListener('pointercancel', soltar);
  // Fase de captura (true): se revisa antes que el click llegue a la figura.
  vista.addEventListener(
    'click',
    (e) => {
      if (ignorarClick) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  // Tocar el fondo del árbol (no una figura) cierra el detalle.
  vista.addEventListener('click', () => {
    if (elegida !== null) elegir(null);
  });
  // Rueda del ratón (para probar en la PC): passive false para poder anular el desplazamiento.
  vista.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = local(e);
      acercar(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );

  // --- Dibujo -------------------------------------------------------------------------------

  function dibujar(): void {
    const { datos } = f;
    const estado = f.estado();
    const yo = f.yo();
    const j = estado.jugadores[yo];
    if (j === undefined) return;
    const pueblo = datos.pueblos[j.pueblo];
    const ids = tecnologiasDelArbol(datos, j);
    const infos = new Map<IdTecnologia, InfoTecnologia>(ids.map((id) => [id, infoTecnologia(datos, estado, yo, id)]));
    if (elegida !== null && !infos.has(elegida)) elegida = null;

    dibujarArriba(datos, j, infos, pueblo?.aspecto.emblema);
    dibujarArbol(datos, j, ids, infos, pueblo?.aspecto.emblema);

    const n = ramasOcultas(datos, j);
    notaRamas.textContent = n === 0 ? '' : n === 1 ? 'Queda 1 rama por descubrir: explora' : `Quedan ${n} ramas por descubrir: explora`;
    notaRamas.hidden = n === 0;

    const tElegida = elegida === null ? undefined : datos.tecnologias[elegida];
    dibujarDetalle(datos, j, tElegida, elegida === null ? undefined : infos.get(elegida), infos);
  }

  /** Cabeza compacta: título, era, lo que se investiga y el consejero. */
  function dibujarArriba(datos: Datos, j: SoloLectura<Jugador>, infos: ReadonlyMap<IdTecnologia, InfoTecnologia>, emblema: string | undefined): void {
    const cabeza = el('div', 'arbol-cabeza');
    const titulo = el('div', 'arbol-titulo');
    titulo.append(
      emblemaSvg(emblema, j.color, 'emblema emblema-chico'),
      el('h2', 'pantalla-titulo', 'Investigación'),
      el('span', 'arbol-era', eraCorta(datos.eras.find((e) => e.id === eraDeJugador(datos, j))?.nombre ?? '')),
    );
    cabeza.append(titulo, boton('Volver al mapa', null, true, cerrar, 'pantalla-cerrar'));

    const ahora = el('div', 'arbol-ahora');
    const actual = j.investigacionActual === null ? undefined : infos.get(j.investigacionActual);
    if (actual !== undefined) {
      ahora.append(
        el('span', 'arbol-ahora-nombre', nombreTecnologia(datos, actual.tecnologia)),
        barra(
          j.progresoInvestigacion / Math.max(1, actual.costo),
          `${Math.min(j.progresoInvestigacion, actual.costo)}/${actual.costo} · ${turnosPara(j, actual.costo)}`,
          'barra-ciencia arbol-ahora-barra',
        ),
      );
    } else {
      ahora.append(el('span', 'arbol-ahora-nombre arbol-ahora-nada', 'Elige qué investigar'));
    }
    ahora.append(el('span', 'arbol-ahora-nota', `+${j.ultimoIngreso.ciencia} por turno · guardada: ${j.progresoInvestigacion}`));

    const consejero = el('div', 'consejero');
    const sugerencias = f.sugerencias();
    if (sugerencias.length > 0) {
      consejero.append(el('span', 'consejero-titulo', 'El consejero sugiere'));
      const fila = el('div', 'consejero-fila');
      for (const s of sugerencias) {
        const info = infos.get(s.tecnologia);
        const enCurso = info?.estado === 'en-curso';
        const b = el('button', `consejo${enCurso ? ' consejo-en-curso' : ''}`);
        b.type = 'button';
        const disco = el('span', 'consejo-disco');
        disco.style.background = COLOR_TEMA[temaTecnologia(s.tecnologia)];
        disco.append(iconoTecnologia(s.tecnologia, nombreTecnologia(datos, s.tecnologia)));
        const textos = el('span', 'consejo-textos');
        textos.append(el('span', 'consejo-nombre', nombreTecnologia(datos, s.tecnologia)), el('span', 'consejo-motivo', s.motivo));
        const pie = el('span', 'consejo-pie', enCurso ? 'Ya la investigas' : info !== undefined ? `${info.costo} · ${turnosPara(j, info.costo)}` : '');
        textos.append(pie);
        b.append(disco, textos);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const a = accionInvestigar(s.tecnologia);
          if (a !== undefined) f.hacer(a);
          else elegir(s.tecnologia); // en curso (o ya no se puede): abre su detalle
        });
        fila.append(b);
      }
      consejero.append(fila);
    }
    arriba.replaceChildren(cabeza, ahora, consejero);
  }

  /** El lienzo: anillos de las eras, ramas (líneas) y figuras. */
  function dibujarArbol(
    datos: Datos,
    j: SoloLectura<Jugador>,
    ids: readonly IdTecnologia[],
    infos: ReadonlyMap<IdTecnologia, InfoTecnologia>,
    emblema: string | undefined,
  ): void {
    const disp = disposicion(datos, j.pueblo);
    lado = disp.lado;
    const mitad = lado / 2;
    lienzo.style.width = `${lado}px`;
    lienzo.style.height = `${lado}px`;
    const visibles = new Set(ids);
    const tElegida = elegida === null ? undefined : datos.tecnologias[elegida];
    const requisitos = new Set(tElegida?.requisitos ?? []);
    const abre = new Set(ids.filter((id) => elegida !== null && (datos.tecnologias[id]?.requisitos.includes(elegida) ?? false)));

    // --- Fondo: una banda por era (la actual, más clara) y su nombre en el hueco más grande ---
    const svg = svgNodo('svg', { class: 'arbol-ramas', width: lado, height: lado, viewBox: `0 0 ${lado} ${lado}` }) as SVGSVGElement;
    svg.setAttribute('aria-hidden', 'true');
    const eras = [...datos.eras].sort((a, b) => a.orden - b.orden);
    const miEra = eraDeJugador(datos, j);
    const radios = disp.radios;
    for (let k = radios.length - 1; k >= 1; k--) {
      const r = radios[k] ?? 0;
      const siguiente = radios[k + 1];
      const borde = siguiente === undefined ? r + 72 : (r + siguiente) / 2;
      const actual = eras[k - 1]?.id === miEra;
      svg.append(svgNodo('circle', { cx: mitad, cy: mitad, r: borde, class: `arbol-banda${k % 2 === 0 ? ' arbol-banda-par' : ''}${actual ? ' arbol-banda-actual' : ''}` }));
    }
    svg.append(svgNodo('circle', { cx: mitad, cy: mitad, r: (radios[1] ?? 0) / 2, class: 'arbol-banda-centro' }));
    for (let k = 1; k < radios.length; k++) {
      svg.append(svgNodo('circle', { cx: mitad, cy: mitad, r: radios[k] ?? 0, class: 'arbol-anillo' }));
      // El nombre de la era va en el hueco más grande entre las figuras VISIBLES de ese anillo.
      const angulosVisibles = ids.flatMap((id) => {
        const p = disp.puntos.get(id);
        return p !== undefined && p.anillo === k ? [p.angulo] : [];
      });
      const ang = angulosVisibles.length > 0 ? anguloDelHueco(angulosVisibles) : (disp.angulosEtiqueta[k] ?? 0);
      const r = radios[k] ?? 0;
      const texto = svgNodo('text', {
        x: mitad + r * Math.cos(ang),
        y: mitad + r * Math.sin(ang) + 5,
        'text-anchor': 'middle',
        class: `arbol-anillo-nombre${eras[k - 1]?.id === miEra ? ' arbol-anillo-nombre-actual' : ''}`,
      });
      texto.textContent = eraCorta(eras[k - 1]?.nombre ?? '');
      svg.append(texto);
    }

    // --- Ramas: de cada requisito visible a la tecnología que lo pide ---
    const grupoRamas = svgNodo('g', {});
    const ramasActivas: SVGElement[] = [];
    for (const id of ids) {
      const t = datos.tecnologias[id];
      const p1 = disp.puntos.get(id);
      if (t === undefined || p1 === undefined) continue;
      for (const r of t.requisitos) {
        const p0 = disp.puntos.get(r);
        if (!visibles.has(r) || p0 === undefined) continue;
        // Curva que sale "hacia afuera" del requisito y entra "desde adentro" a la tecnología.
        const rad0 = Math.hypot(p0.x, p0.y);
        const rad1 = Math.hypot(p1.x, p1.y);
        const medio = (rad0 + rad1) / 2;
        const d =
          rad0 < 1
            ? `M${mitad} ${mitad}L${mitad + p1.x} ${mitad + p1.y}`
            : `M${mitad + p0.x} ${mitad + p0.y}C${mitad + medio * Math.cos(p0.angulo)} ${mitad + medio * Math.sin(p0.angulo)} ${mitad + medio * Math.cos(p1.angulo)} ${mitad + medio * Math.sin(p1.angulo)} ${mitad + p1.x} ${mitad + p1.y}`;
        const sabeReq = j.tecnologiasConocidas.includes(r);
        const est = infos.get(id)?.estado;
        const tipo = !sabeReq ? 'rama-lejos' : est === 'conocida' ? 'rama-hecha' : 'rama-lista';
        const activa = elegida !== null && (id === elegida || r === elegida);
        const camino = svgNodo('path', { d, class: `rama ${tipo}${activa ? ' rama-activa' : elegida !== null ? ' rama-tenue' : ''}` });
        if (activa) ramasActivas.push(camino);
        else grupoRamas.append(camino);
      }
    }
    // Las resaltadas al final, para que queden encima de las demás.
    grupoRamas.append(...ramasActivas);
    svg.append(grupoRamas);

    // --- Figuras ---
    const figuras: HTMLElement[] = [];
    for (const id of ids) {
      const t = datos.tecnologias[id];
      const info = infos.get(id);
      const p = disp.puntos.get(id);
      if (t === undefined || info === undefined || p === undefined) continue;
      figuras.push(figura(datos, j, t, info, mitad + p.x, mitad + p.y, id === disp.raiz, requisitos.has(id), abre.has(id), emblema));
    }
    lienzo.replaceChildren(svg, ...figuras);
    lienzo.classList.toggle('arbol-con-elegida', elegida !== null);
  }

  function figura(
    datos: Datos,
    j: SoloLectura<Jugador>,
    t: Tec,
    info: InfoTecnologia,
    x: number,
    y: number,
    esRaiz: boolean,
    esRequisito: boolean,
    laAbre: boolean,
    emblema: string | undefined,
  ): HTMLElement {
    const clases = ['fig', `fig-${info.estado}`, `fig-capa-${t.capa}`];
    if (t.esCumbre === true) clases.push('fig-cumbre');
    if (esRaiz) clases.push('fig-raiz');
    if (info.inspirada) clases.push('fig-inspirada');
    if (t.id === elegida) clases.push('fig-elegida');
    if (esRequisito) clases.push('fig-requisito');
    if (laAbre) clases.push('fig-abre');
    const b = el('button', clases.join(' '));
    b.type = 'button';
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    b.setAttribute('aria-label', `${t.nombre}: ${ETIQUETA_ESTADO[info.estado]}`);
    if (t.id === elegida) b.setAttribute('aria-pressed', 'true');

    const disco = el('span', 'fig-disco');
    disco.style.setProperty('--tema', t.esCumbre === true ? '#b8862a' : COLOR_TEMA[temaTecnologia(t.id)]);
    if (t.capa === 'terreno') disco.style.setProperty('--bioma', colorBioma(datos, t));
    if (t.capa === 'propia') disco.style.setProperty('--pueblo', j.color);
    disco.append(iconoTecnologia(t.id, t.nombre));

    // Arco de progreso (solo la que está en curso): un círculo con trazo cortado (stroke-dasharray).
    if (info.estado === 'en-curso') {
      const frac = Math.min(1, j.progresoInvestigacion / Math.max(1, info.costo));
      const arco = svgNodo('svg', { class: 'fig-arco', viewBox: '0 0 100 100' });
      arco.setAttribute('aria-hidden', 'true');
      const vuelta = 2 * Math.PI * 46;
      arco.append(
        svgNodo('circle', { cx: 50, cy: 50, r: 46, class: 'fig-arco-fondo' }),
        svgNodo('circle', { cx: 50, cy: 50, r: 46, class: 'fig-arco-lleno', 'stroke-dasharray': `${(frac * vuelta).toFixed(1)} ${vuelta.toFixed(1)}` }),
      );
      disco.append(arco);
    }
    if (t.capa === 'propia') disco.append(emblemaSvg(emblema, j.color, 'fig-emblema'));
    if (info.estado === 'conocida') disco.append(el('span', 'fig-marca fig-marca-sabida', '\u2713'));
    if (info.inspirada && info.estado !== 'conocida') disco.append(el('span', 'fig-marca fig-marca-inspirada', `\u2212${porcentajeInspiracion(datos)}%`));
    b.append(disco, el('span', 'fig-nombre', t.nombre));
    if (info.estado === 'investigable' || info.estado === 'en-curso' || info.estado === 'bloqueada') {
      b.append(el('span', 'fig-costo', String(info.costo)));
    }
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      elegir(t.id);
    });
    return b;
  }

  function dibujarDetalle(
    datos: Datos,
    j: SoloLectura<Jugador>,
    t: Tec | undefined,
    info: InfoTecnologia | undefined,
    infos: ReadonlyMap<IdTecnologia, InfoTecnologia>,
  ): void {
    if (t === undefined || info === undefined) {
      detalle.hidden = true;
      detalle.replaceChildren();
      return;
    }
    const nodos: Node[] = [];
    const cabeza = el('div', 'detalle-cabeza');
    const era = datos.eras.find((e) => e.id === t.era)?.nombre ?? t.era;
    const disco = el('span', 'detalle-disco');
    disco.style.background = t.esCumbre === true ? '#b8862a' : COLOR_TEMA[temaTecnologia(t.id)];
    disco.append(iconoTecnologia(t.id, t.nombre));
    const nombre = el('div', 'detalle-titulo');
    const capa = t.capa === 'tronco' ? 'tronco común' : t.capa === 'propia' ? 'de tu pueblo' : 'rama de terreno';
    nombre.append(
      el('div', 'tec-nombre', t.nombre),
      el('div', 'tec-detalle', `${era} · ${NOMBRE_TEMA[temaTecnologia(t.id)]} · ${t.esCumbre === true ? 'cumbre de tu pueblo' : capa}`),
    );
    const cerrarDetalle = el('button', 'detalle-cerrar', '\u00d7');
    cerrarDetalle.type = 'button';
    cerrarDetalle.setAttribute('aria-label', 'Cerrar detalle');
    cerrarDetalle.addEventListener('click', () => elegir(null));
    cabeza.append(disco, nombre, cerrarDetalle);
    nodos.push(cabeza);

    // Estado y costo.
    if (info.estado === 'conocida') {
      nodos.push(el('div', 'detalle-estado detalle-bien', 'Ya la aprendiste.'));
    } else {
      const costo = el('div', 'tec-detalle');
      costo.append(nodoCosto(info), document.createTextNode(` · ${turnosPara(j, info.costo)}`));
      nodos.push(costo);
      if (info.inspirada) {
        nodos.push(el('div', 'detalle-estado detalle-bien', `Inspirada: cuesta ${info.costoBase - info.costo} menos.`));
      } else if (t.inspiracion !== undefined) {
        nodos.push(el('div', 'tec-detalle', `Si controlas ${(datos.recursos[t.inspiracion]?.nombre ?? t.inspiracion).toLowerCase()}, cuesta ${porcentajeInspiracion(datos)} % menos.`));
      }
    }
    if (info.estado === 'bloqueada' && info.motivo !== null) nodos.push(el('div', 'detalle-estado detalle-falta', info.motivo));

    // Requisitos con ✓ / ✗.
    if (t.requisitos.length > 0) {
      const req = el('div', 'detalle-requisitos');
      req.append(el('span', 'tarjeta-etiqueta', 'Pide: '));
      t.requisitos.forEach((r, k) => {
        const sabe = j.tecnologiasConocidas.includes(r);
        if (k > 0) req.append(document.createTextNode(', '));
        req.append(el('span', sabe ? 'req-si' : 'req-no', `${sabe ? '\u2713' : '\u2717'} ${nombreTecnologia(datos, r)}`));
      });
      nodos.push(req);
    }
    if (t.requiereRecurso !== undefined) {
      const nombreR = datos.recursos[t.requiereRecurso]?.nombre ?? t.requiereRecurso;
      nodos.push(el('div', info.faltaRecurso === null ? 'tec-detalle' : 'tec-detalle req-no', `Hay que controlar ${nombreR.toLowerCase()} al elegirla.`));
    }
    const abreNombres = nombresDesbloquea(datos, t);
    if (abreNombres.length > 0) nodos.push(el('div', 'tec-detalle', `Abre: ${abreNombres.join(', ')}`));
    const siguientes = [...infos.keys()].filter((id) => datos.tecnologias[id]?.requisitos.includes(t.id) ?? false);
    if (siguientes.length > 0) nodos.push(el('div', 'tec-detalle', `Lleva a: ${siguientes.map((id) => nombreTecnologia(datos, id)).join(', ')}`));
    if (t.esCumbre === true && t.empujaVictoria !== undefined) nodos.push(el('div', 'tec-detalle', `La cumbre ${TEXTO_VIA[t.empujaVictoria]}.`));
    nodos.push(el('div', 'tec-descripcion', t.descripcion));

    // Botón: solo si el motor la aceptaría (accionesValidas).
    const accion = accionInvestigar(t.id);
    if (accion !== undefined) {
      nodos.push(boton(j.investigacionActual === null ? 'Investigar' : 'Cambiar a esta', null, true, () => f.hacer(accion), 'boton-principal'));
    } else if (info.estado === 'en-curso') {
      nodos.push(el('div', 'detalle-estado detalle-bien', 'La estás investigando.'));
    }
    detalle.replaceChildren(...nodos);
    detalle.hidden = false;
  }

  function abrir(): void {
    fondo.hidden = false;
    elegida = null;
    dibujar();
    vistaInicial(); // después de mostrar: hace falta el tamaño real de la vista
  }
  function cerrar(): void {
    fondo.hidden = true;
    elegida = null;
  }

  return {
    abrir,
    cerrar,
    abierta: () => !fondo.hidden,
    refrescar: () => {
      if (!fondo.hidden) dibujar();
    },
  };
}
