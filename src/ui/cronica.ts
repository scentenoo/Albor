// Gráficas de la crónica (etapa 6, UI1): SVG hecho a mano, sin librerías.
// Dos partes:
// - `seriesCronica` y `svgGrafica`: funciones PURAS (sin DOM) que arman los datos y el texto del SVG.
//   Así la escala se puede probar en Node sin pantalla (como una función de matplotlib que devuelve
//   el dibujo como texto en vez de mostrarlo).
// - `crearGraficaCronica`: el componente con los 5 botones de variable y la leyenda que resalta un
//   pueblo al tocarlo (en el iPad no hay "pasar el mouse por encima").
// Mirar la crónica no cambia el estado.
import type { EstadisticasJugador, EstadoJuego, IdJugador, SoloLectura } from '../engine/types.ts';
import { el } from './dom.ts';

/** Las 5 variables que se grafican (contratos.md, "Crónica: qué se registra"). */
export type VariableGrafica = 'poblacion' | 'ciencia' | 'oro' | 'territorio' | 'fuerzaMilitar';

export const VARIABLES_GRAFICA: readonly { id: VariableGrafica; nombre: string }[] = [
  { id: 'poblacion', nombre: 'Población' },
  { id: 'ciencia', nombre: 'Ciencia' },
  { id: 'oro', nombre: 'Oro' },
  { id: 'territorio', nombre: 'Territorio' },
  { id: 'fuerzaMilitar', nombre: 'Fuerza militar' },
];

/** Una línea de la gráfica: un pueblo. `valores[k]` va con `turnos[k]` (null = no hay dato ese turno). */
export interface SerieGrafica {
  id: IdJugador;
  nombre: string;
  color: string;
  /** La tuya se dibuja más gruesa. */
  mia: boolean;
  /**
   * Cómo es la línea: 'continua' para la primera vez que sale un pueblo; 'rayas' y 'puntos' para sus
   * repeticiones (Avelí / Avelí de las Islas tienen colores casi iguales). La leyenda usa lo mismo.
   * Sin valor = continua.
   */
  trazo?: TrazoSerie;
  valores: (number | null)[];
}

export type TrazoSerie = 'continua' | 'rayas' | 'puntos';
const TRAZOS: readonly TrazoSerie[] = ['continua', 'rayas', 'puntos'];
/** stroke-dasharray de cada trazo (con puntas redondas, '1 7' se ve como puntos). */
const GUIONES: Record<TrazoSerie, string | null> = { continua: null, rayas: '12 7', puntos: '1 8' };

export interface DatosGrafica {
  /** Eje x: el `turno` de cada foto, en orden. */
  turnos: number[];
  series: SerieGrafica[];
}

/**
 * Qué pueblos se dibujan (contrato, "Qué pueblos se dibujan"): con la partida terminada, todos;
 * mientras sigue, solo tú y tus conocidos. En el orden de `ordenJugadores` (tú primero).
 */
export function pueblosVisibles(estado: SoloLectura<EstadoJuego>, yo: IdJugador): IdJugador[] {
  const terminada = estado.final.estado === 'terminada';
  const conocidos = new Set(estado.jugadores[yo]?.conocidos ?? []);
  const ids = estado.ordenJugadores.filter((id) => terminada || id === yo || conocidos.has(id));
  // Tú primero: tu línea queda en la leyenda a la izquierda.
  return [...ids.filter((id) => id === yo), ...ids.filter((id) => id !== yo)];
}

/** Arma las series de una variable a partir de `estado.cronica.turnos`. */
export function seriesCronica(estado: SoloLectura<EstadoJuego>, yo: IdJugador, variable: VariableGrafica): DatosGrafica {
  const fotos = estado.cronica.turnos;
  const turnos = fotos.map((f) => f.turno);
  const series: SerieGrafica[] = [];
  /** Cuántas veces salió ya cada pueblo (≈ collections.Counter). */
  const vecesPueblo = new Map<string, number>();
  const coloresUsados: string[] = [];
  for (const id of pueblosVisibles(estado, yo)) {
    const j = estado.jugadores[id];
    if (j === undefined) continue;
    const vez = vecesPueblo.get(j.pueblo) ?? 0;
    vecesPueblo.set(j.pueblo, vez + 1);
    // Un color casi igual a otro ya dibujado (aunque sea de otro pueblo) también cambia de trazo.
    const color = colorSeguro(j.color);
    const parecido = coloresUsados.filter((c) => distanciaColor(c, color) < UMBRAL_PARECIDO).length;
    coloresUsados.push(color);
    const trazo = TRAZOS[Math.min(TRAZOS.length - 1, Math.max(vez, parecido))]!;
    const valores = fotos.map((f) => {
      const s: SoloLectura<EstadisticasJugador> | undefined = f.porJugador[id];
      return s === undefined ? null : s[variable];
    });
    series.push({ id, nombre: id === yo ? `${j.nombre} (tú)` : j.nombre, color: trazo === 'continua' ? color : otroTono(color, Math.max(vez, parecido)), mia: id === yo, trazo, valores });
  }
  return { turnos, series };
}

