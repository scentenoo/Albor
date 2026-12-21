// Reglas del motor (CLAUDE.md): src/engine/ es puro y determinista.
// No puede importar Three.js ni src/render o src/ui, ni usar Math.random, globales del
// navegador o la hora del sistema (Date.now / new Date()).
// Desde la etapa 3 (docs/contratos.md, "Convenciones de cuentas"): tampoco Math.exp, Math.pow, Math.log
// (ni log2/log10/log1p/expm1) ni el operador ** : su último decimal puede cambiar entre Node y Safari.
// Excepciones: NINGUNA. Revisado el 21 dic (etapa 3): generador.ts y hex.ts no usan exp/pow/log ni **
// (solo aparecen en comentarios). hex.ts usa Math.sqrt(3) para pasar a píxeles: sqrt no está prohibida
// porque IEEE 754 la exige correctamente redondeada (da el mismo número en Node y en Safari).
import { describe, expect, it } from 'vitest';
import { limpiarCodigo } from './utiles/codigo.ts';

// Función de Vite: lee en tiempo de compilación todos los archivos que calzan con el patrón.
// `query: '?raw'` + `import: 'default'` = el contenido como texto; `eager: true` = ya cargado
// (sin promesas). Resultado: { '../src/engine/hex.ts': 'código...', ... }. No necesita `fs` de Node.
const fuentes = import.meta.glob<string>('../src/engine/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

// Globales del navegador que el motor no debe tocar (no existen en Node).
const GLOBALES_NAVEGADOR = [
  'document', 'window', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator', 'location',
  'requestAnimationFrame', 'cancelAnimationFrame', 'HTMLElement', 'HTMLCanvasElement',
  'Element', 'Node', 'Image', 'Audio', 'alert', 'fetch', 'XMLHttpRequest', 'performance',
];

// Rutas prohibidas en imports: Three.js y las capas de pantalla.
function importProhibido(ruta: string): boolean {
  return ruta === 'three' || ruta.startsWith('three/') || /(^|\/)(render|ui)(\/|\.ts$|$)/.test(ruta);
}

/** Devuelve la lista de problemas de un archivo (vacía si cumple las reglas). */
function revisarArchivo(codigo: string): string[] {
  const problemas: string[] = [];
  const sinComentarios = limpiarCodigo(codigo, false);
  const sinCadenas = limpiarCodigo(codigo, true);

  // import x from '...', export ... from '...', import '...', import('...')
  const reImport = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])([^'"`]+)\1/g;
  for (const m of sinComentarios.matchAll(reImport)) {
    const ruta = m[2]!;
    if (importProhibido(ruta)) problemas.push(`importa '${ruta}'`);
  }

  if (/\bMath\s*\.\s*random\b/.test(sinCadenas)) problemas.push('usa Math.random');
  if (/\bDate\s*\.\s*now\b/.test(sinCadenas)) problemas.push('usa Date.now');
  if (/\bnew\s+Date\s*\(/.test(sinCadenas)) problemas.push('usa new Date(');
  for (const m of sinCadenas.matchAll(/\bMath\s*\.\s*(exp|expm1|pow|log|log2|log10|log1p)\b/g)) problemas.push(`usa Math.${m[1]!}`);
  if (/\*\*/.test(sinCadenas)) problemas.push('usa el operador **');

  for (const g of GLOBALES_NAVEGADOR) {
    // Nombre suelto: que no venga después de "." (estado.window está bien) ni sea parte de otra
    // palabra, y que no sea una clave de objeto o campo de tipo ("location: ..." / "location?: ...").
    const re = new RegExp(`(?<![.\\w$])${g}(?![\\w$])(?!\\s*\\??\\s*:)`);
    if (re.test(sinCadenas)) problemas.push(`usa la global del navegador '${g}'`);
  }
  return problemas;
}

describe('reglas del motor (src/engine)', () => {
  const archivos = Object.keys(fuentes);

  it('encuentra archivos del motor (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(0);
    expect(archivos.some((a) => a.endsWith('/engine/types.ts'))).toBe(true);
  });

  it('ningún archivo importa Three/render/ui ni usa Math.random, Date o globales del navegador', () => {
    const fallas: string[] = [];
    for (const archivo of archivos) {
      for (const p of revisarArchivo(fuentes[archivo]!)) fallas.push(`${archivo}: ${p}`);
    }
    // toEqual([]) muestra la lista completa de fallas (archivo: qué encontró) si no está vacía.
    expect(fallas).toEqual([]);
  });
});

// Pruebas del propio revisor con código de ejemplo (sin crear archivos falsos en src/).
describe('el revisor detecta casos', () => {
  it('detecta imports prohibidos', () => {
    expect(revisarArchivo(`import * as THREE from 'three';`)).toContain(`importa 'three'`);
    expect(revisarArchivo(`import { X } from "three/addons/x.js";`)).toContain(`importa 'three/addons/x.js'`);
    expect(revisarArchivo(`import { pintar } from '../render/mapa.ts';`)).toContain(`importa '../render/mapa.ts'`);
    expect(revisarArchivo(`export { t } from '../../src/ui/tarjeta.ts';`)).toContain(`importa '../../src/ui/tarjeta.ts'`);
    expect(revisarArchivo(`const m = await import('../ui');`)).toContain(`importa '../ui'`);
  });

  it('detecta Math.random, Date.now y new Date(', () => {
    expect(revisarArchivo('const x = Math.random();')).toContain('usa Math.random');
    expect(revisarArchivo('const t = Date.now();')).toContain('usa Date.now');
    expect(revisarArchivo('const d = new Date();')).toContain('usa new Date(');
  });

  it('detecta Math.exp, Math.pow, Math.log y ** (etapa 3)', () => {
    expect(revisarArchivo('const f = Math.exp(x);')).toContain('usa Math.exp');
    expect(revisarArchivo('const f = Math.pow(2, x);')).toContain('usa Math.pow');
    expect(revisarArchivo('const f = Math . log(x);')).toContain('usa Math.log');
    expect(revisarArchivo('const f = Math.log10(x);')).toContain('usa Math.log10');
    expect(revisarArchivo('const f = 2 ** x;')).toContain('usa el operador **');
    expect(revisarArchivo('x **= 2;')).toContain('usa el operador **');
    // En comentarios, JSDoc y cadenas no cuenta; Math.sqrt y Math.floor sí se permiten.
    expect(revisarArchivo('/** a ** b, Math.pow */\n// Math.exp\nconst t = "2 ** 3"; const r = Math.sqrt(3) * Math.floor(x);')).toEqual([]);
  });

  it('detecta globales del navegador', () => {
    expect(revisarArchivo('document.body.innerHTML = "";')).toContain(`usa la global del navegador 'document'`);
    expect(revisarArchivo('const w = window.innerWidth;')).toContain(`usa la global del navegador 'window'`);
    expect(revisarArchivo('localStorage.setItem("a", "b");')).toContain(`usa la global del navegador 'localStorage'`);
    expect(revisarArchivo('requestAnimationFrame(f);')).toContain(`usa la global del navegador 'requestAnimationFrame'`);
    expect(revisarArchivo('if (x instanceof HTMLElement) {}')).toContain(`usa la global del navegador 'HTMLElement'`);
  });

  it('ignora comentarios, cadenas, propiedades y nombres parecidos', () => {
    const limpio = [
      '// usa Math.random y document, importa three',
      '/* window.localStorage; new Date() */',
      '/** Nunca se usa Math.random. */',
      `const url = 'http://ejemplo'; // comentario después de una cadena`,
      `const texto = "document window Math.random()";`,
      'const n = estado.window + estado.document;',
      'interface P { location: string; navigator?: number }',
      'const documento = 1; const ventanas = 2; const MathRandom = 3;',
      `import type { Hex } from './hex.ts';`,
      `import { r } from './reglas.ts';`,
    ].join('\n');
    expect(revisarArchivo(limpio)).toEqual([]);
  });

  it('limpiarCodigo conserva el código fuera de comentarios', () => {
    expect(limpiarCodigo(`a /* b */ c // d\ne 'f//g'`, false)).toBe(`a   c \ne 'f//g'`);
    expect(limpiarCodigo(`x = 'abc';`, true)).toBe(`x = '';`);
  });
});
