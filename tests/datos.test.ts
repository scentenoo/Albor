// Validación de los datos (src/data): terrenos, recursos, mejoras, reglas, plantilla de pueblo y, desde
// la etapa 3, unidades, edificios, tecnologías del tronco, especializaciones y eras. Ver docs/contratos.md,
// "Mínimo de datos para crearPartida (etapa 1)" y "Mínimo de datos desde la etapa 3".
import { describe, expect, it } from 'vitest';
import { datos } from '../src/data/index.ts';
// JSON tal cual está en el archivo (para ver claves que index.ts podría esconder).
import terrenosJson from '../src/data/terrenos.json' with { type: 'json' };
import recursosJson from '../src/data/recursos.json' with { type: 'json' };
import mejorasJson from '../src/data/mejoras.json' with { type: 'json' };
import reglasJson from '../src/data/reglas.json' with { type: 'json' };
import plantillaJson from '../src/data/plantilla-pueblo.json' with { type: 'json' };
import unidadesJson from '../src/data/unidades.json' with { type: 'json' };
import edificiosJson from '../src/data/edificios.json' with { type: 'json' };
import especializacionesJson from '../src/data/especializaciones.json' with { type: 'json' };
import tecnologiasTroncoJson from '../src/data/tecnologias-tronco.json' with { type: 'json' };
import erasJson from '../src/data/eras.json' with { type: 'json' };
import unidadesTexto from '../src/data/unidades.json?raw';
import edificiosTexto from '../src/data/edificios.json?raw';
import tecnologiasTroncoTexto from '../src/data/tecnologias-tronco.json?raw';
// `?raw` (de Vite) trae el archivo como texto: sirve para encontrar claves repetidas, que
// JSON.parse aplasta en silencio (igual que json.loads en Python: gana la última).
import terrenosTexto from '../src/data/terrenos.json?raw';
import recursosTexto from '../src/data/recursos.json?raw';
import mejorasTexto from '../src/data/mejoras.json?raw';
import type {
  AspectoTerreno,
  BandaAltura,
  DefMejora,
  DefPueblo,
  DefRecurso,
  DefTerreno,
  DefEdificio,
  DefEra,
  DefEspecializacion,
  DefTecnologia,
  DefUnidad,
  Efecto,
  GeneracionTerreno,
  ReglasCombate,
  ReglasGenerales,
  ReglasGeneracion,
  ReglasPorTamano,
  Rendimiento,
} from '../src/engine/types.ts';