// --- Escala -----------------------------------------------------------------------------------

/**
 * Paso "redondo" (1, 2, 2,5 o 5 × 10^k) para que el eje tenga a lo sumo 4 marcas sobre el 0.
 * `minimo` evita pasos de 0,1 cuando los números son chicos (población 3 → marcas 0, 1, 2, 3).
 */
export function pasoRedondo(rango: number, minimo = 1): number {
  if (!(rango > 0)) return minimo;
  const bruto = rango / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const paso = m * potencia;
    if (paso >= bruto) return Math.max(minimo, paso);
  }
  return Math.max(minimo, 10 * potencia);
}

/** Eje y de 0 al máximo de lo que se dibuja, redondeado hacia arriba al paso. Nunca negativo. */
export function escalaY(maximo: number): { tope: number; marcas: number[] } {
  const max = Math.max(0, maximo);
  const paso = pasoRedondo(max);
  const tope = max === 0 ? paso : Math.ceil(max / paso - 1e-9) * paso;
  const marcas: number[] = [];
  for (let v = 0; v <= tope + 1e-9; v += paso) marcas.push(Math.round(v * 100) / 100);
  return { tope, marcas };
}

/** Marcas del eje x: el primer turno, el último y 1–2 redondos en medio. */
export function marcasX(desde: number, hasta: number): number[] {
  if (hasta <= desde) return [desde];
  const paso = pasoRedondo(hasta - desde);
  const marcas = [desde];
  for (let t = Math.ceil((desde + paso * 0.5) / paso) * paso; t < hasta - paso * 0.5; t += paso) marcas.push(t);
  marcas.push(hasta);
  return marcas.length > 5 ? [desde, marcas[2]!, hasta] : marcas;
}

/** Número corto para el eje: 1200 → "1,2 mil"; 2,5 → "2,5" (coma decimal, como en español). */
function numeroCorto(v: number): string {
  const corto = v >= 10000 ? `${Math.round(v / 100) / 10} mil` : String(Math.round(v * 10) / 10);
  return corto.replace('.', ',');
}

/** Solo colores "#rgb" o "#rrggbb": el color viene del estado y va dentro del texto del SVG. */
export function colorSeguro(c: string): string {
  return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(c) ? c : '#cccccc';
}

