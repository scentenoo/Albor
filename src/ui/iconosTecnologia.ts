// Íconos de las tecnologías, dibujados con código (SVG simple, sin archivos de arte).
// Cada tecnología tiene su propio dibujo en una caja de 0..24 y un TEMA (comida, producción, militar,
// ciencia, mar, cultura) que decide el color del disco en el árbol radial (src/ui/investigacion.ts).
// Los dibujos son formas planas propias de Albor: brotes, piedras, velas, engranajes, faros...
//
// Mini-lenguaje de los dibujos (para no escribir cada elemento SVG a mano):
//   'P:d'        trazo relleno claro          'D:d'        trazo relleno oscuro (detalles)
//   'L:d'        línea clara (sin relleno)    'K:d'        línea oscura fina
//   'C:x y r'    círculo claro relleno        'E:x y r'    círculo oscuro relleno
//   'O:x y r'    aro claro (solo borde)
// Un dibujo es una lista de esas piezas. `d` es el atributo "d" de un <path> de SVG.

export type TemaTecnologia = 'fogon' | 'comida' | 'produccion' | 'militar' | 'ciencia' | 'mar' | 'cultura';

/** Color del disco por tema (paleta de Albor: tonos de tierra, mar y cielo de atardecer). */
export const COLOR_TEMA: Record<TemaTecnologia, string> = {
  fogon: '#c9822f',
  comida: '#5f8f3a',
  produccion: '#93663b',
  militar: '#a84436',
  ciencia: '#3b6f9c',
  mar: '#2a8590',
  cultura: '#80539c',
};

/** Nombre del tema para mostrar en el detalle. */
export const NOMBRE_TEMA: Record<TemaTecnologia, string> = {
  fogon: 'Origen',
  comida: 'Comida',
  produccion: 'Producción',
  militar: 'Defensa y guerra',
  ciencia: 'Saber',
  mar: 'Mar',
  cultura: 'Cultura',
};

interface Icono {
  tema: TemaTecnologia;
  piezas: readonly string[];
}

// Atajos de piezas repetidas (hojitas de brote).
const BROTE_IZQ = (x: number, y: number): string => `M${x} ${y}c-3 0-4-2-4-4 3 0 4 2 4 4Z`;
const BROTE_DER = (x: number, y: number): string => `M${x} ${y}c3 0 4-2 4-4-3 0-4 2-4 4Z`;