const BANDAS: BandaAltura[] = ['agua-profunda', 'costa', 'llano', 'colina', 'montana'];
const BANDAS_AGUA: BandaAltura[] = ['agua-profunda', 'costa'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/; // kebab-case sin tildes ni mayúsculas

// -----------------------------------------------------------------------------
// Claves permitidas por tipo. `satisfies Record<keyof T, …>` obliga a que la lista tenga
// EXACTAMENTE las claves del tipo de types.ts (tsc avisa si sobra o falta una), así la lista
// no se queda vieja cuando arquitecto cambie el contrato. `true` = valor simple; un objeto =
// esquema de las claves de adentro.
// -----------------------------------------------------------------------------
type Esquema = { readonly [clave: string]: true | Esquema };

const ESQ_RENDIMIENTO = { comida: true, oro: true, ciencia: true, cultura: true } satisfies Record<keyof Rendimiento, true>;
const ESQ_GENERACION_TERRENO = { banda: true, climas: true } satisfies Record<keyof GeneracionTerreno, true>;
const ESQ_ASPECTO_TERRENO = { color: true, relieve: true } satisfies Record<keyof AspectoTerreno, true>;

const ESQ_TERRENO = {
  id: true, nombre: true, costoMovimiento: true, defensa: true, rendimiento: ESQ_RENDIMIENTO,
  esAgua: true, transitable: true, vistaExtra: true, frecuencia: true, generacion: ESQ_GENERACION_TERRENO,
  aspecto: ESQ_ASPECTO_TERRENO,
} satisfies Record<keyof DefTerreno, true | Esquema>;

const ESQ_RECURSO = {
  id: true, nombre: true, categoria: true, terrenos: true, mejora: true, rendimiento: ESQ_RENDIMIENTO, frecuencia: true,
} satisfies Record<keyof DefRecurso, true | Esquema>;

const ESQ_MEJORA = {
  id: true, nombre: true, costoOro: true, terrenos: true, rendimiento: ESQ_RENDIMIENTO, requiereTecnologia: true,
} satisfies Record<keyof DefMejora, true | Esquema>;

const ESQ_PUEBLO = {
  id: true, nombre: true, terrenosOrigen: true, color: true, aspecto: { techo: true, detalleUnidad: true },
  tecnologiaInicial: true, ventaja: { descripcion: true, efectos: true }, unidadesIniciales: true,
  unidadesUnicas: true, edificiosUnicos: true, cumbre: true, nombresCiudades: true,
} satisfies Record<keyof DefPueblo, true | Esquema>;

const ESQ_REGLAS_GENERACION = {
  fraccionAgua: true, fraccionMontana: true, fraccionColina: true, fraccionFrio: true, fraccionSeco: true,
  fraccionHumedo: true, densidadRecursos: true, largoMaximoRio: true, largoMinimoRio: true, radioOrigen: true,
  minimoCasillasOrigen: true, margenBordeInicio: true, distanciaInicioVestigio: true,
  distanciaInicioAsentamiento: true, distanciaEntreAsentamientos: true,
  pesosVestigio: { oro: true, ciencia: true, unidad: true }, poblacionAsentamiento: true,
  nombresAsentamientos: true, radioVisionInicial: true, intentosGeneracion: true,
} satisfies Record<keyof ReglasGeneracion, true | Esquema>;

const ESQ_REGLAS_COMBATE = {
  danoBase: true, escala: true, penalizacionHeridas: true, bonoPorRango: true, fuerzaCiudadBase: true,
  fuerzaCiudadPorPoblacion: true, fuerzaAsentamiento: true, experienciaAtacar: true, experienciaDefender: true,
  fraccionVidaTrasCaptura: true,
} satisfies Record<keyof ReglasCombate, true>;

const ESQ_REGLAS = {
  vidaUnidad: true, vidaCiudadBase: true, oroInicial: true, culturaInicial: true, rendimientoRio: ESQ_RENDIMIENTO,
  rendimientoCiudadBase: ESQ_RENDIMIENTO, rendimientoPorHabitante: ESQ_RENDIMIENTO, poblacionInicialCiudad: true,
  distanciaMinimaCiudades: true, distanciaSumarAsentamiento: true, vidaAsentamiento: true, visionCiudad: true,
  curacion: { unidad: true, unidadEnTerritorio: true, ciudad: true, asentamiento: true },
  unidadCompradaPuedeActuar: true, mejorasCuentanComoCompra: true,
  poblacionPorNivel: true, comidaParaCrecer: { base: true, porPoblacion: true },
  nivelesEspecializacion: true, costoCulturaRadio: true, descuentoInspiracion: true, comprasPorCiudadPorTurno: true,
  costoSumarAsentamiento: { cultura: true, oro: true }, premiosVestigio: { oro: true, ciencia: true, unidad: true },
  experienciaPorRango: true, combate: ESQ_REGLAS_COMBATE,
  horizonte: { tecnologiaRequerida: true, costoOroPorEtapa: true },
  puntos: { porPoblacion: true, porTecnologia: true, porCasilla: true, porEtapaHorizonte: true, porVictoria: true },
  generacion: ESQ_REGLAS_GENERACION,
} satisfies Record<keyof ReglasGenerales, true | Esquema>;

const ESQ_UNIDAD = {
  id: true, nombre: true, clase: true, era: true, costoOro: true, fuerza: true, fuerzaDistancia: true, alcance: true,
  movimiento: true, vision: true, puedeFundar: true, requiereTecnologia: true, requiereRecurso: true, pueblo: true,
  reemplaza: true,
} satisfies Record<keyof DefUnidad, true | Esquema>;

const ESQ_EDIFICIO = {
  id: true, nombre: true, costoOro: true, rendimiento: ESQ_RENDIMIENTO, efectos: true, requiereTecnologia: true,
  requiereRecurso: true, especializacion: true, nivelMinimoCiudad: true, pueblo: true,
} satisfies Record<keyof DefEdificio, true | Esquema>;

const ESQ_TECNOLOGIA = {
  id: true, nombre: true, era: true, capa: true, pueblo: true, costo: true, requisitos: true, apareceCon: true,
  inspiracion: true, requiereRecurso: true, esCumbre: true, empujaVictoria: true,
  desbloquea: { unidades: true, edificios: true, mejoras: true, efectos: true }, descripcion: true,
} satisfies Record<keyof DefTecnologia, true | Esquema>;

// `niveles` es una lista de objetos: sus claves se revisan aparte (ver la prueba de especializaciones).
const ESQ_ESPECIALIZACION = { id: true, nombre: true, descripcion: true, niveles: true } satisfies Record<keyof DefEspecializacion, true>;
const ESQ_NIVEL_ESPECIALIZACION = { nivel: true, efectos: true } satisfies Record<keyof DefEspecializacion['niveles'][number], true>;
const ESQ_ERA = { id: true, nombre: true, orden: true } satisfies Record<keyof DefEra, true>;

const ESQ_POR_TAMANO = {
  ancho: true, alto: true, limiteTurnos: true, rivales: true, etapasHorizonte: true,
  distanciaMinimaInicios: true, vestigios: true, asentamientosLibres: true, rios: true,
} satisfies Record<keyof ReglasPorTamano, true | Esquema>;

/** Lista las claves de `valor` que no están en `esquema`, con su ruta ("terrenos.bosque.vista"). */
function clavesDesconocidas(valor: unknown, esquema: Esquema, ruta: string): string[] {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return [`${ruta}: no es un objeto`];
  const salida: string[] = [];
  for (const [k, v] of Object.entries(valor)) {
    // Object.hasOwn: que "toString" o "constructor" no cuenten como claves permitidas.
    if (!Object.hasOwn(esquema, k)) salida.push(`${ruta}.${k}`);
    else if (esquema[k] !== true) salida.push(...clavesDesconocidas(v, esquema[k] as Esquema, `${ruta}.${k}`));
  }
  return salida;
}

/** Valores de "id" en el texto del archivo, en orden (para detectar repetidos). */
function idsEnTexto(texto: string): string[] {
  return [...texto.matchAll(/"id"\s*:\s*"([^"]*)"/g)].map((m) => m[1]!);
}

const repetidos = (lista: string[]): string[] => lista.filter((x, i) => lista.indexOf(x) !== i);

describe('claves de los JSON', () => {
  it('sin claves desconocidas (satisfies no lo detecta en JSON importados)', () => {
    const fallas: string[] = [];
    for (const [id, t] of Object.entries(terrenosJson)) fallas.push(...clavesDesconocidas(t, ESQ_TERRENO, `terrenos.${id}`));
    for (const [id, r] of Object.entries(recursosJson)) fallas.push(...clavesDesconocidas(r, ESQ_RECURSO, `recursos.${id}`));
    for (const [id, m] of Object.entries(mejorasJson)) fallas.push(...clavesDesconocidas(m, ESQ_MEJORA, `mejoras.${id}`));
    fallas.push(...clavesDesconocidas(reglasJson, { reglas: ESQ_REGLAS, reglasPorTamano: { pequeno: ESQ_POR_TAMANO, mediano: ESQ_POR_TAMANO } }, 'reglas.json'));
    fallas.push(...clavesDesconocidas(plantillaJson, ESQ_PUEBLO, 'plantilla-pueblo'));
    for (const [id, u] of Object.entries(unidadesJson)) fallas.push(...clavesDesconocidas(u, ESQ_UNIDAD, `unidades.${id}`));
    for (const [id, b] of Object.entries(edificiosJson)) fallas.push(...clavesDesconocidas(b, ESQ_EDIFICIO, `edificios.${id}`));
    for (const [id, t] of Object.entries(tecnologiasTroncoJson)) fallas.push(...clavesDesconocidas(t, ESQ_TECNOLOGIA, `tecnologias-tronco.${id}`));
    for (const [id, esp] of Object.entries(especializacionesJson)) {
      fallas.push(...clavesDesconocidas(esp, ESQ_ESPECIALIZACION, `especializaciones.${id}`));
      esp.niveles.forEach((n, k) => fallas.push(...clavesDesconocidas(n, ESQ_NIVEL_ESPECIALIZACION, `especializaciones.${id}.niveles[${k}]`)));
    }
    erasJson.forEach((era, k) => fallas.push(...clavesDesconocidas(era, ESQ_ERA, `eras[${k}]`)));
    // Lo ya armado por index.ts (cubre tecnologías de cualquier archivo).
    for (const [id, t] of Object.entries(datos.tecnologias)) fallas.push(...clavesDesconocidas(t, ESQ_TECNOLOGIA, `tecnologias.${id}`));
    // Y lo mismo sobre `datos` ya armado por index.ts (cubre los pueblos de cualquier archivo).
    for (const [id, p] of Object.entries(datos.pueblos)) fallas.push(...clavesDesconocidas(p, ESQ_PUEBLO, `pueblos.${id}`));
    expect(fallas).toEqual([]);
  });

  it('el revisor de claves detecta una clave de más y una mal escrita anidada', () => {
    expect(clavesDesconocidas({ id: 'x', vista: 1 }, ESQ_TERRENO, 't')).toEqual(['t.vista']);
    expect(clavesDesconocidas({ rendimiento: { comdia: 1 } }, ESQ_TERRENO, 't')).toEqual(['t.rendimiento.comdia']);
  });
});

describe('ids', () => {
  const tablas = [
    ['terrenos', datos.terrenos, terrenosTexto],
    ['recursos', datos.recursos, recursosTexto],
    ['mejoras', datos.mejoras, mejorasTexto],
    ['unidades', datos.unidades, unidadesTexto],
    ['edificios', datos.edificios, edificiosTexto],
    ['tecnologias-tronco.json', tecnologiasTroncoJson, tecnologiasTroncoTexto],
  ] as const;

  it.each(tablas)('%s: sin ids repetidos en el archivo, clave == id, kebab-case', (_nombre, tabla, texto) => {
    const enTexto = idsEnTexto(texto);
    expect(repetidos(enTexto)).toEqual([]);
    expect(enTexto.length).toBe(Object.keys(tabla).length); // una clave repetida se habría aplastado
    for (const [clave, def] of Object.entries(tabla)) {
      expect(def.id).toBe(clave);
      expect(clave).toMatch(KEBAB);
    }
  });

  it('pueblos: clave == id, kebab-case; la plantilla existe', () => {
    expect(Object.hasOwn(datos.pueblos, 'plantilla')).toBe(true);
    for (const [clave, p] of Object.entries(datos.pueblos)) {
      expect(p.id).toBe(clave);
      expect(clave).toMatch(KEBAB);
    }
  });

  it('versión de datos no vacía', () => {
    expect(datos.version.length).toBeGreaterThan(0);
  });
});

describe('referencias', () => {
  it('recursos → terrenos y mejora existentes; la mejora admite los terrenos del recurso', () => {
    const fallas: string[] = [];
    for (const r of Object.values(datos.recursos)) {
      if (r.terrenos.length === 0) fallas.push(`${r.id}: sin terrenos`);
      for (const t of r.terrenos) if (!Object.hasOwn(datos.terrenos, t)) fallas.push(`${r.id} → terreno '${t}'`);
      if (r.mejora !== undefined) {
        const m = datos.mejoras[r.mejora];
        if (m === undefined) fallas.push(`${r.id} → mejora '${r.mejora}'`);
        else for (const t of r.terrenos) if (!m.terrenos.includes(t)) fallas.push(`${r.id} en '${t}', pero ${m.id} no va ahí`);
      }
      if (!(r.frecuencia > 0)) fallas.push(`${r.id}: frecuencia ${r.frecuencia}`);
    }
    expect(fallas).toEqual([]);
  });

  it('mejoras → terrenos existentes', () => {
    const fallas: string[] = [];
    for (const m of Object.values(datos.mejoras)) {
      for (const t of m.terrenos) if (!Object.hasOwn(datos.terrenos, t)) fallas.push(`${m.id} → terreno '${t}'`);
    }
    expect(fallas).toEqual([]);
  });

  it('pueblos → terrenosOrigen existentes y de tierra; unidadesIniciales existentes', () => {
    const fallas: string[] = [];
    for (const p of Object.values(datos.pueblos)) {
      for (const t of p.terrenosOrigen) {
        const d = datos.terrenos[t];
        if (d === undefined) fallas.push(`${p.id} → terreno de origen '${t}'`);
        else if (d.esAgua) fallas.push(`${p.id}: terreno de origen '${t}' es agua`);
      }
      for (const u of p.unidadesIniciales) if (!Object.hasOwn(datos.unidades, u)) fallas.push(`${p.id} → unidad '${u}'`);
    }
    expect(fallas).toEqual([]);
  });

  // Ids que a propósito todavía no existen (tolerancia de contratos.md para la etapa 1).
  it('reglas.premiosVestigio.unidad existe en datos.unidades', () => {
    expect(Object.hasOwn(datos.unidades, datos.reglas.premiosVestigio.unidad)).toBe(true);
  });
  it.todo('etapa 4: reglas.horizonte.tecnologiaRequerida ("mecanica-celeste") existe en datos.tecnologias');
  it.todo('etapa 4: tecnologiaInicial y cumbre de cada pueblo ("plantilla-inicial", "plantilla-cumbre") existen');
});

/**
 * Problemas del `aspecto` de un terreno (vacío si está bien o si no tiene aspecto, que es opcional:
 * el render usa la tabla por banda de docs/contratos.md). Reglas del contrato: color "#rrggbb" en
 * minúsculas, relieve finito en [-0.5, 1.5], agua ≤ 0 < tierra.
 */
function problemasAspecto(t: Pick<DefTerreno, 'id' | 'esAgua' | 'aspecto'>): string[] {
  const a = t.aspecto;
  if (a === undefined) return [];
  const fallas: string[] = [];
  if (typeof a.color !== 'string' || !/^#[0-9a-f]{6}$/.test(a.color)) fallas.push(`${t.id}: color '${String(a.color)}'`);
  // Number.isFinite descarta NaN, Infinity y lo que no sea número (como math.isfinite + isinstance).
  if (!Number.isFinite(a.relieve) || a.relieve < -0.5 || a.relieve > 1.5) fallas.push(`${t.id}: relieve ${a.relieve} fuera de [-0.5, 1.5]`);
  else if (t.esAgua && a.relieve > 0) fallas.push(`${t.id}: es agua y su relieve ${a.relieve} > 0`);
  else if (!t.esAgua && a.relieve <= 0) fallas.push(`${t.id}: es tierra y su relieve ${a.relieve} ≤ 0`);
  return fallas;
}

describe('aspecto de los terrenos (etapa 2)', () => {
  it('color "#rrggbb" en minúsculas, relieve en [-0.5, 1.5], agua ≤ 0 < tierra', () => {
    expect(Object.values(datos.terrenos).flatMap(problemasAspecto)).toEqual([]);
  });

  it('el revisor de aspecto detecta valores malos', () => {
    const t = (esAgua: boolean, color: string, relieve: number) => ({ id: 'x', esAgua, aspecto: { color, relieve } });
    expect(problemasAspecto(t(false, '#8fb35a', 0.1))).toEqual([]);
    expect(problemasAspecto(t(true, '#1f4e79', 0))).toEqual([]); // agua justo a nivel del mar vale
    expect(problemasAspecto({ id: 'x', esAgua: false })).toEqual([]); // sin aspecto: opcional
    expect(problemasAspecto(t(false, '#8FB35A', 0.1))).toHaveLength(1); // mayúsculas
    expect(problemasAspecto(t(false, '#8fb35', 0.1))).toHaveLength(1); // 5 dígitos
    expect(problemasAspecto(t(false, 'verde', 0.1))).toHaveLength(1);
    expect(problemasAspecto(t(false, '#8fb35a', 1.6))).toHaveLength(1);
    expect(problemasAspecto(t(true, '#1f4e79', -0.6))).toHaveLength(1);
    expect(problemasAspecto(t(false, '#8fb35a', Number.NaN))).toHaveLength(1);
    expect(problemasAspecto(t(false, '#8fb35a', 0))).toHaveLength(1); // tierra a nivel del mar
    expect(problemasAspecto(t(true, '#1f4e79', 0.05))).toHaveLength(1); // agua sobre el mar
  });
});

describe('terrenos y generación', () => {
  const terrenos = Object.values(datos.terrenos);

  it('cada BandaAltura tiene al menos un terreno con frecuencia > 0', () => {
    for (const b of BANDAS) {
      expect(terrenos.filter((t) => t.generacion?.banda === b && t.frecuencia > 0).map((t) => t.id)).not.toEqual([]);
    }
  });

  it("bandas 'costa' y 'agua-profunda' son agua; las de tierra no", () => {
    const fallas = terrenos
      .filter((t) => t.generacion !== undefined)
      .filter((t) => t.esAgua !== BANDAS_AGUA.includes(t.generacion!.banda))
      .map((t) => `${t.id}: banda ${t.generacion!.banda}, esAgua ${t.esAgua}`);
    expect(fallas).toEqual([]);
  });

  it("hay al menos un terreno de tierra transitable con banda 'llano' o 'colina' (para los inicios)", () => {
    const sirven = terrenos.filter(
      (t) => !t.esAgua && t.transitable && t.frecuencia > 0 && (t.generacion?.banda === 'llano' || t.generacion?.banda === 'colina'),
    );
    expect(sirven.length).toBeGreaterThan(0);
  });

  it('números de terrenos con sentido', () => {
    for (const t of terrenos) {
      expect(t.costoMovimiento).toBeGreaterThan(0);
      expect(t.frecuencia).toBeGreaterThanOrEqual(0);
    }
  });

  it('fracciones de generación en [0, 1] y frío + seco + húmedo ≤ 1', () => {
    const g = datos.reglas.generacion;
    const fracciones = {
      fraccionAgua: g.fraccionAgua, fraccionMontana: g.fraccionMontana, fraccionColina: g.fraccionColina,
      fraccionFrio: g.fraccionFrio, fraccionSeco: g.fraccionSeco, fraccionHumedo: g.fraccionHumedo,
      densidadRecursos: g.densidadRecursos,
    };
    for (const [nombre, v] of Object.entries(fracciones)) {
      expect(v, nombre).toBeGreaterThanOrEqual(0); // 2.º argumento: etiqueta que sale si falla
      expect(v, nombre).toBeLessThanOrEqual(1);
    }
    expect(g.fraccionFrio + g.fraccionSeco + g.fraccionHumedo).toBeLessThanOrEqual(1);
    expect(g.fraccionMontana + g.fraccionColina).toBeLessThanOrEqual(1);
  });

  it('enteros de generación válidos', () => {
    const g = datos.reglas.generacion;
    expect(g.largoMinimoRio).toBeLessThanOrEqual(g.largoMaximoRio);
    expect(g.minimoCasillasOrigen).toBeLessThanOrEqual(1 + 3 * g.radioOrigen * (g.radioOrigen + 1));
    expect(g.intentosGeneracion).toBeGreaterThanOrEqual(1);
    expect(g.nombresAsentamientos.length).toBeGreaterThan(0);
    expect(repetidos(g.nombresAsentamientos)).toEqual([]);
    expect(Object.values(g.pesosVestigio).some((p) => p > 0)).toBe(true);
  });
});

describe('reglasPorTamano', () => {
  // Números del plan (docs/plan.md y CLAUDE.md): pequeño 16×16/40 turnos, mediano 24×24/60;
  // Horizonte 2 en pequeño y 3 en mediano (decisiones del 21 dic).
  it.each([
    { tamano: 'pequeno', ancho: 16, alto: 16, limiteTurnos: 40, etapasHorizonte: 2 },
    { tamano: 'mediano', ancho: 24, alto: 24, limiteTurnos: 60, etapasHorizonte: 3 },
  ] as const)('$tamano: $ancho×$alto, $limiteTurnos turnos', ({ tamano, ...esperado }) => {
    const t = datos.reglasPorTamano[tamano];
    // toMatchObject: compara solo los campos indicados (como un subconjunto del dict).
    expect(t).toMatchObject(esperado);
    expect(t.rivales).toBeGreaterThanOrEqual(1);
  });

  it('solo pequeno y mediano en el MVP', () => {
    expect(Object.keys(datos.reglasPorTamano).sort()).toEqual(['mediano', 'pequeno']);
  });
});

// =============================================================================
// Etapa 3: unidades, edificios, tecnologías del tronco, especializaciones, eras y reglas nuevas
// (docs/contratos.md → "Mínimo de datos desde la etapa 3" y "Efectos: de jugador y de ciudad").
// =============================================================================

const CLASES_UNIDAD = ['civil', 'exploracion', 'cuerpo-a-cuerpo', 'distancia', 'montada', 'naval'] as const;
const ERAS = ['aldeas', 'caminos', 'velas', 'engranajes'] as const;
const CAPAS = ['tronco', 'propia', 'terreno'] as const;
const ESPECIALIZACIONES = ['forja', 'academia'] as const;
const CLAVES_RENDIMIENTO = ['comida', 'oro', 'ciencia', 'cultura'] as const;
// `readonly string[]` permite usar .includes con cualquier texto (el JSON trae string, no el Literal).
const incluye = (lista: readonly string[], x: unknown): boolean => typeof x === 'string' && lista.includes(x);
const enteroNoNegativo = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 0;
const enteroPositivo = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 1;

/** Problemas de un RendimientoParcial: solo las 4 claves, enteros. */
function problemasRendimiento(r: unknown, donde: string): string[] {
  if (typeof r !== 'object' || r === null) return [`${donde}: no es un objeto`];
  return Object.entries(r).flatMap(([k, v]) =>
    !incluye(CLAVES_RENDIMIENTO, k) ? [`${donde}.${k}: clave desconocida`] : Number.isInteger(v) ? [] : [`${donde}.${k}: ${String(v)} no es entero`],
  );
}

/**
 * Problemas de un Efecto según su `tipo` (campos que pide types.ts, referencias que existan).
 * `ambito` 'ciudad' = edificios y especializaciones: ahí no valen 'fuerza-unidades' ni 'vision-extra'
 * (contrato, "Efectos": esos son de jugador).
 */
function problemasEfecto(e: Efecto, donde: string, ambito: 'jugador' | 'ciudad'): string[] {
  const f: string[] = [];
  const terrenoExiste = (t: unknown) => typeof t === 'string' && Object.hasOwn(datos.terrenos, t);
  switch (e.tipo) {
    case 'rendimiento-ciudad':
      f.push(...problemasRendimiento(e.extra, `${donde}.extra`));
      break;
    case 'rendimiento-terreno':
      if (!terrenoExiste(e.terreno)) f.push(`${donde}: terreno '${String(e.terreno)}' no existe`);
      f.push(...problemasRendimiento(e.extra, `${donde}.extra`));
      break;
    case 'rendimiento-recurso':
      if (!Object.hasOwn(datos.recursos, e.recurso)) f.push(`${donde}: recurso '${String(e.recurso)}' no existe`);
      f.push(...problemasRendimiento(e.extra, `${donde}.extra`));
      break;
    case 'porcentaje-rendimiento':
      if (!incluye(CLAVES_RENDIMIENTO, e.recurso)) f.push(`${donde}: recurso '${String(e.recurso)}' no es comida/oro/ciencia/cultura`);
      if (!Number.isInteger(e.porcentaje)) f.push(`${donde}: porcentaje ${String(e.porcentaje)}`);
      break;
    case 'vision-extra':
      if (!Array.isArray(e.terrenos) || e.terrenos.length === 0 || !e.terrenos.every(terrenoExiste)) f.push(`${donde}: terrenos ${JSON.stringify(e.terrenos)}`);
      if (!enteroPositivo(e.extra)) f.push(`${donde}: extra ${String(e.extra)}`);
      break;
    case 'defensa-ciudad':
    case 'experiencia-inicial':
      if (!enteroPositivo(e.extra)) f.push(`${donde}: extra ${String(e.extra)}`);
      break;
    case 'fuerza-unidades':
      if (e.clase !== undefined && !incluye(CLASES_UNIDAD, e.clase)) f.push(`${donde}: clase '${String(e.clase)}'`);
      if (!enteroPositivo(e.extra)) f.push(`${donde}: extra ${String(e.extra)}`);
      break;
    case 'descuento-compra':
      if (!incluye(['unidad', 'edificio', 'mejora'], e.que)) f.push(`${donde}: que '${String(e.que)}'`);
      if (!(Number.isInteger(e.porcentaje) && e.porcentaje > 0 && e.porcentaje <= 90)) f.push(`${donde}: porcentaje ${String(e.porcentaje)}`);
      break;
    case 'unidad-naval-inicial':
      break;
    default: {
      const t: never = e; // si la unión Efecto crece, tsc avisa aquí
      f.push(`${donde}: tipo de efecto desconocido ${JSON.stringify(t)}`);
    }
  }
  if (ambito === 'ciudad' && (e.tipo === 'fuerza-unidades' || e.tipo === 'vision-extra')) f.push(`${donde}: '${e.tipo}' no vale en efectos de ciudad`);
  return f;
}

describe('revisor de efectos', () => {
  it('acepta efectos bien formados y marca los malos', () => {
    expect(problemasEfecto({ tipo: 'rendimiento-ciudad', extra: { oro: 2 } }, 'x', 'ciudad')).toEqual([]);
    expect(problemasEfecto({ tipo: 'fuerza-unidades', extra: 2 }, 'x', 'jugador')).toEqual([]);
    expect(problemasEfecto({ tipo: 'fuerza-unidades', extra: 2 }, 'x', 'ciudad')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'vision-extra', terrenos: ['colinas'], extra: 1 }, 'x', 'ciudad')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'rendimiento-terreno', terreno: 'lava', extra: {} }, 'x', 'jugador')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'rendimiento-ciudad', extra: { comdia: 1 } as never }, 'x', 'jugador')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'descuento-compra', que: 'unidad', porcentaje: 95 }, 'x', 'ciudad')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'porcentaje-rendimiento', recurso: 'fe' as never, porcentaje: 10 }, 'x', 'ciudad')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'nada' } as unknown as Efecto, 'x', 'jugador')).toHaveLength(1);
  });
});