/** "#abc" o "#aabbcc" → [r, g, b] de 0 a 255. */
function rgb(c: string): [number, number, number] {
  const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Distancia simple entre dos colores (euclídea en RGB, 0 a ~441). */
export function distanciaColor(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}
/** Por debajo de esto, dos líneas se confunden en el iPad (medido a ojo con los amarillos de Avelí). */
export const UMBRAL_PARECIDO = 70;

/**
 * Otro tono del mismo color para una repetición: la 1.ª se aclara hacia el blanco, la 2.ª se oscurece
 * (así el pueblo sigue reconociéndose por su color, pero no se confunde con el primero).
 */
export function otroTono(c: string, vez: number): string {
  const [r, g, b] = rgb(c);
  const mezcla = (x: number): number => (vez % 2 === 1 ? Math.round(x + (255 - x) * 0.45) : Math.round(x * 0.62));
  return `#${[r, g, b].map((x) => mezcla(x).toString(16).padStart(2, '0')).join('')}`;
}

// --- SVG --------------------------------------------------------------------------------------

export interface OpcionesGrafica {
  /** Pueblo resaltado (tocado en la leyenda): su línea encima y las otras tenues. null = ninguno. */
  resaltado?: IdJugador | null;
  /** Línea vertical punteada en ese turno (el de turnoDecisivo). null = sin línea. */
  turnoMarcado?: number | null;
}

/** Tamaño lógico del dibujo (viewBox). En pantalla se estira al 100 % del ancho. */
export const ANCHO_SVG = 600;
export const ALTO_SVG = 300;
const MARGEN = { izq: 52, der: 14, arriba: 14, abajo: 34 };

/**
 * Texto del SVG de la gráfica (función pura). Con 0 o 1 foto devuelve null: la UI muestra
 * "Todavía no hay turnos para graficar.".
 */
export function svgGrafica(d: DatosGrafica, op: OpcionesGrafica = {}): string | null {
  if (d.turnos.length < 2) return null;
  const x0 = d.turnos[0]!;
  const x1 = d.turnos[d.turnos.length - 1]!;
  let maximo = 0;
  for (const s of d.series) for (const v of s.valores) if (v !== null && v > maximo) maximo = v;
  const { tope, marcas } = escalaY(maximo);

  const anchoUtil = ANCHO_SVG - MARGEN.izq - MARGEN.der;
  const altoUtil = ALTO_SVG - MARGEN.arriba - MARGEN.abajo;
  // De turno/valor a coordenadas del dibujo (y crece hacia abajo en SVG, por eso se resta).
  const px = (t: number): number => MARGEN.izq + ((t - x0) / (x1 - x0)) * anchoUtil;
  const py = (v: number): number => MARGEN.arriba + altoUtil - (Math.max(0, v) / tope) * altoUtil;
  const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();

  const partes: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" class="grafica-svg" viewBox="0 0 ${ANCHO_SVG} ${ALTO_SVG}" width="100%" preserveAspectRatio="xMidYMid meet" role="img">`,
  ];
  // Rejilla y marcas del eje y.
  for (const v of marcas) {
    const y = r1(py(v));
    partes.push(`<line class="grafica-rejilla" x1="${MARGEN.izq}" x2="${ANCHO_SVG - MARGEN.der}" y1="${y}" y2="${y}"/>`);
    partes.push(`<text class="grafica-eje" x="${MARGEN.izq - 8}" y="${y}" text-anchor="end" dominant-baseline="middle">${numeroCorto(v)}</text>`);
  }
  // Marcas del eje x (turnos).
  for (const t of marcasX(x0, x1)) {
    partes.push(`<text class="grafica-eje" x="${r1(px(t))}" y="${ALTO_SVG - 10}" text-anchor="middle">${t}</text>`);
  }
  // Turno decisivo: línea vertical punteada (solo si cae dentro de lo dibujado).
  const tm = op.turnoMarcado ?? null;
  if (tm !== null && tm >= x0 && tm <= x1) {
    const x = r1(px(tm));
    // Claro y con guiones cortos: no se confunde con las líneas de rayas de los pueblos repetidos.
    partes.push(`<line class="grafica-decisivo" x1="${x}" x2="${x}" y1="${MARGEN.arriba}" y2="${MARGEN.arriba + altoUtil}" stroke-dasharray="3 5"/>`);
    // Etiqueta arriba, del lado donde quepa.
    const ladoDerecho = Number(x) < ANCHO_SVG - 120;
    partes.push(`<text class="grafica-decisivo-texto" x="${ladoDerecho ? Number(x) + 6 : Number(x) - 6}" y="${MARGEN.arriba + 12}" text-anchor="${ladoDerecho ? 'start' : 'end'}">turno ${tm}</text>`);
  }
  // Las líneas: primero las normales, después la tuya y al final la resaltada (queda encima).
  const resaltado = op.resaltado ?? null;
  const orden = [...d.series].sort((a, b) => peso(a, resaltado) - peso(b, resaltado));
  for (const s of orden) {
    // Un tramo por cada racha de datos seguidos (si falta un turno, la línea se corta).
    const tramos: string[][] = [[]];
    s.valores.forEach((v, k) => {
      if (v === null) tramos.push([]);
      else tramos[tramos.length - 1]!.push(`${r1(px(d.turnos[k]!))},${r1(py(v))}`);
    });
    const tenue = resaltado !== null && s.id !== resaltado;
    const grosor = s.id === resaltado ? 5 : s.mia ? 4 : 2.5;
    for (const t of tramos) {
      if (t.length === 0) continue;
      const puntos = t.length === 1 ? `${t[0]} ${t[0]}` : t.join(' ');
      const guiones = GUIONES[s.trazo ?? 'continua'];
      partes.push(
        `<polyline class="grafica-linea" points="${puntos}" fill="none" stroke="${colorSeguro(s.color)}" stroke-width="${grosor}" stroke-linejoin="round" stroke-linecap="round"${guiones !== null ? ` stroke-dasharray="${guiones}"` : ''} opacity="${tenue ? 0.22 : 1}"/>`,
      );
    }
  }
  partes.push('</svg>');
  return partes.join('');
}