const ICONOS: Record<string, Icono> = {
  // --- Tronco común ---
  'fogon-comun': { tema: 'fogon', piezas: ['P:M12 2.5c3 5 6.5 7 6.5 12a6.5 6.5 0 0 1-13 0c0-3 2-5 3.2-7 .8 2 1.2 3 2.8 4 .2-3-.8-6 .5-9Z', 'D:M12 13c1.6 2 2.6 3 2.6 4.6a2.6 2.6 0 0 1-5.2 0c0-1.6 1-2.6 2.6-4.6Z', 'L:M4 22h16'] },
  'surcos-y-semillas': { tema: 'comida', piezas: ['L:M12 20V10', `P:${BROTE_IZQ(12, 12)}`, `P:${BROTE_DER(12, 14)}`, 'L:M4 20.5h16', 'K:M6 22h3M15 22h3'] },
  'marcas-en-el-barro': { tema: 'ciencia', piezas: ['P:M6 3.5h12v17H6Z', 'K:M9 8h6M9 11.5h3M9 15h6M13 11.5h2'] },
  'vigias-y-cercos': { tema: 'militar', piezas: ['L:M6 21V9l2-2.5L10 9v12M14 21V9l2-2.5L18 9v12', 'L:M3 12.5h18M3 17.5h18'] },
  'caminos-de-piedra': { tema: 'produccion', piezas: ['P:M10 3h4l5.5 18h-15Z', 'D:M11.4 6h1.2v3h-1.2ZM11.2 11.5h1.6v3h-1.6ZM11 17h2v3.5h-2Z'] },
  'cuerdas-anudadas': { tema: 'ciencia', piezas: ['L:M3.5 5h17', 'L:M7 5v13M12 5v15M17 5v11', 'C:7 10.5 1.7', 'C:12 14.5 1.7', 'C:17 9 1.7', 'C:12 8.5 1.4'] },
  'leyes-grabadas': { tema: 'cultura', piezas: ['P:M3.5 21V8a4 4 0 0 1 8 0v13ZM12.5 21V8a4 4 0 0 1 8 0v13Z', 'D:M5.5 10h4v1h-4ZM5.5 13.5h4v1h-4ZM14.5 10h4v1h-4ZM14.5 13.5h4v1h-4Z'] },
  'lanzas-de-bronce': { tema: 'militar', piezas: ['L:M5 20L16.5 8.5M19 20L7.5 8.5', 'P:M15 6.5L20.5 3.5 17.5 9ZM9 6.5L3.5 3.5 6.5 9Z'] },
  'cascos-y-velas': { tema: 'mar', piezas: ['P:M2.5 15h19l-3.5 5.5H6Z', 'P:M11.5 2.5v11H4.5Z', 'P:M13 5l6 8.5h-6Z'] },
  'gremios-de-oficio': { tema: 'produccion', piezas: ['P:M4 4.5h10v4.5H4Z', 'P:M8.6 9h2.6l6.6 11-2.2 1.3Z', 'C:18.5 6.5 1.6'] },
  'mapas-del-cielo': { tema: 'ciencia', piezas: ['P:M12 2.5l2.2 5.3 5.8.5-4.4 3.8 1.3 5.6L12 14.8 7.1 17.7l1.3-5.6L4 8.3l5.8-.5Z', 'C:4.5 20 1', 'C:12 21 1.2', 'C:19.5 20 1'] },
  'arcos-tensados': { tema: 'militar', piezas: ['L:M8 3c8 4 8 14 0 18', 'K:M8 3v18', 'L:M3.5 12h14', 'P:M20.5 12l-4-2.5v5Z'] },
  'ruedas-dentadas': { tema: 'produccion', piezas: ['O:12 12 5', 'L:M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1', 'C:12 12 1.6'] },
  'letras-de-molde': { tema: 'cultura', piezas: ['P:M2.5 6c3-1.2 6-1.2 9 1v13c-3-2-6-2-9-1ZM12.5 7c3-2.2 6-2.2 9-1v13c-3-1-6-1-9 1Z', 'K:M4.5 9.5h5M4.5 12.5h5M14.5 9.5h5M14.5 12.5h5'] },
  'polvora-negra': { tema: 'militar', piezas: ['C:10.5 14.5 6', 'L:M14.5 9.5l3-3', 'P:M19.5 2.5l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8Z', 'E:8.5 12.5 1.4'] },
  'mecanica-celeste': { tema: 'ciencia', piezas: ['C:12 12 3', 'O:12 12 8', 'C:17.7 6.3 2.2', 'C:5.6 16.8 1.3'] },

  // --- Ramas de terreno ---
  agricultura: { tema: 'comida', piezas: ['L:M12 21.5V5', `P:${BROTE_IZQ(12, 8)}`, `P:${BROTE_DER(12, 8)}`, `P:${BROTE_IZQ(12, 13)}`, `P:${BROTE_DER(12, 13)}`, `P:${BROTE_IZQ(12, 18)}`, `P:${BROTE_DER(12, 18)}`] },
  doma: { tema: 'militar', piezas: ['L:M7 4v8a5 5 0 0 0 10 0V4', 'E:7 7 .9', 'E:17 7 .9', 'C:12 20.5 1.2'] },
  mineria: { tema: 'produccion', piezas: ['L:M4 9.5c4-5.5 12-5.5 16 0', 'P:M11 6.5h2V21h-2Z'] },
  fundicion: { tema: 'produccion', piezas: ['P:M4.5 12h15l-2 8.5h-11Z', 'P:M12 2.5c2 3 3.2 4.2 3.2 6.2a3.2 3.2 0 0 1-6.4 0c0-2 1.2-3.2 3.2-6.2Z', 'D:M7 15h10v1.2H7Z'] },
  pesca: { tema: 'mar', piezas: ['P:M2.5 12c3.5-5.5 10.5-5.5 14.5 0-4 5.5-11 5.5-14.5 0Z', 'P:M16 12l5.5-4.5v9Z', 'E:7 11 1.1'] },
  navegacion: { tema: 'mar', piezas: ['O:12 12 8.5', 'P:M12 4.5l2.3 7.5-2.3 7.5-2.3-7.5Z', 'E:12 12 1.2'] },
  recoleccion: { tema: 'comida', piezas: ['P:M3.5 11h17l-2.2 9.5H5.7Z', 'C:8.5 8 2.2', 'C:13.5 6.8 2.2', 'C:17 9.2 1.8', 'D:M5.5 14h13v1.2h-13Z'] },
  rituales: { tema: 'cultura', piezas: ['P:M15 3a9 9 0 1 0 6 15.5A7.5 7.5 0 0 1 15 3Z', 'C:6 6 1.2', 'C:9.5 3.5 .9', 'C:19.5 6 1'] },
  trueque: { tema: 'produccion', piezas: ['L:M4 8h14M14 4l4 4-4 4', 'L:M20 16H6M10 12l-4 4 4 4'] },

  // --- Avelí (mar) ---
  redes: { tema: 'mar', piezas: ['L:M4 6l14 14M4 12l8 8M10 4l10 10M20 6L6 20M20 12l-8 8M14 4L4 14', 'O:12 12 9'] },
  'canoas-de-balancin': { tema: 'mar', piezas: ['P:M2 14h20c-2 3-5 4.5-10 4.5S4 17 2 14Z', 'L:M6 14V9.5M18 14V9.5M4 9.5h16', 'L:M16 3l-4 9'] },
  salinas: { tema: 'comida', piezas: ['P:M2.5 20l5-7 4 4 3.5-5.5 6.5 8.5Z', 'P:M12 3.5l3 2v3.5l-3 2-3-2V5.5Z', 'K:M12 3.5V11'] },
  faros: { tema: 'mar', piezas: ['P:M9 21.5l1.5-13h3l1.5 13Z', 'P:M9 6.5h6v2H9ZM10 3h4v3.5h-4Z', 'L:M3.5 4.5l3.5 1.5M20.5 4.5L17 6', 'D:M10 14h4v1.5h-4Z'] },
  astilleros: { tema: 'produccion', piezas: ['L:M3.5 10c2.5 7 14.5 7 17 0', 'L:M8 13.5V5M12 15V4M16 13.5V5', 'K:M2 21h20'] },
  nacar: { tema: 'cultura', piezas: ['P:M12 20.5L3.5 10a8.5 6.5 0 0 1 17 0Z', 'K:M12 20.5L7.5 8M12 20.5V6.5M12 20.5L16.5 8', 'C:12 21.5 1.2'] },
  'rutas-de-las-mareas': { tema: 'mar', piezas: ['L:M3 7c3-3 6 3 9 0s6 3 9 0M3 12.5c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0'] },
  'flota-mercante': { tema: 'produccion', piezas: ['P:M2.5 14h19l-3.5 5.5H6Z', 'P:M5.5 4.5h5.5v8H5.5ZM13 4.5h5.5v8H13Z', 'E:15.75 8.5 1.3'] },
  'cartas-estelares': { tema: 'ciencia', piezas: ['P:M5 4.5h12a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2Z', 'D:M12 7.5l1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 13.7 9.5 15.1l.6-2.8-2.1-1.9 2.8-.3Z'] },
  'puertos-libres': { tema: 'produccion', piezas: ['L:M12 5.5V20M8 8.5h8M5 14a7 7 0 0 0 14 0', 'O:12 4 1.8'] },
  'casco-de-hierro': { tema: 'militar', piezas: ['P:M2 13.5h20l-3 6H5Z', 'P:M9 8h6v5.5H9Z', 'L:M12 3v5', 'E:7 16.3 .9', 'E:12 16.3 .9', 'E:17 16.3 .9'] },
  'el-gran-faro': { tema: 'mar', piezas: ['P:M8.5 22L10 8.5h4L15.5 22Z', 'P:M9 4h6v4.5H9Z', 'L:M2.5 3l4.5 2.5M21.5 3L17 5.5M2 9h4.5M22 9h-4.5', 'D:M10.2 14h3.6v1.5h-3.6ZM9.8 18h4.4v1.5H9.8Z'] },

  // --- Kauri (selva) ---
  herbolaria: { tema: 'comida', piezas: ['P:M4 12.5h16a8 7.5 0 0 1-16 0Z', 'P:M10.5 11.5c-4-1-5-5-4-8 4 1 5 5 4 8Z', 'L:M14 11.5l5-7'] },
  'senderos-ocultos': { tema: 'militar', piezas: ['P:M5.5 18.5a2 3 0 1 0 4 0a2 3 0 1 0-4 0ZM13.5 12a2 3 0 1 0 4 0a2 3 0 1 0-4 0ZM6.5 5.5a1.6 2.4 0 1 0 3.2 0a1.6 2.4 0 1 0-3.2 0Z'] },
  tallado: { tema: 'cultura', piezas: ['P:M7 3h10v18H7Z', 'D:M9 6.5h2v2.2H9ZM13 6.5h2v2.2h-2ZM10 13.5h4v2h-4ZM7 11h10v1H7ZM7 18h10v1H7Z'] },
  remedios: { tema: 'ciencia', piezas: ['P:M10 3h4v6l5 10a1.5 1.5 0 0 1-1.3 2.2H6.3A1.5 1.5 0 0 1 5 19l5-10Z', 'D:M7.2 15.5h9.6l1.6 3.4H5.6Z', 'K:M9 3h6'] },
  cerbatanas: { tema: 'militar', piezas: ['L:M3.5 19.5L17 7', 'P:M17 6.5L21 3l-1.2 4.8Z', 'C:3.5 19.5 1.6'] },
  'aldeas-en-los-arboles': { tema: 'produccion', piezas: ['C:12 8.5 6.5', 'P:M10.8 13h2.4v8.5h-2.4Z', 'D:M8.8 8l3.2-3.2L15.2 8v3.2H8.8Z', 'L:M6 21.5h12'] },
  'jardines-medicinales': { tema: 'comida', piezas: ['C:12 6 3', 'C:18 12 3', 'C:12 18 3', 'C:6 12 3', 'E:12 12 2.5'] },
  'guardianes-del-bosque': { tema: 'militar', piezas: ['P:M12 2.5l8 3v6.5c0 5-4 8-8 9.5-4-1.5-8-4.5-8-9.5V5.5Z', 'D:M12 17.5c-3-2-3-6.5 0-10.5 3 4 3 8.5 0 10.5Z'] },
  'tintes-de-la-selva': { tema: 'cultura', piezas: ['P:M8 3.5c3 4 4.2 6 4.2 8.3a4.2 4.2 0 0 1-8.4 0c0-2.3 1.2-4.3 4.2-8.3Z', 'P:M17 9c2.2 3 3.2 4.2 3.2 6.2a3.2 3.2 0 0 1-6.4 0c0-2 1-3.2 3.2-6.2Z', 'L:M3 21.5h18'] },
  farmacopea: { tema: 'ciencia', piezas: ['P:M4.5 9h5.5v12H4.5ZM5.8 5h3v4h-3ZM14 12h5.5v9H14ZM15.3 8.5h3V12h-3Z', 'D:M4.5 14h5.5v1.5H4.5ZM14 16h5.5v1.5H14Z'] },
  'biblioteca-viva': { tema: 'ciencia', piezas: ['P:M3.5 13h17v8h-17Z', 'D:M3.5 16.3h17v1.2h-17Z', 'L:M12 13V5.5', `P:${BROTE_IZQ(12, 8)}`, `P:${BROTE_DER(12, 9)}`] },
  'el-arbol-del-consejo': { tema: 'cultura', piezas: ['P:M12 2a7 6 0 0 1 7 6 5 4.5 0 0 1-2 8.5H7a5 4.5 0 0 1-2-8.5 7 6 0 0 1 7-6Z', 'P:M10.5 15h3v7h-3Z', 'L:M6 22c2-1 4-1.5 6-1.5s4 .5 6 1.5', 'E:9 9 1', 'E:15 9 1', 'E:12 12 1'] },

  // --- Tarqa (montaña) ---
  terrazas: { tema: 'comida', piezas: ['P:M2.5 21h19v-3.2h-19ZM5 16.3h14v-3.2H5ZM8 11.6h8V8.4H8Z', 'C:12 5.3 1.9'] },
  'vigias-de-altura': { tema: 'militar', piezas: ['P:M1.5 21.5l8-11 4 5 2-2 7 8Z', 'P:M14 4.5h4v7h-4ZM13 3h6v2h-6Z', 'E:16 7.5 .9'] },
  canteros: { tema: 'produccion', piezas: ['P:M2.5 14h8.5v6.5H2.5ZM12 14h9.5v6.5H12ZM6.5 7.5H17V13H6.5Z', 'L:M17 3l3.5 3.5'] },
  'bronce-fundido': { tema: 'produccion', piezas: ['P:M3.5 5.5h9.5l-1.5 7h-6.5Z', 'P:M16 13.5c2 3 3.2 4.2 3.2 5.7a3.2 3.2 0 0 1-6.4 0c0-1.5 1.2-2.7 3.2-5.7Z', 'L:M12 9l3.5 4'] },
  'puentes-colgantes': { tema: 'produccion', piezas: ['L:M3 6c5 9 13 9 18 0', 'L:M3 4.5v15M21 4.5v15', 'L:M2 15h20', 'K:M7.5 11v4M12 12.6V15M16.5 11v4'] },
  'guardia-de-paso': { tema: 'militar', piezas: ['P:M4 15.5a8 8 0 0 1 16 0v3H4Z', 'P:M11 2.5h2V8h-2Z', 'D:M6 15.5h12V17H6Z', 'D:M11.3 9h1.4v6.5h-1.4Z'] },
  'acero-templado': { tema: 'militar', piezas: ['P:M11 2l1-1 1 1v13h-2Z', 'P:M6.5 15h11v2h-11Z', 'P:M11 17h2v4h-2Z', 'C:12 21.8 1.3'] },
  'fortalezas-de-roca': { tema: 'militar', piezas: ['P:M3.5 21.5V9h3v2.2h2.3V9h2.4v2.2h2.3V9h2.4v2.2h2.3V9h3v12.5Z', 'D:M9.8 21.5v-4a2.2 2.2 0 0 1 4.4 0v4Z'] },
  'minas-profundas': { tema: 'produccion', piezas: ['P:M2.5 21.5V12a9.5 9.5 0 0 1 19 0v9.5Z', 'D:M7 21.5v-8a5 5 0 0 1 10 0v8Z', 'K:M7 21.5h10'] },
  'hornos-altos': { tema: 'produccion', piezas: ['P:M4.5 21.5V11h15v10.5ZM14 5h3.2v6H14Z', 'D:M9.5 21.5c0-3 2.5-4.2 2.5-6.2 1.2 2 2.5 3.2 2.5 6.2Z', 'C:15.6 2.8 1.3'] },
  tuneles: { tema: 'produccion', piezas: ['P:M1.5 21.5l8.5-15 3 4 2-2 7.5 13Z', 'D:M7.5 21.5v-3a4.5 4.5 0 0 1 9 0v3Z'] },
  'la-gran-forja': { tema: 'produccion', piezas: ['P:M3.5 10h14.5c0 3-2 4.2-5 4.2v2.8h3v3.5H7v-3.5h3v-2.8c-3.5 0-6.5-1.2-6.5-4.2Z', 'P:M15 1.8l4.5 2.2-1.6 2.8-4.5-2.2Z', 'L:M15.6 5.5L12 10', 'C:20.5 9 1'] },
};