describe('unidades (etapa 3)', () => {
  const unidades = Object.values(datos.unidades);

  it('campos válidos: clase, era, enteros, fuerza ≥ 1 (P-15), referencias existentes', () => {
    const f: string[] = [];
    for (const u of unidades) {
      if (!incluye(CLASES_UNIDAD, u.clase)) f.push(`${u.id}: clase '${u.clase}'`);
      if (!incluye(ERAS, u.era)) f.push(`${u.id}: era '${u.era}'`);
      if (!enteroPositivo(u.costoOro)) f.push(`${u.id}: costoOro ${u.costoOro}`);
      if (!enteroPositivo(u.fuerza)) f.push(`${u.id}: fuerza ${u.fuerza} (debe ser entero ≥ 1)`);
      if (!enteroPositivo(u.movimiento)) f.push(`${u.id}: movimiento ${u.movimiento}`);
      if (!enteroPositivo(u.vision)) f.push(`${u.id}: vision ${u.vision}`);
      if (u.clase === 'distancia') {
        if (!enteroPositivo(u.fuerzaDistancia) || !enteroPositivo(u.alcance)) f.push(`${u.id}: distancia sin fuerzaDistancia/alcance`);
      } else if (u.fuerzaDistancia !== undefined || u.alcance !== undefined) {
        f.push(`${u.id}: fuerzaDistancia/alcance sin ser de clase distancia (el motor no los usaría)`);
      }
      if (u.requiereTecnologia !== undefined && !Object.hasOwn(datos.tecnologias, u.requiereTecnologia)) f.push(`${u.id} → tecnología '${u.requiereTecnologia}'`);
      if (u.requiereRecurso !== undefined && !Object.hasOwn(datos.recursos, u.requiereRecurso)) f.push(`${u.id} → recurso '${u.requiereRecurso}'`);
      if (u.pueblo !== undefined && !Object.hasOwn(datos.pueblos, u.pueblo)) f.push(`${u.id} → pueblo '${u.pueblo}'`);
      if (u.reemplaza !== undefined && !Object.hasOwn(datos.unidades, u.reemplaza)) f.push(`${u.id} → reemplaza '${u.reemplaza}'`);
      if (u.puedeFundar === true && u.clase !== 'civil') f.push(`${u.id}: puedeFundar sin ser civil`);
    }
    expect(f).toEqual([]);
  });

  it('mínimo del contrato: colono, explorador, guerrero y arquero de las Aldeas', () => {
    const u = datos.unidades;
    expect(u['colono']).toMatchObject({ clase: 'civil', puedeFundar: true, era: 'aldeas' });
    expect(u['explorador']).toMatchObject({ clase: 'exploracion', era: 'aldeas' });
    expect(u['guerrero']).toMatchObject({ clase: 'cuerpo-a-cuerpo', era: 'aldeas' });
    expect(u['arquero']).toMatchObject({ clase: 'distancia', era: 'aldeas' });
    expect(u['arquero']!.requiereTecnologia).toBeDefined();
    // P-15: colono < explorador < guerrero (atacan con su fuerza baja).
    expect(u['colono']!.fuerza).toBeLessThan(u['explorador']!.fuerza);
    expect(u['explorador']!.fuerza).toBeLessThan(u['guerrero']!.fuerza);
    expect(Object.values(u).some((x) => x.puedeFundar === true)).toBe(true);
  });
});