/** Orden de dibujo: 0 = abajo. La resaltada siempre arriba; la tuya sobre las demás. */
function peso(s: SerieGrafica, resaltado: IdJugador | null): number {
  if (s.id === resaltado) return 2;
  return s.mia ? 1 : 0;
}

// --- Componente (DOM) -------------------------------------------------------------------------

export interface OpcionesComponente {
  /** Turno de la línea punteada (de turnoDecisivo, en la siguiente ronda). */
  turnoMarcado?: number | null;
  /** Variable al abrir. */
  variable?: VariableGrafica;
}

/**
 * Bloque "Gráfica": 5 botones grandes de variable, el dibujo y la leyenda. Tocar un pueblo de la
 * leyenda resalta su línea; tocarlo otra vez lo apaga.
 */
export function crearGraficaCronica(estado: SoloLectura<EstadoJuego>, yo: IdJugador, op: OpcionesComponente = {}): HTMLElement {
  const caja = el('div', 'grafica');
  let variable: VariableGrafica = op.variable ?? 'poblacion';
  let resaltado: IdJugador | null = null;

  const selector = el('div', 'grafica-variables');
  selector.setAttribute('role', 'tablist');
  const dibujo = el('div', 'grafica-dibujo');
  const leyenda = el('div', 'grafica-leyenda');
  caja.append(selector, dibujo, leyenda);

  const botonesVariable = VARIABLES_GRAFICA.map((v) => {
    const b = el('button', 'grafica-variable', v.nombre);
    b.type = 'button';
    b.dataset.variable = v.id;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      variable = v.id;
      pintar();
    });
    selector.append(b);
    return b;
  });

  function pintar(): void {
    for (const b of botonesVariable) {
      const activa = b.dataset.variable === variable;
      b.classList.toggle('grafica-variable-activa', activa);
      b.setAttribute('aria-selected', activa ? 'true' : 'false');
    }
    const d = seriesCronica(estado, yo, variable);
    const svg = svgGrafica(d, { resaltado, turnoMarcado: op.turnoMarcado ?? null });
    if (svg === null) {
      dibujo.replaceChildren(el('div', 'pantalla-nota grafica-vacia', 'Todavía no hay turnos para graficar.'));
    } else {
      // El texto lo armamos nosotros (números y colores revisados); los nombres van en la leyenda HTML.
      dibujo.innerHTML = svg;
    }
    leyenda.replaceChildren(
      ...d.series.map((s) => {
        const b = el('button', `grafica-pueblo${s.id === resaltado ? ' grafica-pueblo-activo' : ''}${resaltado !== null && s.id !== resaltado ? ' grafica-pueblo-tenue' : ''}`);
        b.type = 'button';
        // Muestra de la línea (color y trazo, como en la gráfica): así se distinguen los repetidos.
        const muestra = el('span', `grafica-muestra${s.mia ? ' grafica-muestra-mia' : ''}`);
        const guiones = GUIONES[s.trazo ?? 'continua'];
        muestra.innerHTML = `<svg viewBox="0 0 34 14" width="34" height="14" aria-hidden="true"><line x1="4" y1="7" x2="30" y2="7" stroke="${colorSeguro(s.color)}" stroke-width="${s.mia ? 5 : 4}" stroke-linecap="round"${guiones !== null ? ` stroke-dasharray="${s.trazo === 'rayas' ? '8 5' : '1 6'}"` : ''}/></svg>`;
        b.append(muestra, el('span', 'grafica-pueblo-nombre', s.nombre));
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          resaltado = resaltado === s.id ? null : s.id;
          pintar();
        });
        return b;
      }),
    );
  }

  pintar();
  return caja;
}
