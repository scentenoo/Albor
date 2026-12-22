// Reglas de las capas de pantalla (docs/contratos.md, "Mapa en pantalla: render y UI"):
// - src/render solo importa types.ts, hex.ts, niebla.ts, investigacion.ts (etapa 4), caminos.ts (etapa 4c), Three.js
//   y otros archivos de src/render.
// - src/ui (y src/main.ts) además pueden importar motor.ts, rendimiento.ts (desde la etapa 3, para las
//   tarjetas de ciudad y los precios) y src/data/index.ts (y sus .css). src/render NO importa rendimiento.ts.
//   Etapa 6: la UI también puede importar guardado.ts y cronica.ts.
// - Ni render ni UI cambian campos del estado: solo el motor crea estados nuevos.
// - Ni render ni UI usan Math.random (lo decorativo se deriva de la semilla o del índice).
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { limpiarCodigo } from './utiles/codigo.ts';

// import.meta.glob (de Vite): lee los archivos como texto al compilar. Ver reglas-motor.test.ts.
const fuentesRender = import.meta.glob<string>('../src/render/**/*.ts', { query: '?raw', import: 'default', eager: true });
const fuentesUi = import.meta.glob<string>(['../src/ui/**/*.ts', '../src/main.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

// -----------------------------------------------------------------------------
// Imports
// -----------------------------------------------------------------------------

/**
 * Ruta del import relativa a la raíz del repo y sin extensión .ts/.js ("src/engine/hex").
 * `archivo` es la clave del glob ("../src/render/mapa.ts", relativa a tests/). Paquetes
 * ("three", "three/addons/...") se devuelven tal cual.
 */
function resolverImport(archivo: string, ruta: string): string {
  if (!ruta.startsWith('.')) return ruta;
  // posix.join normaliza "..": como os.path.normpath(os.path.join(...)) en Python.
  const absoluta = posix.join('tests', posix.dirname(archivo), ruta);
  return absoluta.replace(/\.(ts|js)$/, '');
}

const esThree = (r: string): boolean => r === 'three' || r.startsWith('three/');
// Etapa 4 (decisión del integrador): investigacion.ts es de solo lectura y lo pueden importar
// render (eraDeJugador para techos y unidades) y UI (pantalla del árbol).
// Etapa 4c (contratos.md, "Render y UI" del formato 5): caminos.ts también (tieneCamino, tienePuerto…).
const PERMITIDOS_RENDER = ['src/engine/types', 'src/engine/hex', 'src/engine/niebla', 'src/engine/investigacion', 'src/engine/caminos'];
// Etapa 5 (types.ts, ApiDiplomacia/ApiVictorias/ApiEventos/ApiIA: "la UI los usa"): diplomacia.ts, victorias.ts,
// eventos.ts y la IA (src/engine/ai/index.ts, que la UI carga con import.meta.glob para el turno rival).
const PERMITIDOS_UI_EXTRA = [
  'src/engine/motor', 'src/engine/rendimiento', 'src/data/index', 'src/data',
  'src/engine/diplomacia', 'src/engine/victorias', 'src/engine/eventos', 'src/engine/ai/index',
  // Etapa 6 (types.ts, ApiGuardado/ApiCronica): guardar/cargar partida y la crónica.
  'src/engine/guardado', 'src/engine/cronica',
];

function importPermitido(capa: 'render' | 'ui', r: string): boolean {
  if (esThree(r) || PERMITIDOS_RENDER.includes(r) || r.startsWith('src/render/')) return true;
  if (capa === 'render') return false;
  return PERMITIDOS_UI_EXTRA.includes(r) || r.startsWith('src/ui/') || r.endsWith('.css');
}

/** Imports no permitidos de un archivo (import, import type, export … from, import('…')). */
function importsProhibidos(capa: 'render' | 'ui', archivo: string, codigo: string): string[] {
  const sinComentarios = limpiarCodigo(codigo, false);
  const reImport = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])([^'"`]+)\1/g;
  const salida: string[] = [];
  for (const m of sinComentarios.matchAll(reImport)) {
    const r = resolverImport(archivo, m[2]!);
    if (!importPermitido(capa, r)) salida.push(`importa '${m[2]!}'`);
  }
  // Etapa 5: import.meta.glob('…') (de Vite) también es un import; el patrón se revisa igual.
  const reGlob = /\bimport\.meta\.glob\s*(?:<[^>]*>)?\s*\(\s*(['"`])([^'"`]+)\1/g;
  for (const m of sinComentarios.matchAll(reGlob)) {
    const r = resolverImport(archivo, m[2]!);
    if (!importPermitido(capa, r)) salida.push(`importa con glob '${m[2]!}'`);
  }
  return salida;
}

// -----------------------------------------------------------------------------
// Escritura en el estado: búsqueda SIMPLE en el texto (no es un análisis de TypeScript).
//
// Qué detecta, sobre el código sin comentarios ni contenido de cadenas, para cada "raíz":
//   raiz.a.b = …   raiz.a[i] += …   raiz.a++   ++raiz.a   delete raiz.a   raiz.a!.b = …
//   raiz.lista.push(…) (y pop/shift/unshift/splice/sort/reverse/fill/copyWithin)
//   Object.assign(raiz…, …)   Object.defineProperty(raiz…)   Reflect.set(raiz…)
//   también con `this.raiz…`.
// Raíces: `estado` y `datos` siempre, más todo nombre declarado con uno de los tipos del estado o
// de los datos (`m: SoloLectura<Mundo>`, `casilla: Casilla`, …).
//
// Límites conocidos (lo que NO ve): alias sin tipo escrito (`const m = estado.mundos.origen;
// m.x = 1`), desestructurar (`const { jugadores } = estado`), pasar el estado a otra función que lo
// cambie, y expresiones regulares literales con comillas (limitación de limpiarCodigo). Para eso
// está la otra mitad de la defensa: el contrato pide recibir SoloLectura<EstadoJuego>, y con eso
// `npx tsc --noEmit` rechaza cualquier asignación, incluso por alias.
// Reemplazar la partida entera (`estado = motor.aplicarAccion(…)`) sí está permitido.
// -----------------------------------------------------------------------------

const TIPOS_DEL_ESTADO = [
  'EstadoJuego', 'DatosJuego', 'Mundo', 'Casilla', 'Ciudad', 'Unidad', 'Jugador', 'Cronica',
  'DefTerreno', 'DefRecurso', 'DefMejora', 'DefPueblo', 'ReglasGenerales',
];

function raicesDelEstado(codigo: string): string[] {
  const raices = new Set(['estado', 'datos']); // Set ≈ set() de Python
  // nombre: Tipo  |  nombre?: SoloLectura<Tipo>  |  nombre: Readonly<Tipo>
  const reDecl = new RegExp(`([A-Za-z_$][\\w$]*)\\s*\\??\\s*:\\s*(?:(?:SoloLectura|Readonly)\\s*<\\s*)?(?:${TIPOS_DEL_ESTADO.join('|')})\\b`, 'g');
  for (const m of codigo.matchAll(reDecl)) raices.add(m[1]!);
  return [...raices];
}

const CADENA = String.raw`(?:\s*!(?=\s*[.[]))?(?:\s*\??\.\s*[\w$]+(?:\s*!(?=\s*[.[]))?|\s*\[[^\[\]]*\](?:\s*!(?=\s*[.[]))?)`;
const ASIGNA = String.raw`\s*(?:=(?![=>])|\*\*=|>>>=|<<=|>>=|&&=|\|\|=|\?\?=|[-+*/%&|^]=|\+\+|--)`;
const MUTADORES = 'push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin';

function escriturasEnEstado(codigo: string): string[] {
  const limpio = limpiarCodigo(codigo, true);
  const salida: string[] = [];
  for (const raiz of raicesDelEstado(limpio)) {
    const R = String.raw`(?<![.\w$])(?:this\s*\.\s*)?${raiz.replace(/\$/g, '\\$')}`;
    const patrones = [
      new RegExp(`${R}(?:${CADENA})+${ASIGNA}`, 'g'),
      new RegExp(String.raw`(?:\+\+|--|\bdelete\s+)\s*${R}(?:${CADENA})+`, 'g'),
      new RegExp(`${R}(?:${CADENA})*\\s*\\??\\.\\s*(?:${MUTADORES})\\s*\\(`, 'g'),
      new RegExp(String.raw`\b(?:Object\s*\.\s*(?:assign|defineProperty|defineProperties|setPrototypeOf)|Reflect\s*\.\s*(?:set|deleteProperty|defineProperty))\s*\(\s*${R}\b`, 'g'),
    ];
    for (const re of patrones) {
      for (const m of limpio.matchAll(re)) {
        const linea = limpio.slice(0, m.index).split('\n').length;
        salida.push(`línea ${linea}: '${m[0].replace(/\s+/g, ' ').trim()}'`);
      }
    }
  }
  return salida;
}

const usaMathRandom = (codigo: string): boolean => /\bMath\s*\.\s*random\b/.test(limpiarCodigo(codigo, true));

// -----------------------------------------------------------------------------
// Pruebas sobre los archivos reales
// -----------------------------------------------------------------------------

describe('reglas de src/render', () => {
  const archivos = Object.keys(fuentesRender);

  it('encuentra archivos .ts en src/render (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(0);
  });

  it('solo importa types.ts, hex.ts, niebla.ts, investigacion.ts, three y archivos de src/render', () => {
    const fallas = archivos.flatMap((a) => importsProhibidos('render', a, fuentesRender[a]!).map((p) => `${a}: ${p}`));
    expect(fallas).toEqual([]);
  });
});

describe('reglas de src/ui y src/main.ts', () => {
  const archivos = Object.keys(fuentesUi);

  it('encuentra archivos .ts en src/ui (no pasa en vacío)', () => {
    expect(archivos.filter((a) => a.includes('/src/ui/')).length).toBeGreaterThan(0);
  });

  it('solo importa lo de render (con investigacion.ts) más motor.ts, rendimiento.ts, diplomacia/victorias/eventos/ai, src/data/index.ts, src/ui y .css', () => {
    const fallas = archivos.flatMap((a) => importsProhibidos('ui', a, fuentesUi[a]!).map((p) => `${a}: ${p}`));
    expect(fallas).toEqual([]);
  });
});

describe('render y UI solo leen el estado', () => {
  const todas = { ...fuentesRender, ...fuentesUi };

  it('ningún archivo asigna ni muta campos del estado o de los datos', () => {
    const fallas = Object.entries(todas).flatMap(([a, c]) => escriturasEnEstado(c).map((p) => `${a}: ${p}`));
    expect(fallas).toEqual([]);
  });

  it('ningún archivo usa Math.random', () => {
    expect(Object.keys(todas).filter((a) => usaMathRandom(todas[a]!))).toEqual([]);
  });
});

// -----------------------------------------------------------------------------
// Etapa 6 (P3): localStorage solo en src/ui/guardado.ts, en TODO src/ (motor, datos, render, UI, main).
// Se quitan los comentarios (types.ts y engine/guardado.ts lo nombran ahí) pero NO las cadenas:
// así también cuenta globalThis['localStorage'].
// -----------------------------------------------------------------------------

const fuentesSrc = import.meta.glob<string>('../src/**/*.{ts,js,mjs}', { query: '?raw', import: 'default', eager: true });
const usaLocalStorage = (codigo: string): boolean => /localStorage/.test(limpiarCodigo(codigo, false));

describe('localStorage solo en src/ui/guardado.ts', () => {
  it('lee los archivos de todo src/ (no pasa en vacío)', () => {
    expect(Object.keys(fuentesSrc)).toContain('../src/ui/guardado.ts');
    expect(Object.keys(fuentesSrc).some((a) => a.startsWith('../src/engine/'))).toBe(true);
  });

  it('ningún otro archivo de src/ usa localStorage', () => {
    expect(Object.keys(fuentesSrc).filter((a) => usaLocalStorage(fuentesSrc[a]!))).toEqual(['../src/ui/guardado.ts']);
  });

  it('el revisor ve el uso en código y en cadenas, pero no en comentarios', () => {
    expect(usaLocalStorage('localStorage.setItem("a", "b");')).toBe(true);
    expect(usaLocalStorage(`const s = globalThis['localStorage'];`)).toBe(true);
    expect(usaLocalStorage('// localStorage vive en src/ui\n/* localStorage */ const x = 1;')).toBe(false);
  });
});

// -----------------------------------------------------------------------------
// Pruebas del propio revisor con código de ejemplo (sin crear archivos falsos en src/)
// -----------------------------------------------------------------------------

describe('el revisor de render/UI detecta casos', () => {
  const R = '../src/render/mapa.ts';
  const U = '../src/ui/tarjeta.ts';

  it('resuelve rutas relativas desde el archivo', () => {
    expect(resolverImport(R, '../engine/hex.ts')).toBe('src/engine/hex');
    expect(resolverImport(R, './casillas.ts')).toBe('src/render/casillas');
    expect(resolverImport('../src/main.ts', './data/index.ts')).toBe('src/data/index');
    expect(resolverImport(R, 'three/addons/controls/MapControls.js')).toBe('three/addons/controls/MapControls.js');
  });

  it('imports permitidos y prohibidos en render', () => {
    const bien = [
      `import type { EstadoJuego, SoloLectura } from '../engine/types.ts';`,
      `import { hexAPixel, pixelAHex } from '../engine/hex.ts';`,
      `import { nieblaDe } from '../engine/niebla.ts';`,
      `import * as THREE from 'three';`,
      `import { X } from 'three/addons/x.js';`,
      `import { malla } from './casillas.ts';`,
      `import { eraDeJugador } from '../engine/investigacion.ts';`,
      `import { tieneCamino } from '../engine/caminos.ts';`,
    ].join('\n');
    expect(importsProhibidos('render', R, bien)).toEqual([]);
    expect(importsProhibidos('ui', U, `import { infoTecnologia, tecnologiasDelArbol } from '../engine/investigacion.ts';`)).toEqual([]);
    expect(importsProhibidos('ui', U, `import { capitalDe, ciudadesConectadas, tienePuerto } from '../engine/caminos.ts';`)).toEqual([]);
    expect(importsProhibidos('ui', U, `import { recalcularConexiones } from '../engine/conexion.ts';`)).toHaveLength(1);
    expect(importsProhibidos('ui', U, `import { sugerir } from '../engine/consejero.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { revisarAparicionEInspiracion } from '../engine/aparicion.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { crearMotor } from '../engine/motor.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import type { Motor } from '../engine/motor.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { generarMapa } from '../engine/generador.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { datos } from '../data/index.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import t from '../data/terrenos.json';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { a } from '../engine/aleatorio.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { rendimientoCiudad } from '../engine/rendimiento.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { recalcularNiebla } from '../engine/vision.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { t } from '../ui/tarjeta.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `const m = await import('../engine/motor.ts');`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import x from 'lodash';`)).toHaveLength(1);
  });

  it('imports permitidos y prohibidos en UI', () => {
    const bien = [
      `import { crearMotor } from '../engine/motor.ts';`,
      `import { datos } from '../data/index.ts';`,
      `import { rendimientoCiudad, costoCompra } from '../engine/rendimiento.ts';`,
      `import { dibujar } from '../render/mapa.ts';`,
      `import './tarjeta.css';`,
      `import { x } from './otra.ts';`,
    ].join('\n');
    expect(importsProhibidos('ui', U, bien)).toEqual([]);
    expect(importsProhibidos('ui', U, `import { generarMapa } from '../engine/generador.ts';`)).toHaveLength(1);
    expect(importsProhibidos('ui', U, `import t from '../data/terrenos.json';`)).toHaveLength(1);
    // Etapa 5: diplomacia, victorias, eventos y la IA (también por import.meta.glob); la IA por dentro, no.
    const bien5 = [
      `import { estadoEntre } from '../engine/diplomacia.ts';`,
      `import { progresoVictorias } from '../engine/victorias.ts';`,
      `import { eventoVisiblePara } from '../engine/eventos.ts';`,
      `const ia = import.meta.glob<Partial<ApiIA>>('../engine/ai/index.ts');`,
    ].join('\n');
    expect(importsProhibidos('ui', U, bien5)).toEqual([]);
    expect(importsProhibidos('ui', U, `const x = import.meta.glob('../engine/ai/puntaje.ts');`)).toHaveLength(1);
    expect(importsProhibidos('ui', U, `import { x } from '../engine/ai/puntaje.ts';`)).toHaveLength(1);
    expect(importsProhibidos('render', R, `import { eventoVisiblePara } from '../engine/eventos.ts';`)).toHaveLength(1);
    expect(importsProhibidos('ui', U, `import { calcularCombate } from '../engine/combate.ts';`)).toHaveLength(1);
    expect(importsProhibidos('ui', U, `import { terminarTurno } from '../engine/turno.ts';`)).toHaveLength(1);
    // Etapa 6: guardado y crónica, solo para la UI (render no).
    const bien6 = [
      `import { serializar, cargarPartida } from '../engine/guardado.ts';`,
      `import { resumenCronica } from '../engine/cronica.ts';`,
    ].join('\n');
    expect(importsProhibidos('ui', U, bien6)).toEqual([]);
    expect(importsProhibidos('render', R, `import { serializar } from '../engine/guardado.ts';`)).toHaveLength(1);
  });

  it('detecta escrituras en el estado', () => {
    const malos = [
      'estado.turno = 3;',
      'estado.mundos[id].niebla[j][i] = 2;',
      'estado.jugadores[j]!.oro += 5;',
      'estado.turno++;',
      '++estado.turno;',
      'delete estado.unidades[u];',
      'this.estado.final = x;',
      'estado?.cronica.entradas.push(e);',
      'estado.ordenJugadores.sort();',
      'Object.assign(estado.jugadores.j0, { oro: 1 });',
      'datos.terrenos.llano.nombre = "x";',
      'function f(m: SoloLectura<Mundo>) { m.casillas[0].rio = true; }',
      'const c: Casilla = x; c.terreno = "agua";',
    ];
    for (const codigo of malos) expect(escriturasEnEstado(codigo), codigo).toHaveLength(1);
  });

  it('no se queja de lecturas, comparaciones ni de reemplazar la partida', () => {
    const limpio = [
      'estado = motor.aplicarAccion(estado, accion, datos);',
      'let estado: EstadoJuego = motor.crearPartida(config);',
      'const n = estado.mundos[id].niebla[j][i];',
      'if (estado.turno === 3 || estado.turno == 4 || estado.turno !== 5 || estado.turno != 6) {}',
      'if (estado.turno <= 3 && estado.turno >= 1) {}',
      'const ok = estado.jugadores[j]!.oro > 0 ? 1 : 2;',
      'const lista = estado.ordenJugadores.toSorted();',
      'const f = (estado: SoloLectura<EstadoJuego>) => estado.turno;',
      'malla.position.x = estado.turno;',
      'camara.zoom = 2; estadoCamara.x = 1; this.casillas[i] = malla;',
      '// estado.turno = 3 (comentario)',
      `const t = 'estado.turno = 3';`,
      'const copia = Object.assign({}, estado.jugadores);',
    ].join('\n');
    expect(escriturasEnEstado(limpio)).toEqual([]);
  });

  it('detecta Math.random fuera de comentarios y cadenas', () => {
    expect(usaMathRandom('const x = Math.random();')).toBe(true);
    expect(usaMathRandom('// Math.random no\nconst s = "Math.random";')).toBe(false);
  });
});