describe('edificios (etapa 3)', () => {
  it('campos válidos, referencias existentes y efectos válidos en ciudad', () => {
    const f: string[] = [];
    for (const b of Object.values(datos.edificios)) {
      if (!enteroPositivo(b.costoOro)) f.push(`${b.id}: costoOro ${b.costoOro}`);
      if (b.rendimiento !== undefined) f.push(...problemasRendimiento(b.rendimiento, `${b.id}.rendimiento`));
      (b.efectos ?? []).forEach((e, k) => f.push(...problemasEfecto(e, `${b.id}.efectos[${k}]`, 'ciudad')));
      if (b.requiereTecnologia !== undefined && !Object.hasOwn(datos.tecnologias, b.requiereTecnologia)) f.push(`${b.id} → tecnología '${b.requiereTecnologia}'`);
      if (b.requiereRecurso !== undefined && !Object.hasOwn(datos.recursos, b.requiereRecurso)) f.push(`${b.id} → recurso '${b.requiereRecurso}'`);
      if (b.especializacion !== undefined && !incluye(ESPECIALIZACIONES, b.especializacion)) f.push(`${b.id}: especialización '${b.especializacion}'`);
      if (b.nivelMinimoCiudad !== undefined && !(enteroPositivo(b.nivelMinimoCiudad) && b.nivelMinimoCiudad < datos.reglas.poblacionPorNivel.length)) {
        f.push(`${b.id}: nivelMinimoCiudad ${b.nivelMinimoCiudad}`);
      }
      if (b.pueblo !== undefined && !Object.hasOwn(datos.pueblos, b.pueblo)) f.push(`${b.id} → pueblo '${b.pueblo}'`);
      if (b.rendimiento === undefined && (b.efectos ?? []).length === 0) f.push(`${b.id}: no rinde nada ni tiene efectos`);
    }
    expect(f).toEqual([]);
  });

  it('al menos 4 edificios de aldea, algunos con requiereTecnologia del tronco', () => {
    const edificios = Object.values(datos.edificios);
    expect(edificios.length).toBeGreaterThanOrEqual(4);
    const delTronco = edificios.filter((b) => b.requiereTecnologia !== undefined && datos.tecnologias[b.requiereTecnologia]?.capa === 'tronco');
    expect(delTronco.length).toBeGreaterThan(0);
  });
});

