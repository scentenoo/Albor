// Validación de los datos de la etapa 1 (src/data): terrenos, recursos, mejoras, reglas y la
// plantilla de pueblo. Ver docs/contratos.md, "Mínimo de datos para crearPartida (etapa 1)".
import { describe, expect, it } from 'vitest';
import { datos } from '../src/data/index.ts';
// JSON tal cual está en el archivo (para ver claves que index.ts podría esconder).
import terrenosJson from '../src/data/terrenos.json' with { type: 'json' };
import recursosJson from '../src/data/recursos.json' with { type: 'json' };
import mejorasJson from '../src/data/mejoras.json' with { type: 'json' };
import reglasJson from '../src/data/reglas.json' with { type: 'json' };
import plantillaJson from '../src/data/plantilla-pueblo.json' with { type: 'json' };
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
  GeneracionTerreno,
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

const ESQ_REGLAS = {
  vidaUnidad: true, vidaCiudadBase: true, poblacionPorNivel: true, comidaParaCrecer: { base: true, porPoblacion: true },
  nivelesEspecializacion: true, costoCulturaRadio: true, descuentoInspiracion: true, comprasPorCiudadPorTurno: true,
  costoSumarAsentamiento: { cultura: true, oro: true }, premiosVestigio: { oro: true, ciencia: true, unidad: true },
  experienciaPorRango: true, combate: { danoBase: true, escala: true },
  horizonte: { tecnologiaRequerida: true, costoOroPorEtapa: true },
  puntos: { porPoblacion: true, porTecnologia: true, porCasilla: true, porEtapaHorizonte: true, porVictoria: true },
  generacion: ESQ_REGLAS_GENERACION,
} satisfies Record<keyof ReglasGenerales, true | Esquema>;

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
  it.todo('etapa 3: reglas.premiosVestigio.unidad ("explorador") existe en datos.unidades');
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