const SVG = 'http://www.w3.org/2000/svg';
const CLARO = '#fff6e6';
const OSCURO = 'rgba(33, 26, 20, 0.62)';

/** Tema de una tecnología (desconocida → 'cultura', solo para que se dibuje algo). */
export function temaTecnologia(id: string): TemaTecnologia {
  return ICONOS[id]?.tema ?? 'cultura';
}

/** ¿Tiene dibujo propio? (las pruebas o la vitrina pueden revisar que no falte ninguno). */
export function tieneIcono(id: string): boolean {
  return ICONOS[id] !== undefined;
}

/** Un elemento SVG con sus atributos (createElementNS = crear la etiqueta en el "idioma" de SVG). */
function nodo(tag: string, attrs: Record<string, string>): SVGElement {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

/** Traduce una pieza del mini-lenguaje a un elemento SVG. */
function pieza(p: string): SVGElement {
  const tipo = p[0];
  const resto = p.slice(2);
  const linea = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  if (tipo === 'C' || tipo === 'E' || tipo === 'O') {
    const [cx = '12', cy = '12', r = '1'] = resto.split(' ');
    if (tipo === 'O') return nodo('circle', { cx, cy, r, ...linea, stroke: CLARO, 'stroke-width': '2.2' });
    return nodo('circle', { cx, cy, r, fill: tipo === 'C' ? CLARO : OSCURO });
  }
  if (tipo === 'L') return nodo('path', { d: resto, ...linea, stroke: CLARO, 'stroke-width': '2.2' });
  if (tipo === 'K') return nodo('path', { d: resto, ...linea, stroke: OSCURO, 'stroke-width': '1.3' });
  return nodo('path', { d: resto, fill: tipo === 'D' ? OSCURO : CLARO });
}

/**
 * Dibujo de la tecnología en un <svg> de 24×24 (sin fondo: el disco de color lo pone quien lo usa).
 * Si la tecnología no tiene dibujo propio, se muestra la inicial de `nombre`.
 */
export function iconoTecnologia(id: string, nombre: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'tec-icono');
  const icono = ICONOS[id];
  if (icono !== undefined) {
    for (const p of icono.piezas) svg.append(pieza(p));
  } else {
    const t = nodo('text', { x: '12', y: '17', 'text-anchor': 'middle', 'font-size': '14', 'font-weight': '800', fill: CLARO });
    t.textContent = (nombre.trim()[0] ?? '?').toUpperCase();
    svg.append(t);
  }
  return svg;
}