describe('tecnologías (etapa 3)', () => {
  const tecnologias = Object.values(datos.tecnologias);

  it('campos válidos: era, capa, costo entero > 0, requisitos existentes, sin ciclos', () => {
    const f: string[] = [];
    for (const t of tecnologias) {
      if (!incluye(ERAS, t.era)) f.push(`${t.id}: era '${t.era}'`);
      if (!incluye(CAPAS, t.capa)) f.push(`${t.id}: capa '${t.capa}'`);
      if (!enteroPositivo(t.costo)) f.push(`${t.id}: costo ${t.costo}`);
      if (t.capa === 'propia' && (t.pueblo === undefined || !Object.hasOwn(datos.pueblos, t.pueblo))) f.push(`${t.id}: capa propia sin pueblo válido`);
      for (const r of t.requisitos) if (!Object.hasOwn(datos.tecnologias, r)) f.push(`${t.id} → requisito '${r}'`);
      if (repetidos([...t.requisitos]).length > 0) f.push(`${t.id}: requisitos repetidos`);
      if (t.descripcion.trim().length === 0) f.push(`${t.id}: sin descripción`);
      (t.desbloquea.efectos ?? []).forEach((e, k) => f.push(...problemasEfecto(e, `${t.id}.desbloquea.efectos[${k}]`, 'jugador')));
    }
    // Sin ciclos: búsqueda en profundidad (como un DFS de Python con un set de "en camino").
    const estado: Record<string, 'visitando' | 'listo'> = {};
    const visitar = (id: string, camino: string[]): void => {
      if (estado[id] === 'listo') return;
      if (estado[id] === 'visitando') return void f.push(`ciclo: ${[...camino, id].join(' → ')}`);
      estado[id] = 'visitando';
      for (const r of datos.tecnologias[id]?.requisitos ?? []) visitar(r, [...camino, id]);
      estado[id] = 'listo';
    };
    for (const t of tecnologias) visitar(t.id, []);
    expect(f).toEqual([]);
  });

  it('desbloquea apunta a cosas que existen y coincide con requiereTecnologia (en los dos sentidos)', () => {
    const f: string[] = [];
    const tablas = [
      ['unidades', datos.unidades],
      ['edificios', datos.edificios],
      ['mejoras', datos.mejoras],
    ] as const;
    for (const [nombre, tabla] of tablas) {
      // tecnología → cosa
      for (const t of tecnologias) {
        for (const id of t.desbloquea[nombre] ?? []) {
          const def = (tabla as Record<string, { requiereTecnologia?: string }>)[id];
          if (def === undefined) f.push(`${t.id}.desbloquea.${nombre} → '${id}' no existe`);
          else if (def.requiereTecnologia !== t.id) f.push(`${t.id} desbloquea ${nombre}.${id}, pero ${id}.requiereTecnologia es '${String(def.requiereTecnologia)}'`);
        }
      }
      // cosa → tecnología
      for (const [id, def] of Object.entries(tabla as Record<string, { requiereTecnologia?: string }>)) {
        const t = def.requiereTecnologia;
        if (t === undefined) continue;
        if (!(datos.tecnologias[t]?.desbloquea[nombre] ?? []).includes(id)) f.push(`${nombre}.${id} pide '${t}', pero '${t}' no lo lista en desbloquea.${nombre}`);
      }
    }
    expect(f).toEqual([]);
  });

  it('tronco de las Aldeas: 4 tecnologías; la inicial sin requisitos y las otras 3 dependen de ella', () => {
    const aldeas = tecnologias.filter((t) => t.capa === 'tronco' && t.era === 'aldeas');
    expect(aldeas).toHaveLength(4);
    const inicial = datos.pueblos['plantilla']!.tecnologiaInicial;
    const sinRequisitos = aldeas.filter((t) => t.requisitos.length === 0).map((t) => t.id);
    expect(sinRequisitos).toEqual([inicial]);
    // "dependen de ella (o en cadena)": cada una llega a la inicial siguiendo requisitos.
    const llega = (id: string): boolean => id === inicial || (datos.tecnologias[id]?.requisitos ?? []).some(llega);
    for (const t of aldeas) expect(llega(t.id), t.id).toBe(true);
  });
});

describe('especializaciones (etapa 3)', () => {
  it('forja y academia existen (clave == id) con niveles = reglas.nivelesEspecializacion', () => {
    expect(Object.keys(datos.especializaciones).sort()).toEqual([...ESPECIALIZACIONES].sort());
    for (const id of ESPECIALIZACIONES) {
      const esp = datos.especializaciones[id];
      expect(esp, id).toBeDefined();
      expect(esp!.id).toBe(id);
      expect(esp!.nombre.length).toBeGreaterThan(0);
      expect(esp!.niveles.map((n) => n.nivel)).toEqual(datos.reglas.nivelesEspecializacion);
    }
  });

  it('sus efectos son válidos en ciudad (sin fuerza-unidades ni vision-extra)', () => {
    const f: string[] = [];
    for (const esp of Object.values(datos.especializaciones)) {
      esp.niveles.forEach((n) => n.efectos.forEach((e, k) => f.push(...problemasEfecto(e, `${esp.id}.nivel${n.nivel}.efectos[${k}]`, 'ciudad'))));
      if (esp.niveles.some((n) => n.efectos.length === 0)) f.push(`${esp.id}: un nivel sin efectos`);
    }
    expect(f).toEqual([]);
  });
});

describe('eras (etapa 3)', () => {
  it('las 4 eras de la unión Era, con orden 1..4 en ese orden', () => {
    expect(datos.eras.map((e) => e.id)).toEqual([...ERAS]);
    expect(datos.eras.map((e) => e.orden)).toEqual([1, 2, 3, 4]);
    for (const e of datos.eras) expect(e.nombre.length).toBeGreaterThan(0);
  });

  it('toda unidad y tecnología usa una era que existe en datos.eras', () => {
    const ids = datos.eras.map((e) => e.id);
    for (const x of [...Object.values(datos.unidades), ...Object.values(datos.tecnologias)]) expect(ids, x.id).toContain(x.era);
  });
});

describe('plantilla de pueblo (etapa 3)', () => {
  it('tecnologiaInicial real del tronco y unidadesIniciales colono + guerrero (P-12)', () => {
    const p = datos.pueblos['plantilla']!;
    const t = datos.tecnologias[p.tecnologiaInicial];
    expect(t, p.tecnologiaInicial).toBeDefined();
    expect(t!.capa).toBe('tronco');
    expect(t!.requisitos).toEqual([]);
    expect(p.unidadesIniciales).toEqual(['colono', 'guerrero']);
    expect(p.nombresCiudades.length).toBeGreaterThan(0);
    expect(repetidos([...p.nombresCiudades])).toEqual([]);
  });
});

describe('reglas nuevas de la etapa 3', () => {
  const r = datos.reglas;

  it('decisiones de Samir (P-n) reflejadas en reglas.json', () => {
    expect(r.rendimientoRio).toEqual({ comida: 1 }); // río +1 comida
    expect(r.curacion.unidad).toBe(10); // P-7
    expect(r.curacion.unidadEnTerritorio).toBe(20); // P-7
    expect(r.unidadCompradaPuedeActuar).toBe(false); // P-4
    expect(r.mejorasCuentanComoCompra).toBe(false); // P-5
    expect(r.comprasPorCiudadPorTurno).toBe(1); // límite: una compra por ciudad y turno
    expect(r.combate.penalizacionHeridas).toBe(0.5); // P-6: hasta la mitad de la fuerza
    expect(r.distanciaMinimaCiudades).toBe(3); // P-10
    expect(r.premiosVestigio.unidad).toBe('explorador');
  });

  it('enteros y rangos con sentido', () => {
    const f: string[] = [];
    const ent0 = { oroInicial: r.oroInicial, culturaInicial: r.culturaInicial, ...r.curacion, comprasPorCiudadPorTurno: r.comprasPorCiudadPorTurno };
    for (const [k, v] of Object.entries(ent0)) if (!enteroNoNegativo(v)) f.push(`${k}: ${v}`);
    const ent1 = {
      vidaUnidad: r.vidaUnidad, vidaCiudadBase: r.vidaCiudadBase, vidaAsentamiento: r.vidaAsentamiento,
      poblacionInicialCiudad: r.poblacionInicialCiudad, distanciaMinimaCiudades: r.distanciaMinimaCiudades,
      distanciaSumarAsentamiento: r.distanciaSumarAsentamiento, base: r.comidaParaCrecer.base,
      oroVestigio: r.premiosVestigio.oro, cienciaVestigio: r.premiosVestigio.ciencia,
      sumarCultura: r.costoSumarAsentamiento.cultura, sumarOro: r.costoSumarAsentamiento.oro,
    };
    for (const [k, v] of Object.entries(ent1)) if (!enteroPositivo(v)) f.push(`${k}: ${v}`);
    if (!enteroNoNegativo(r.visionCiudad)) f.push(`visionCiudad: ${r.visionCiudad}`);
    if (!enteroNoNegativo(r.comidaParaCrecer.porPoblacion)) f.push(`porPoblacion: ${r.comidaParaCrecer.porPoblacion}`);
    f.push(...problemasRendimiento(r.rendimientoRio, 'rendimientoRio'));
    f.push(...problemasRendimiento(r.rendimientoCiudadBase, 'rendimientoCiudadBase'));
    f.push(...problemasRendimiento(r.rendimientoPorHabitante, 'rendimientoPorHabitante'));
    // Listas por índice: empiezan en 0 y suben.
    const sube = (l: readonly number[]) => l.every((x, i) => Number.isInteger(x) && (i === 0 ? x === 0 : x > l[i - 1]!));
    if (!sube(r.poblacionPorNivel)) f.push(`poblacionPorNivel ${JSON.stringify(r.poblacionPorNivel)}`);
    if (!sube(r.experienciaPorRango)) f.push(`experienciaPorRango ${JSON.stringify(r.experienciaPorRango)}`);
    if (!(r.costoCulturaRadio.length === 4 && enteroPositivo(r.costoCulturaRadio[2]) && r.costoCulturaRadio[3]! > r.costoCulturaRadio[2]!)) {
      f.push(`costoCulturaRadio ${JSON.stringify(r.costoCulturaRadio)} (índice = radio destino 2 y 3)`);
    }
    const niv = r.nivelesEspecializacion;
    if (!(niv.length > 0 && niv.every((n, i) => enteroPositivo(n) && n < r.poblacionPorNivel.length && (i === 0 || n > niv[i - 1]!)))) {
      f.push(`nivelesEspecializacion ${JSON.stringify(niv)}`);
    }
    if (r.poblacionInicialCiudad < r.poblacionPorNivel[1]!) f.push('una ciudad nueva nacería en nivel 0');
    expect(f).toEqual([]);
  });

  it('combate: números positivos y fracciones en su rango', () => {
    const c = r.combate;
    for (const [k, v] of Object.entries({ danoBase: c.danoBase, escala: c.escala, fuerzaCiudadBase: c.fuerzaCiudadBase, fuerzaAsentamiento: c.fuerzaAsentamiento })) {
      expect(v, k).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries({ bonoPorRango: c.bonoPorRango, fuerzaCiudadPorPoblacion: c.fuerzaCiudadPorPoblacion, experienciaAtacar: c.experienciaAtacar, experienciaDefender: c.experienciaDefender })) {
      expect(v, k).toBeGreaterThanOrEqual(0);
    }
    expect(c.penalizacionHeridas).toBeGreaterThanOrEqual(0);
    expect(c.penalizacionHeridas).toBeLessThan(1); // con 1, una unidad herida a 0 tendría fuerza 0
    expect(c.fraccionVidaTrasCaptura).toBeGreaterThan(0);
    expect(c.fraccionVidaTrasCaptura).toBeLessThanOrEqual(1);
    expect(Number.isInteger(c.experienciaAtacar) && Number.isInteger(c.experienciaDefender)).toBe(true);
  });
});
