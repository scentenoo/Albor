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
import tecnologiasTerrenoJson from '../src/data/tecnologias-terreno.json' with { type: 'json' };
import tecnologiasTerrenoTexto from '../src/data/tecnologias-terreno.json?raw';
import plantillaTexto from '../src/data/plantilla-pueblo.json?raw';
// Etapa 4: un ArchivoPueblo por pueblo. import.meta.glob (de Vite) junta todos los src/data/pueblos/*.json:
// eager = cargados ya (no promesas); con query '?raw', como texto. Así un pueblo nuevo entra solo.
const pueblosJson = import.meta.glob<ArchivoPuebloJson>('../src/data/pueblos/*.json', { import: 'default', eager: true });
const pueblosTexto = import.meta.glob<string>('../src/data/pueblos/*.json', { query: '?raw', import: 'default', eager: true });
// `?raw` (de Vite) trae el archivo como texto: sirve para encontrar claves repetidas, que
// JSON.parse aplasta en silencio (igual que json.loads en Python: gana la última).
import terrenosTexto from '../src/data/terrenos.json?raw';
import recursosTexto from '../src/data/recursos.json?raw';
import mejorasTexto from '../src/data/mejoras.json?raw';
import personalidadesJson from '../src/data/personalidades.json' with { type: 'json' };
import personalidadesTexto from '../src/data/personalidades.json?raw';
import type {
  ArchivoPueblo,
  AspectoTerreno,
  BandaAltura,
  DefMejora,
  DefPueblo,
  DefRecurso,
  DefTerreno,
  DefEdificio,
  DefEra,
  DefDificultadIA,
  DefEspecializacion,
  DefPersonalidad,
  FactorIA,
  DefNivelCamino,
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
/** Los 13 factores de FactorIA (types.ts). `satisfies` + el tipo de abajo: tsc avisa si falta o sobra uno. */
const FACTORES = [
  'atacar', 'defender', 'comprar-militar', 'fundar', 'tomar-asentamiento', 'explorar', 'edificios', 'mejoras',
  'caminos', 'puerto', 'horizonte', 'investigar', 'frenar-lider',
] as const satisfies readonly FactorIA[];
// Si FactorIA gana un valor que no está en FACTORES, este tipo deja de ser never y tsc falla aquí.
const _faltaFactor: Exclude<FactorIA, (typeof FACTORES)[number]> extends never ? true : never = true;
void _faltaFactor;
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
  id: true, nombre: true, terrenosOrigen: true, color: true, coloresAlternos: true, nombresAlternos: true,
  aspecto: { techo: true, detalleUnidad: true, emblema: true },
  tecnologiaInicial: true, tecnologiaOrigen: true, ventaja: { descripcion: true, efectos: true }, unidadesIniciales: true,
  unidadesUnicas: true, edificiosUnicos: true, cumbre: true, nombresCiudades: true, soloPruebas: true,
  lider: { nombre: true, titulo: true }, // formato 6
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
  fuerzaCiudadPorPoblacion: true, experienciaAtacar: true, experienciaDefender: true,
  fraccionVidaTrasCaptura: true,
} satisfies Record<keyof ReglasCombate, true>;

const ESQ_DIFICULTAD = { probError: true, frenaLider: true, coordina: true } satisfies Record<keyof DefDificultadIA, true>;
const ESQ_ETAPA_HORIZONTE = { nombre: true, descripcion: true } satisfies Record<keyof ReglasGenerales["horizonte"]["etapas"][number], true>;

const ESQ_REGLAS = {
  vidaUnidad: true, vidaCiudadBase: true, oroInicial: true, culturaInicial: true, rendimientoRio: ESQ_RENDIMIENTO,
  rendimientoCiudadBase: ESQ_RENDIMIENTO, rendimientoPorHabitante: ESQ_RENDIMIENTO, poblacionInicialCiudad: true,
  distanciaMinimaCiudades: true, visionCiudad: true,
  curacion: { unidad: true, unidadEnTerritorio: true, ciudad: true },
  unidadCompradaPuedeActuar: true, mejorasCuentanComoCompra: true,
  poblacionPorNivel: true, comidaParaCrecer: { base: true, porPoblacion: true },
  nivelesEspecializacion: true, costoCulturaRadio: true, descuentoInspiracion: true, comprasPorCiudadPorTurno: true,
  premiosVestigio: { oro: true, ciencia: true, unidad: true },
  experienciaPorRango: true, combate: ESQ_REGLAS_COMBATE,
  // Formato 6: el Horizonte con nombre y etapas (lista de objetos: sus claves se revisan aparte).
  horizonte: { tecnologiaRequerida: true, costoOroPorEtapa: true, nombre: true, descripcion: true, etapas: true },
  diplomacia: { turnosTregua: true, turnosAviso: true, vigenciaAviso: true },
  victorias: { umbralCerca: true },
  ia: { facil: ESQ_DIFICULTAD, normal: ESQ_DIFICULTAD, dificil: ESQ_DIFICULTAD },
  puntos: { porPoblacion: true, porTecnologia: true, porCasilla: true, porEtapaHorizonte: true, porVictoria: true },
  generacion: ESQ_REGLAS_GENERACION,
  // Formato 5 (etapa 4c).
  // Etapa 4d: `niveles` es una lista de objetos; sus claves se revisan aparte (ESQ_NIVEL_CAMINO).
  caminos: { tecnologia: true, costoOro: true, oroPorCiudadConectada: true, niveles: true }, movimiento: { extraRio: true },
} satisfies Record<keyof ReglasGenerales, true | Esquema>;

const ESQ_UNIDAD = {
  id: true, nombre: true, clase: true, era: true, costoOro: true, fuerza: true, fuerzaDistancia: true, alcance: true,
  movimiento: true, vision: true, puedeFundar: true, requiereTecnologia: true, requiereRecurso: true, pueblo: true,
  reemplaza: true,
} satisfies Record<keyof DefUnidad, true | Esquema>;

const ESQ_EDIFICIO = {
  id: true, nombre: true, costoOro: true, rendimiento: ESQ_RENDIMIENTO, efectos: true, requiereTecnologia: true,
  requiereRecurso: true, especializacion: true, nivelMinimoCiudad: true, pueblo: true, puerto: true,
} satisfies Record<keyof DefEdificio, true | Esquema>;

const ESQ_TECNOLOGIA = {
  id: true, nombre: true, era: true, capa: true, pueblo: true, costo: true, requisitos: true, apareceCon: true,
  inspiracion: true, requiereRecurso: true, esCumbre: true, empujaVictoria: true,
  desbloquea: { unidades: true, edificios: true, mejoras: true, efectos: true }, descripcion: true,
} satisfies Record<keyof DefTecnologia, true | Esquema>;

// `niveles` es una lista de objetos: sus claves se revisan aparte (ver la prueba de especializaciones).
const ESQ_ESPECIALIZACION = { id: true, nombre: true, descripcion: true, niveles: true } satisfies Record<keyof DefEspecializacion, true>;
const ESQ_NIVEL_ESPECIALIZACION = { nivel: true, efectos: true } satisfies Record<keyof DefEspecializacion['niveles'][number], true>;
// Etapa 4d: un nivel de camino y su costo (las dos variantes de CostoPasoCamino tienen las mismas claves).
const ESQ_NIVEL_CAMINO = { nivel: true, tecnologia: true, costo: { tipo: true, fracciones: true } } satisfies Record<keyof DefNivelCamino, true | Esquema>;
const ESQ_ERA = { id: true, nombre: true, orden: true } satisfies Record<keyof DefEra, true>;

const ESQ_POR_TAMANO = {
  ancho: true, alto: true, limiteTurnos: true, rivales: true, etapasHorizonte: true,
  distanciaMinimaInicios: true, vestigios: true, asentamientosLibres: true, rios: true, rivalesMinimo: true, costoOroPorEtapaHorizonte: true,
} satisfies Record<keyof ReglasPorTamano, true | Esquema>;

// Formato 6: una personalidad de la IA (src/data/personalidades.json).
const ESQ_PERSONALIDAD = {
  id: true, nombre: true, descripcion: true, emblema: true,
  pesos: Object.fromEntries(FACTORES.map((f) => [f, true])) as Record<FactorIA, true>,
  guerra: { ventajaParaAvisar: true, turnosParaAceptarPaz: true }, reservaOro: true,
  frases: { saludo: true, aviso: true, declara: true, aceptaPazPerdiendo: true, aceptaPazCansancio: true, rechazaPaz: true, proponePaz: true },
} satisfies Record<keyof DefPersonalidad, true | Esquema>;

const ESQ_ARCHIVO_PUEBLO = { pueblo: ESQ_PUEBLO, tecnologias: true, unidades: true, edificios: true } satisfies Record<keyof ArchivoPueblo, true | Esquema>;

/** Un src/data/pueblos/<id>.json tal como lo lee el glob (sin confiar en su forma: eso se revisa). */
type ArchivoPuebloJson = {
  pueblo: { id: string };
  tecnologias: Record<string, unknown>;
  unidades: Record<string, unknown>;
  edificios: Record<string, unknown>;
};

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

/** Problemas de una lista de costos del Horizonte: enteros ≥ 1, que no bajan, no más que `maxEtapas`. */
function problemasListaCostos(costos: readonly number[], maxEtapas: number): string[] {
  const p: string[] = [];
  if (costos.length > maxEtapas) p.push(`${costos.length} costos y solo ${maxEtapas} etapas`);
  costos.forEach((c, k) => {
    if (!Number.isInteger(c) || c < 1) p.push(`costo[${k}] = ${c} no es entero ≥ 1`);
    if (k > 0 && c < costos[k - 1]!) p.push(`costo[${k}] = ${c} baja`);
  });
  return p;
}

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
    reglasJson.reglas.caminos.niveles.forEach((n, k) => fallas.push(...clavesDesconocidas(n, ESQ_NIVEL_CAMINO, `reglas.caminos.niveles[${k}]`)));
    // Formato 6.
    reglasJson.reglas.horizonte.etapas.forEach((n, k) => fallas.push(...clavesDesconocidas(n, ESQ_ETAPA_HORIZONTE, `reglas.horizonte.etapas[${k}]`)));
    for (const [id, p] of Object.entries(personalidadesJson)) fallas.push(...clavesDesconocidas(p, ESQ_PERSONALIDAD, `personalidades.${id}`));
    // Etapa 4: ramas de terreno y un ArchivoPueblo por pueblo (con todo lo suyo adentro).
    for (const [id, t] of Object.entries(tecnologiasTerrenoJson)) fallas.push(...clavesDesconocidas(t, ESQ_TECNOLOGIA, `tecnologias-terreno.${id}`));
    for (const [archivo, a] of Object.entries(pueblosJson)) {
      fallas.push(...clavesDesconocidas(a, ESQ_ARCHIVO_PUEBLO, archivo));
      for (const [id, t] of Object.entries(a.tecnologias)) fallas.push(...clavesDesconocidas(t, ESQ_TECNOLOGIA, `${archivo}.tecnologias.${id}`));
      for (const [id, u] of Object.entries(a.unidades)) fallas.push(...clavesDesconocidas(u, ESQ_UNIDAD, `${archivo}.unidades.${id}`));
      for (const [id, b] of Object.entries(a.edificios)) fallas.push(...clavesDesconocidas(b, ESQ_EDIFICIO, `${archivo}.edificios.${id}`));
    }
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
  // Desde la etapa 4 las unidades y edificios únicos viven en src/data/pueblos/*.json: aquí van
  // las tablas de UN archivo; los archivos de pueblo se revisan en la prueba siguiente.
  const tablas = [
    ['terrenos', datos.terrenos, terrenosTexto],
    ['recursos', datos.recursos, recursosTexto],
    ['mejoras', datos.mejoras, mejorasTexto],
    ['unidades.json', unidadesJson, unidadesTexto],
    ['edificios.json', edificiosJson, edificiosTexto],
    ['tecnologias-tronco.json', tecnologiasTroncoJson, tecnologiasTroncoTexto],
    ['tecnologias-terreno.json', tecnologiasTerrenoJson, tecnologiasTerrenoTexto],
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

  it('pueblos/*.json: hay 3 (tarqa, aveli, kauri), nombre de archivo == id, ids sin repetir y clave == id', () => {
    const f: string[] = [];
    const archivos = Object.keys(pueblosJson);
    const idDeArchivo = (a: string) => a.replace(/^.*\/([^/]+)\.json$/, '$1');
    expect(archivos.map(idDeArchivo).sort()).toEqual(['aveli', 'kauri', 'tarqa']);
    for (const [archivo, a] of Object.entries(pueblosJson)) {
      if (a.pueblo.id !== idDeArchivo(archivo)) f.push(`${archivo}: pueblo.id '${a.pueblo.id}'`);
      const enTexto = idsEnTexto(pueblosTexto[archivo]!);
      if (repetidos(enTexto).length > 0) f.push(`${archivo}: ids repetidos ${repetidos(enTexto).join(', ')}`);
      // 1 (el pueblo) + sus tecnologías, unidades y edificios: si no da, una clave repetida se aplastó.
      const n = 1 + Object.keys(a.tecnologias).length + Object.keys(a.unidades).length + Object.keys(a.edificios).length;
      if (enTexto.length !== n) f.push(`${archivo}: ${enTexto.length} "id" en el texto y ${n} en el JSON`);
      for (const tabla of [a.tecnologias, a.unidades, a.edificios]) {
        for (const [clave, def] of Object.entries(tabla)) {
          if ((def as { id?: unknown }).id !== clave) f.push(`${archivo}: clave '${clave}' con id '${String((def as { id?: unknown }).id)}'`);
          if (!KEBAB.test(clave)) f.push(`${archivo}: '${clave}' no es kebab-case`);
        }
      }
    }
    expect(f).toEqual([]);
  });

  it('index.ts junta todo: unidades, edificios y tecnologías = archivos comunes + los de cada pueblo', () => {
    const archivos = Object.values(pueblosJson);
    const suma = (base: object, campo: 'unidades' | 'edificios' | 'tecnologias') =>
      [...Object.keys(base), ...archivos.flatMap((a) => Object.keys(a[campo]))].sort();
    expect(Object.keys(datos.unidades).sort()).toEqual(suma(unidadesJson, 'unidades'));
    expect(Object.keys(datos.edificios).sort()).toEqual(suma(edificiosJson, 'edificios'));
    expect(Object.keys(datos.tecnologias).sort()).toEqual(
      [...Object.keys(tecnologiasTroncoJson), ...Object.keys(tecnologiasTerrenoJson), ...archivos.flatMap((a) => Object.keys(a.tecnologias))].sort(),
    );
    expect(Object.keys(datos.pueblos).sort()).toEqual(['plantilla', ...archivos.map((a) => a.pueblo.id)].sort());
  });

  it('ids únicos en TODO src/data (contrato: ningún id se repite entre archivos)', () => {
    const textos = [
      terrenosTexto, recursosTexto, mejorasTexto, unidadesTexto, edificiosTexto, tecnologiasTroncoTexto,
      tecnologiasTerrenoTexto, plantillaTexto, ...Object.values(pueblosTexto),
    ];
    const todos = [...textos.flatMap(idsEnTexto), ...Object.keys(especializacionesJson)];
    expect(repetidos(todos)).toEqual([]);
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

  it('pueblos → terrenosOrigen existentes (pueden ser de agua: Avelí ["costa"]); unidadesIniciales existentes', () => {
    // Aclaración del 21 dic (etapa 4): terrenosOrigen puede tener agua y cuenta cualquier casilla de esos
    // terrenos. Lo que sí se pide: que exista, que se pueda pisar o navegar, y que no sea SOLO agua si el
    // pueblo no lleva un barco (si no, nada suyo podría usar ese origen).
    const fallas: string[] = [];
    for (const p of Object.values(datos.pueblos)) {
      for (const t of p.terrenosOrigen) {
        const d = datos.terrenos[t];
        if (d === undefined) fallas.push(`${p.id} → terreno de origen '${t}'`);
        else if (!d.transitable) fallas.push(`${p.id}: terreno de origen '${t}' no es transitable`);
      }
      const soloAgua = p.terrenosOrigen.length > 0 && p.terrenosOrigen.every((t) => datos.terrenos[t]?.esAgua === true);
      if (soloAgua && !p.unidadesIniciales.some((u) => datos.unidades[u]?.clase === 'naval')) fallas.push(`${p.id}: origen solo de agua sin barco inicial`);
      for (const u of p.unidadesIniciales) if (!Object.hasOwn(datos.unidades, u)) fallas.push(`${p.id} → unidad '${u}'`);
    }
    expect(fallas).toEqual([]);
  });

  it('reglas.premiosVestigio.unidad existe en datos.unidades', () => {
    expect(Object.hasOwn(datos.unidades, datos.reglas.premiosVestigio.unidad)).toBe(true);
  });

  it('reglas.horizonte.tecnologiaRequerida ("mecanica-celeste") existe, es del tronco y de engranajes', () => {
    const t = datos.tecnologias[datos.reglas.horizonte.tecnologiaRequerida];
    expect(datos.reglas.horizonte.tecnologiaRequerida).toBe('mecanica-celeste');
    expect(t).toMatchObject({ capa: 'tronco', era: 'engranajes' });
  });

  it('tecnologiaInicial de cada pueblo existe; tecnologiaOrigen es de capa terreno; cumbre existe (salvo soloPruebas)', () => {
    const f: string[] = [];
    for (const p of Object.values(datos.pueblos)) {
      if (!Object.hasOwn(datos.tecnologias, p.tecnologiaInicial)) f.push(`${p.id}: tecnologiaInicial '${p.tecnologiaInicial}' no existe`);
      if (p.tecnologiaOrigen !== undefined && datos.tecnologias[p.tecnologiaOrigen]?.capa !== 'terreno') f.push(`${p.id}: tecnologiaOrigen '${p.tecnologiaOrigen}' no es de capa terreno`);
      if (p.soloPruebas !== true && !Object.hasOwn(datos.tecnologias, p.cumbre)) f.push(`${p.id}: cumbre '${p.cumbre}' no existe`);
    }
    expect(f).toEqual([]);
    // La plantilla es la única de pruebas y la UI no la ofrece.
    expect(Object.values(datos.pueblos).filter((p) => p.soloPruebas === true).map((p) => p.id)).toEqual(['plantilla']);
  });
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

/** Efectos de alcance jugador: no valen en edificios ni especializaciones (contrato, "Efectos" y "Efectos nuevos"). */
const SOLO_DE_JUGADOR = ['fuerza-unidades', 'vision-extra', 'movimiento-terreno', 'defensa-terreno', 'movimiento-extra', 'curacion-extra', 'puntos'] as const;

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
    // --- Nuevos en la etapa 4 (formato 4; 'unidad-naval-inicial' se quitó) ---
    case 'movimiento-terreno':
      if (!Array.isArray(e.terrenos) || e.terrenos.length === 0 || !e.terrenos.every(terrenoExiste)) f.push(`${donde}: terrenos ${JSON.stringify(e.terrenos)}`);
      if (!enteroPositivo(e.costo)) f.push(`${donde}: costo ${String(e.costo)}`);
      break;
    case 'defensa-terreno':
      if (!Array.isArray(e.terrenos) || e.terrenos.length === 0 || !e.terrenos.every(terrenoExiste)) f.push(`${donde}: terrenos ${JSON.stringify(e.terrenos)}`);
      if (!enteroPositivo(e.porcentaje)) f.push(`${donde}: porcentaje ${String(e.porcentaje)}`);
      break;
    case 'movimiento-extra':
      if (e.clase !== undefined && !incluye(CLASES_UNIDAD, e.clase)) f.push(`${donde}: clase '${String(e.clase)}'`);
      if (!enteroPositivo(e.extra)) f.push(`${donde}: extra ${String(e.extra)}`);
      break;
    case 'curacion-extra':
    case 'puntos':
      if (!enteroPositivo(e.extra)) f.push(`${donde}: extra ${String(e.extra)}`);
      break;
    default: {
      const t: never = e; // si la unión Efecto crece, tsc avisa aquí
      f.push(`${donde}: tipo de efecto desconocido ${JSON.stringify(t)}`);
    }
  }
  if (ambito === 'ciudad' && incluye(SOLO_DE_JUGADOR, e.tipo)) f.push(`${donde}: '${e.tipo}' no vale en efectos de ciudad`);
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
    // Etapa 4: los 5 nuevos valen en jugador (tecnologías, ventaja) y nunca en ciudad.
    const nuevos: Efecto[] = [
      { tipo: 'movimiento-terreno', terrenos: ['montana'], costo: 2 },
      { tipo: 'defensa-terreno', terrenos: ['colinas'], porcentaje: 10 },
      { tipo: 'movimiento-extra', clase: 'naval', extra: 1 },
      { tipo: 'curacion-extra', extra: 5 },
      { tipo: 'puntos', extra: 50 },
    ];
    for (const e of nuevos) {
      expect(problemasEfecto(e, 'x', 'jugador'), e.tipo).toEqual([]);
      expect(problemasEfecto(e, 'x', 'ciudad'), e.tipo).toHaveLength(1);
    }
    expect(problemasEfecto({ tipo: 'movimiento-terreno', terrenos: [], costo: 1 }, 'x', 'jugador')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'movimiento-extra', clase: 'nave' as never, extra: 1 }, 'x', 'jugador')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'puntos', extra: 0 }, 'x', 'jugador')).toHaveLength(1);
    expect(problemasEfecto({ tipo: 'unidad-naval-inicial' } as unknown as Efecto, 'x', 'jugador')).toHaveLength(1); // ya no existe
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
      } else if (u.clase === 'naval') {
        // Etapa 4: un barco puede disparar; si trae uno de los dos campos, trae los dos.
        if ((u.fuerzaDistancia !== undefined || u.alcance !== undefined) && (!enteroPositivo(u.fuerzaDistancia) || !enteroPositivo(u.alcance))) f.push(`${u.id}: barco con fuerzaDistancia/alcance a medias`);
      } else if (u.fuerzaDistancia !== undefined || u.alcance !== undefined) {
        f.push(`${u.id}: fuerzaDistancia/alcance sin ser de clase distancia ni naval (el motor no los usaría)`);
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
      vidaUnidad: r.vidaUnidad, vidaCiudadBase: r.vidaCiudadBase,
      poblacionInicialCiudad: r.poblacionInicialCiudad, distanciaMinimaCiudades: r.distanciaMinimaCiudades,
      base: r.comidaParaCrecer.base, costoCamino: r.caminos.costoOro,
      oroVestigio: r.premiosVestigio.oro, cienciaVestigio: r.premiosVestigio.ciencia,
    };
    for (const [k, v] of Object.entries(ent1)) if (!enteroPositivo(v)) f.push(`${k}: ${v}`);
    if (!enteroNoNegativo(r.caminos.oroPorCiudadConectada)) f.push(`oroPorCiudadConectada: ${r.caminos.oroPorCiudadConectada}`);
    if (!enteroNoNegativo(r.movimiento.extraRio)) f.push(`extraRio: ${r.movimiento.extraRio}`);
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
    for (const [k, v] of Object.entries({ danoBase: c.danoBase, escala: c.escala, fuerzaCiudadBase: c.fuerzaCiudadBase })) {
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

// =============================================================================
// Etapa 4: forma del árbol en sus 3 capas, pueblos y cumbres (docs/contratos.md → "Investigación y
// pueblos", "Las tres capas y la forma del árbol", "Pueblos repetidos", "Cumbre", "Mínimo de datos
// desde la etapa 4"). Cada prueba junta todos los problemas y pide la lista vacía.
// =============================================================================

const ORDEN_ERA: Record<string, number> = Object.fromEntries(datos.eras.map((e) => [e.id, e.orden]));
const COLOR = /^#[0-9a-f]{6}$/;
const pueblosReales = Object.values(datos.pueblos).filter((p) => p.soloPruebas !== true);
const tecs = Object.values(datos.tecnologias);
const deCapa = (capa: string) => tecs.filter((t) => t.capa === capa);

/** Requisitos cerrados (requisitos de requisitos…), sin la tecnología misma. */
function cerrados(id: string): Set<string> {
  const vistos = new Set<string>();
  const pila = [...(datos.tecnologias[id]?.requisitos ?? [])];
  while (pila.length > 0) {
    const r = pila.pop()!;
    if (vistos.has(r)) continue;
    vistos.add(r);
    pila.push(...(datos.tecnologias[r]?.requisitos ?? []));
  }
  return vistos;
}

/** Cuántas por era (en el orden de datos.eras): [aldeas, caminos, velas, engranajes]. */
const porEra = (lista: readonly DefTecnologia[]) => datos.eras.map((e) => lista.filter((t) => t.era === e.id).length);

describe('árbol: capa tronco (etapa 4)', () => {
  const tronco = deCapa('tronco');

  it('16 tecnologías, exactamente 4 por era', () => {
    expect(tronco).toHaveLength(16);
    expect(porEra(tronco)).toEqual([4, 4, 4, 4]);
  });

  it('sin pueblo ni apareceCon; requisitos solo del tronco; una sola sin requisitos = tecnologiaInicial de todos', () => {
    const f: string[] = [];
    for (const t of tronco) {
      if (t.pueblo !== undefined) f.push(`${t.id}: tiene pueblo`);
      if (t.apareceCon !== undefined) f.push(`${t.id}: tiene apareceCon`);
      for (const r of t.requisitos) if (datos.tecnologias[r]?.capa !== 'tronco') f.push(`${t.id}: requisito '${r}' no es del tronco`);
    }
    expect(f).toEqual([]);
    expect(tronco.filter((t) => t.requisitos.length === 0).map((t) => t.id)).toEqual(['fogon-comun']);
    for (const p of Object.values(datos.pueblos)) expect(p.tecnologiaInicial, p.id).toBe('fogon-comun');
  });

  it('incluye mecanica-celeste (la del Proyecto Horizonte) en engranajes', () => {
    expect(datos.tecnologias['mecanica-celeste']).toMatchObject({ capa: 'tronco', era: 'engranajes' });
  });
});

describe('árbol: capa propia, un árbol por pueblo (etapa 4)', () => {
  it('ninguna propia apunta a un pueblo de pruebas; los 3 pueblos reales existen', () => {
    expect(pueblosReales.map((p) => p.id).sort()).toEqual(['aveli', 'kauri', 'tarqa']);
    expect(deCapa('propia').filter((t) => datos.pueblos[t.pueblo ?? '']?.soloPruebas === true).map((t) => t.id)).toEqual([]);
  });

  it.each(pueblosReales.map((p) => p.id))('%s: 12 propias, 3 o 4 por era; requisitos del tronco o de su pueblo', (id) => {
    const propias = deCapa('propia').filter((t) => t.pueblo === id);
    expect(propias).toHaveLength(12);
    for (const [k, n] of porEra(propias).entries()) expect([3, 4], `${id} era ${datos.eras[k]!.id}: ${n}`).toContain(n);
    const f: string[] = [];
    for (const t of propias) {
      if (t.apareceCon !== undefined) f.push(`${t.id}: propia con apareceCon`);
      for (const r of t.requisitos) {
        const d = datos.tecnologias[r];
        if (!(d?.capa === 'tronco' || (d?.capa === 'propia' && d.pueblo === id))) f.push(`${t.id}: requisito '${r}' no es del tronco ni de ${id}`);
      }
    }
    expect(f).toEqual([]);
  });

  it.each(pueblosReales.map((p) => p.id))('%s: una sola cumbre, = DefPueblo.cumbre, de engranajes, con empujaVictoria, la más cara y con efecto puntos', (id) => {
    const p = datos.pueblos[id]!;
    const propias = deCapa('propia').filter((t) => t.pueblo === id);
    const cumbres = propias.filter((t) => t.esCumbre === true);
    expect(cumbres.map((t) => t.id)).toEqual([p.cumbre]);
    const c = cumbres[0]!;
    expect(c.era).toBe('engranajes');
    expect(c.empujaVictoria).toBeDefined();
    expect(['dominio', 'ciencia', 'puntuacion', 'economia', 'cultura', 'diplomacia']).toContain(c.empujaVictoria);
    // La más cara de su árbol propio (estricto: ninguna otra cuesta lo mismo o más).
    for (const t of propias) if (t.id !== c.id) expect(t.costo, `${t.id} vs cumbre`).toBeLessThan(c.costo);
    // P4-3: efecto fuerte + { tipo: 'puntos', extra: N } con N > 0.
    const efectos = c.desbloquea.efectos ?? [];
    const puntos = efectos.filter((e) => e.tipo === 'puntos');
    expect(puntos).toHaveLength(1);
    expect(efectos.length).toBeGreaterThanOrEqual(2);
    // Ninguna otra tecnología da puntos (es "lo de las cumbres").
    expect(tecs.filter((t) => t.esCumbre !== true && (t.desbloquea.efectos ?? []).some((e) => e.tipo === 'puntos')).map((t) => t.id)).toEqual([]);
  });

  it.each(pueblosReales.map((p) => p.id))('%s: los requisitos cerrados de la cumbre tienen al menos una propia de cada era', (id) => {
    const p = datos.pueblos[id]!;
    const camino = [...cerrados(p.cumbre)].map((r) => datos.tecnologias[r]!).filter((t) => t.capa === 'propia');
    // Las de engranajes cuentan contando la cumbre misma.
    const eras = new Set([...camino.map((t) => t.era), 'engranajes']);
    expect([...eras].sort()).toEqual([...ERAS].sort());
  });

  it.each(pueblosReales.map((p) => p.id))('%s: la cumbre es alcanzable sin recurso estratégico ni rama de terreno (P4-2)', (id) => {
    const p = datos.pueblos[id]!;
    const camino = [p.cumbre, ...cerrados(p.cumbre)].map((r) => datos.tecnologias[r]!);
    expect(camino.filter((t) => t.requiereRecurso !== undefined).map((t) => t.id)).toEqual([]);
    expect(camino.filter((t) => t.capa === 'terreno').map((t) => t.id)).toEqual([]);
    expect(camino.filter((t) => t.capa === 'propia' && t.pueblo !== id).map((t) => t.id)).toEqual([]);
  });
});

describe('árbol: capa terreno (etapa 4)', () => {
  const terreno = deCapa('terreno');

  it('9 ramas, sin pueblo, con apareceCon válido; requisitos del tronco o de terreno', () => {
    expect(terreno).toHaveLength(9);
    const f: string[] = [];
    for (const t of terreno) {
      if (t.pueblo !== undefined) f.push(`${t.id}: tiene pueblo`);
      const a = t.apareceCon;
      if (a === undefined) f.push(`${t.id}: sin apareceCon`);
      else if (a.tipo === 'terreno-visto') {
        if (!Array.isArray(a.terrenos) || a.terrenos.length === 0) f.push(`${t.id}: apareceCon.terrenos vacío`);
        for (const x of a.terrenos ?? []) if (!Object.hasOwn(datos.terrenos, x)) f.push(`${t.id}: apareceCon terreno '${x}' no existe`);
      } else if (a.tipo === 'recurso-visto') {
        if (!Array.isArray(a.recursos) || a.recursos.length === 0) f.push(`${t.id}: apareceCon.recursos vacío`);
        for (const x of a.recursos ?? []) if (!Object.hasOwn(datos.recursos, x)) f.push(`${t.id}: apareceCon recurso '${x}' no existe`);
      } else f.push(`${t.id}: apareceCon.tipo '${String((a as { tipo: unknown }).tipo)}'`);
      for (const r of t.requisitos) {
        const c = datos.tecnologias[r]?.capa;
        if (c !== 'tronco' && c !== 'terreno') f.push(`${t.id}: requisito '${r}' de capa ${String(c)}`);
      }
    }
    expect(f).toEqual([]);
  });

  it('mínimo del contrato: al menos una con requiereRecurso y una con inspiracion', () => {
    expect(terreno.some((t) => t.requiereRecurso !== undefined)).toBe(true);
    expect(tecs.some((t) => t.inspiracion !== undefined)).toBe(true);
  });
});

describe('árbol: reglas para todas las capas (etapa 4)', () => {
  it('apareceCon solo en terreno; esCumbre/empujaVictoria solo en propias; pueblo solo en propias', () => {
    const f: string[] = [];
    for (const t of tecs) {
      if (t.apareceCon !== undefined && t.capa !== 'terreno') f.push(`${t.id}: apareceCon en capa ${t.capa}`);
      if ((t.esCumbre !== undefined || t.empujaVictoria !== undefined) && t.capa !== 'propia') f.push(`${t.id}: cumbre fuera de propia`);
      if (t.empujaVictoria !== undefined && t.esCumbre !== true) f.push(`${t.id}: empujaVictoria sin ser cumbre`);
      if (t.pueblo !== undefined && t.capa !== 'propia') f.push(`${t.id}: pueblo en capa ${t.capa}`);
    }
    expect(f).toEqual([]);
  });

  it('la era de cada requisito ≤ la de la tecnología; desde caminos, al menos un requisito de la era anterior o la misma', () => {
    const f: string[] = [];
    for (const t of tecs) {
      const o = ORDEN_ERA[t.era]!;
      for (const r of t.requisitos) {
        const d = datos.tecnologias[r];
        if (d !== undefined && ORDEN_ERA[d.era]! > o) f.push(`${t.id} (${t.era}) pide ${r} (${d.era}), de una era posterior`);
      }
      if (o > 1 && !t.requisitos.some((r) => [o - 1, o].includes(ORDEN_ERA[datos.tecnologias[r]?.era ?? '']!))) {
        f.push(`${t.id} (${t.era}): ningún requisito de la era anterior o la misma`);
      }
    }
    expect(f).toEqual([]);
  });

  it('requiereRecurso solo en capa terreno y con recursos estratégicos; inspiracion con recursos que existen', () => {
    const f: string[] = [];
    for (const t of tecs) {
      if (t.requiereRecurso !== undefined) {
        if (t.capa !== 'terreno') f.push(`${t.id}: requiereRecurso en capa ${t.capa} (P4-2)`);
        if (datos.recursos[t.requiereRecurso]?.categoria !== 'estrategico') f.push(`${t.id}: requiereRecurso '${t.requiereRecurso}' no es estratégico`);
      }
      if (t.inspiracion !== undefined && !Object.hasOwn(datos.recursos, t.inspiracion)) f.push(`${t.id}: inspiracion '${t.inspiracion}' no existe`);
    }
    expect(f).toEqual([]);
  });

  it('sin ciclos en el árbol completo (repetido aquí a propósito: tronco + propias + terreno)', () => {
    for (const t of tecs) expect(cerrados(t.id).has(t.id), t.id).toBe(false);
  });
});

describe('unidades y edificios únicos (etapa 4)', () => {
  it.each(pueblosReales.map((p) => p.id))('%s: 2–3 unidades y 2 edificios únicos, listados ⇔ con pueblo, y piden una tecnología propia suya', (id) => {
    const p = datos.pueblos[id]!;
    const f: string[] = [];
    if (p.unidadesUnicas.length < 2 || p.unidadesUnicas.length > 3) f.push(`${p.unidadesUnicas.length} unidades únicas`);
    if (p.edificiosUnicos.length !== 2) f.push(`${p.edificiosUnicos.length} edificios únicos`);
    const conPuebloU = Object.values(datos.unidades).filter((u) => u.pueblo === id).map((u) => u.id).sort();
    const conPuebloE = Object.values(datos.edificios).filter((b) => b.pueblo === id).map((b) => b.id).sort();
    if (JSON.stringify(conPuebloU) !== JSON.stringify([...p.unidadesUnicas].sort())) f.push(`unidades con pueblo ${conPuebloU} ≠ unidadesUnicas ${p.unidadesUnicas}`);
    if (JSON.stringify(conPuebloE) !== JSON.stringify([...p.edificiosUnicos].sort())) f.push(`edificios con pueblo ${conPuebloE} ≠ edificiosUnicos ${p.edificiosUnicos}`);
    for (const x of [...p.unidadesUnicas.map((u) => datos.unidades[u]), ...p.edificiosUnicos.map((b) => datos.edificios[b])]) {
      if (x === undefined) { f.push('único que no existe'); continue; }
      const t = x.requiereTecnologia === undefined ? undefined : datos.tecnologias[x.requiereTecnologia];
      if (t?.capa !== 'propia' || t.pueblo !== id) f.push(`${x.id}: requiereTecnologia '${String(x.requiereTecnologia)}' no es una propia de ${id}`);
    }
    for (const u of p.unidadesUnicas.map((u) => datos.unidades[u]!)) {
      if (u.reemplaza === undefined) continue;
      const r = datos.unidades[u.reemplaza];
      if (r === undefined || r.pueblo !== undefined) f.push(`${u.id}: reemplaza '${u.reemplaza}', que no es una unidad común`);
      else if (r.clase !== u.clase) f.push(`${u.id} (${u.clase}) reemplaza a ${r.id} (${r.clase}): clase distinta`);
    }
    expect(f).toEqual([]);
  });

  it('dos únicas del mismo pueblo no reemplazan a la misma unidad común', () => {
    for (const p of pueblosReales) {
      const r = p.unidadesUnicas.map((u) => datos.unidades[u]!.reemplaza).filter((x) => x !== undefined);
      expect(repetidos(r), p.id).toEqual([]);
    }
  });

  it('comunes de las eras nuevas: al menos una militar por era y al menos una naval', () => {
    const comunes = Object.values(datos.unidades).filter((u) => u.pueblo === undefined);
    for (const era of ERAS) {
      expect(comunes.some((u) => u.era === era && u.clase !== 'civil' && u.clase !== 'exploracion'), era).toBe(true);
    }
    expect(comunes.some((u) => u.clase === 'naval')).toBe(true);
  });

  it('las mejoras que piden tecnología piden una rama de terreno o del tronco (no una propia)', () => {
    const f = Object.values(datos.mejoras)
      .filter((m) => m.requiereTecnologia !== undefined && datos.tecnologias[m.requiereTecnologia]?.capa === 'propia')
      .map((m) => m.id);
    expect(f).toEqual([]);
  });
});

describe('pueblos reales: colores, nombres y aspecto (etapa 4)', () => {
  it('color y coloresAlternos "#rrggbb" en minúsculas, todos distintos entre sí y de los otros pueblos', () => {
    const f: string[] = [];
    const todos: string[] = [];
    for (const p of Object.values(datos.pueblos)) {
      for (const c of [p.color, ...(p.coloresAlternos ?? [])]) {
        if (!COLOR.test(c)) f.push(`${p.id}: color '${c}'`);
        todos.push(c);
      }
    }
    expect(f).toEqual([]);
    expect(repetidos(todos)).toEqual([]);
  });

  it.each(pueblosReales.map((p) => p.id))('%s: coloresAlternos y nombresAlternos (para 4 rivales en mediano), ≥ 8 nombres de ciudad, emblema', (id) => {
    const p = datos.pueblos[id]!;
    // Con 5 jugadores en mediano un pueblo puede salir hasta 5 veces: 4 alternos cubren todas.
    const maxVueltas = 1 + datos.reglasPorTamano.mediano.rivales;
    expect((p.coloresAlternos ?? []).length).toBeGreaterThanOrEqual(maxVueltas - 1);
    expect((p.nombresAlternos ?? []).length).toBeGreaterThanOrEqual(maxVueltas - 1);
    const nombres = [p.nombre, ...(p.nombresAlternos ?? [])];
    expect(repetidos(nombres)).toEqual([]);
    for (const n of nombres) expect(n.trim().length).toBeGreaterThan(0);
    expect(p.nombresCiudades.length).toBeGreaterThanOrEqual(8);
    expect(repetidos([...p.nombresCiudades])).toEqual([]);
    expect(p.aspecto.techo.length).toBeGreaterThan(0);
    expect(p.aspecto.detalleUnidad.length).toBeGreaterThan(0);
    expect(p.aspecto.emblema ?? '').not.toBe('');
    expect(p.tecnologiaOrigen).toBeDefined();
    expect(p.ventaja.descripcion.trim().length).toBeGreaterThan(0);
  });

  it('los 3 pueblos tienen aspectos distintos (techo, detalle y emblema)', () => {
    for (const campo of ['techo', 'detalleUnidad', 'emblema'] as const) {
      expect(repetidos(pueblosReales.map((p) => p.aspecto[campo] ?? '')), campo).toEqual([]);
    }
  });

  it('ventajas del diseño: Tarqa con Minería y vision-extra en alturas; Avelí con Pesca y un barco inicial; Kauri con Recolección y madera', () => {
    const t = datos.pueblos['tarqa']!;
    expect(t.tecnologiaOrigen).toBe('mineria');
    expect(t.ventaja.efectos).toContainEqual(expect.objectContaining({ tipo: 'vision-extra' }));
    const a = datos.pueblos['aveli']!;
    expect(a.tecnologiaOrigen).toBe('pesca');
    expect(a.unidadesIniciales.some((u) => datos.unidades[u]?.clase === 'naval')).toBe(true);
    const k = datos.pueblos['kauri']!;
    expect(k.tecnologiaOrigen).toBe('recoleccion');
    expect(k.ventaja.efectos).toContainEqual(expect.objectContaining({ tipo: 'rendimiento-recurso', recurso: 'madera' }));
  });

  it('las ventajas de pueblo solo usan efectos válidos de jugador', () => {
    const f = Object.values(datos.pueblos).flatMap((p) => p.ventaja.efectos.flatMap((e, k) => problemasEfecto(e, `${p.id}.ventaja.efectos[${k}]`, 'jugador')));
    expect(f).toEqual([]);
  });
});

// -----------------------------------------------------------------------------
// Etapa 4c (formato 5): caminos, puerto en Pesca (docs/contratos.md → "Mínimo de datos desde la etapa 4c")
// -----------------------------------------------------------------------------
describe('etapa 4c: caminos y puerto', () => {
  const r = datos.reglas;

  it('reglas.caminos y reglas.movimiento: la tecnología existe y es del tronco; números del contrato', () => {
    expect(datos.tecnologias[r.caminos.tecnologia]?.capa).toBe('tronco');
    // Etapa 4d: `niveles` se revisa en su propio bloque (abajo); aquí, el resto tal cual la 4c.
    const { niveles: _niveles, ...resto } = r.caminos; // ≈ desempaquetar un dict sin una clave
    expect(resto).toEqual({ tecnologia: 'caminos-de-piedra', costoOro: 5, oroPorCiudadConectada: 1 });
    expect(r.movimiento).toEqual({ extraRio: 1 });
    // Lo que se quitó no vuelve (JSON importado: tsc no lo ve).
    const crudo = r as unknown as Record<string, unknown>;
    for (const k of ['costoSumarAsentamiento', 'distanciaSumarAsentamiento', 'vidaAsentamiento']) expect(Object.hasOwn(crudo, k), k).toBe(false);
    expect(Object.hasOwn(r.curacion, 'asentamiento')).toBe(false);
    expect(Object.hasOwn(r.combate, 'fuerzaAsentamiento')).toBe(false);
  });

  it('puerto: el único edificio con puerto: true; Pesca, 35 de oro, +1 comida +1 oro; Pesca lo desbloquea', () => {
    const puertos = Object.values(datos.edificios).filter((b) => b.puerto === true).map((b) => b.id);
    expect(puertos).toEqual(['puerto']);
    // `puerto?: true`: si está, es true (nunca false ni otro valor).
    for (const b of Object.values(datos.edificios)) if (b.puerto !== undefined) expect(b.puerto, b.id).toBe(true);
    const p = datos.edificios['puerto']!;
    expect(p).toMatchObject({ requiereTecnologia: 'pesca', costoOro: 35 });
    expect({ comida: 0, oro: 0, ciencia: 0, cultura: 0, ...p.rendimiento }).toEqual({ comida: 1, oro: 1, ciencia: 0, cultura: 0 });
    expect(datos.tecnologias['pesca']!.desbloquea.edificios).toContain('puerto');
    // Avelí lo tiene desde el turno 1: Pesca es su tecnologiaOrigen.
    expect(datos.pueblos['aveli']!.tecnologiaOrigen).toBe('pesca');
  });

  it('Cascos y Velas ya no da el puerto: da el velero armado y costa +1 de oro', () => {
    const t = datos.tecnologias['cascos-y-velas']!;
    expect(t.desbloquea.edificios ?? []).not.toContain('puerto');
    expect(t.desbloquea.unidades ?? []).toContain('velero-armado');
    expect(t.desbloquea.efectos ?? []).toContainEqual({ tipo: 'rendimiento-terreno', terreno: 'costa', extra: { oro: 1 } });
  });
});

// -----------------------------------------------------------------------------
// Etapa 4d: caminos por niveles (docs/contratos.md → "Caminos por niveles", reglas de datos)
// -----------------------------------------------------------------------------
const NIVELES_VALIDOS = ['tierra', 'piedra', 'tren'] as const;

/** Costo de un paso por camino con c = 1 (pradera): 'terreno' → fracciones × 1; 'fijo' → fracciones. */
const costoConC1 = (n: { costo: { tipo: string; fracciones: number } }) => n.costo.fracciones;

/**
 * Las reglas de datos del contrato, escritas como función pura (devuelve problemas en texto) para
 * poder probarla también con listas malas armadas a mano. `existe(id)` dice si la tecnología existe.
 */
function problemasNiveles(niveles: readonly { nivel: string; tecnologia: string | null; costo: { tipo: string; fracciones: number } }[], existe: (id: string) => boolean): string[] {
  const f: string[] = [];
  if (niveles.length === 0) return ['niveles vacío'];
  niveles.forEach((n, k) => {
    const d = `niveles[${k}]`;
    if (!(NIVELES_VALIDOS as readonly string[]).includes(n.nivel)) f.push(`${d}: nivel ${JSON.stringify(n.nivel)} no válido`);
    if (niveles.findIndex((x) => x.nivel === n.nivel) !== k) f.push(`${d}: nivel ${n.nivel} repetido`);
    if (k === 0 && n.tecnologia !== null) f.push(`${d}: el primero debe tener tecnologia null`);
    if (k > 0 && n.tecnologia === null) f.push(`${d}: solo el primero puede tener tecnologia null`);
    if (k > 0 && n.tecnologia !== null && !existe(n.tecnologia)) f.push(`${d}: tecnología ${n.tecnologia} no existe`);
    if (n.costo.tipo !== 'terreno' && n.costo.tipo !== 'fijo') f.push(`${d}: costo.tipo ${JSON.stringify(n.costo.tipo)}`);
    if (!Number.isInteger(n.costo.fracciones) || n.costo.fracciones < 1) f.push(`${d}: fracciones ${n.costo.fracciones} (entero ≥ 1)`);
    if (k > 0 && costoConC1(n) > costoConC1(niveles[k - 1]!)) f.push(`${d}: más caro que el anterior con c = 1 (${costoConC1(n)} > ${costoConC1(niveles[k - 1]!)})`);
  });
  return f;
}

describe('etapa 4d: caminos por niveles (reglas.caminos.niveles)', () => {
  const niveles = datos.reglas.caminos.niveles;
  const existe = (id: string) => datos.tecnologias[id] !== undefined;

  it('cumple las reglas del contrato: válidos, sin repetir, solo el primero sin tecnología, costos que no suben, tecnologías existen', () => {
    expect(problemasNiveles(niveles, existe)).toEqual([]);
    // También el JSON crudo (por si index.ts lo transformara).
    expect(problemasNiveles(reglasJson.reglas.caminos.niveles, existe)).toEqual([]);
  });

  it('valores exactos del contrato ("Mínimo de datos desde la etapa 4d")', () => {
    expect(niveles).toEqual([
      { nivel: 'tierra', tecnologia: null, costo: { tipo: 'terreno', fracciones: 6 } },
      { nivel: 'piedra', tecnologia: 'gremios-de-oficio', costo: { tipo: 'terreno', fracciones: 4 } },
      { nivel: 'tren', tecnologia: 'ruedas-dentadas', costo: { tipo: 'fijo', fracciones: 3 } },
    ]);
  });

  it('Gremios de Oficio (velas) y Ruedas Dentadas (engranajes) son del tronco y en cadena desde Caminos de Piedra', () => {
    const g = datos.tecnologias['gremios-de-oficio']!;
    const rd = datos.tecnologias['ruedas-dentadas']!;
    expect([g.capa, g.era]).toEqual(['tronco', 'velas']);
    expect([rd.capa, rd.era]).toEqual(['tronco', 'engranajes']);
    expect(g.requisitos).toContain('caminos-de-piedra');
    expect(rd.requisitos).toContain('gremios-de-oficio');
  });

  it('descripciones al día (D3): tierra, piedra y tren', () => {
    expect(datos.tecnologias['caminos-de-piedra']!.descripcion.toLowerCase()).toContain('caminos de tierra');
    expect(datos.tecnologias['gremios-de-oficio']!.descripcion.toLowerCase()).toContain('piedra');
    expect(datos.tecnologias['ruedas-dentadas']!.descripcion.toLowerCase()).toContain('tren');
  });

  it('el revisor detecta cada regla rota (listas malas armadas a mano)', () => {
    const t = (nivel: string, tecnologia: string | null, tipo: string, fracciones: number) => ({ nivel, tecnologia, costo: { tipo, fracciones } });
    const casos: [string, ReturnType<typeof t>[], string][] = [
      ['nivel inválido', [t('tierra', null, 'terreno', 6), t('asfalto', 'gremios-de-oficio', 'terreno', 4)], 'no válido'],
      ['repetido', [t('tierra', null, 'terreno', 6), t('tierra', 'gremios-de-oficio', 'terreno', 4)], 'repetido'],
      ['primero con tecnología', [t('tierra', 'gremios-de-oficio', 'terreno', 6)], 'el primero'],
      ['segundo sin tecnología', [t('tierra', null, 'terreno', 6), t('piedra', null, 'terreno', 4)], 'solo el primero'],
      ['tecnología inexistente', [t('tierra', null, 'terreno', 6), t('piedra', 'no-existe', 'terreno', 4)], 'no existe'],
      ['fracciones 0', [t('tierra', null, 'terreno', 0)], 'fracciones'],
      ['fracciones no enteras', [t('tierra', null, 'terreno', 2.5)], 'fracciones'],
      ['tipo raro', [t('tierra', null, 'volando', 6)], 'costo.tipo'],
      ['sube de costo', [t('tierra', null, 'terreno', 6), t('piedra', 'gremios-de-oficio', 'terreno', 8)], 'más caro'],
    ];
    for (const [nombre, lista, texto] of casos) {
      const f = problemasNiveles(lista, existe);
      expect(f.some((x) => x.includes(texto)), `${nombre}: ${JSON.stringify(f)}`).toBe(true);
    }
  });
});

// =============================================================================
// Etapa 5 (formato 6): personalidades, líderes y reglas nuevas.
// docs/contratos.md → "Rivales y victorias", "Mínimo de datos desde la etapa 5"; docs/plan.md, D1–D4.
// =============================================================================
describe('etapa 5: personalidades de la IA (personalidades.json)', () => {
  const IDS = ['guerrera', 'constructora', 'exploradora'] as const;
  const lista = IDS.map((id) => datos.personalidades[id]);

  it('justo las 3 personalidades, clave = id, sin ids repetidos en el texto; index.ts las junta tal cual', () => {
    expect(Object.keys(personalidadesJson).sort()).toEqual([...IDS].sort());
    for (const [clave, p] of Object.entries(personalidadesJson)) expect(p.id).toBe(clave);
    expect(repetidos(idsEnTexto(personalidadesTexto))).toEqual([]);
    expect(Object.keys(datos.personalidades).sort()).toEqual([...IDS].sort());
    for (const id of IDS) expect(datos.personalidades[id]).toEqual(personalidadesJson[id]);
  });

  it('los 13 pesos de FactorIA, números finitos ≥ 0, ni uno más', () => {
    const fallas: string[] = [];
    for (const p of lista) {
      expect(Object.keys(p.pesos).sort(), p.id).toEqual([...FACTORES].sort());
      for (const f of FACTORES) if (!Number.isFinite(p.pesos[f]) || p.pesos[f] < 0) fallas.push(`${p.id}.${f} = ${p.pesos[f]}`);
    }
    expect(fallas).toEqual([]);
  });

  it('cada una pesa más que las otras dos en sus factores propios (plan, D2)', () => {
    const propios: Record<(typeof IDS)[number], FactorIA[]> = {
      guerrera: ['atacar', 'comprar-militar', 'frenar-lider'],
      constructora: ['edificios', 'horizonte', 'caminos', 'mejoras'],
      exploradora: ['explorar', 'tomar-asentamiento', 'fundar', 'puerto'],
    };
    const fallas: string[] = [];
    for (const id of IDS) {
      for (const f of propios[id]) {
        for (const otra of IDS) {
          if (otra !== id && datos.personalidades[otra].pesos[f] >= datos.personalidades[id].pesos[f]) fallas.push(`${f}: ${otra} ≥ ${id}`);
        }
      }
    }
    expect(fallas).toEqual([]);
  });

  it('guerra, reserva de oro y emblema: valores del plan (D2)', () => {
    expect(lista.map((p) => [p.id, p.guerra.ventajaParaAvisar, p.guerra.turnosParaAceptarPaz, p.reservaOro, p.emblema])).toEqual([
      ['guerrera', 1.3, 14, 15, 'lanza'],
      ['constructora', 1.6, 8, 30, 'pilar'],
      ['exploradora', 1.5, 10, 20, 'rosa-de-vientos'],
    ]);
    for (const p of lista) {
      expect(p.guerra.ventajaParaAvisar).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(p.guerra.turnosParaAceptarPaz)).toBe(true);
      expect(Number.isInteger(p.reservaOro)).toBe(true);
    }
  });

  it('nombres y descripciones propios y distintos; 7 frases no vacías, distintas, solo con las marcas {lider} {pueblo} {otro}', () => {
    const nombres = lista.map((p) => p.nombre);
    expect(new Set(nombres).size).toBe(3);
    for (const p of lista) {
      expect(p.nombre.trim()).not.toBe('');
      expect(p.descripcion.trim()).not.toBe('');
      expect(p.nombre.toLowerCase()).not.toBe(p.id); // nombre final propio, no el id
    }
    const frases = lista.flatMap((p) => Object.values(p.frases));
    expect(frases).toHaveLength(21);
    expect(new Set(frases).size).toBe(21);
    const marcasMalas = frases.flatMap((t) => [...t.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]!)).filter((m) => !['lider', 'pueblo', 'otro'].includes(m));
    expect(marcasMalas).toEqual([]);
    for (const t of frases) expect(t.trim().length, t).toBeGreaterThan(5);
  });
});

describe('etapa 5: reglas nuevas del formato 6 (reglas.json) y líderes', () => {
  const r = datos.reglas;

  it('diplomacia { 5, 1, 3 }, enteros, y el aviso vale más turnos de los que hay que esperar', () => {
    expect(r.diplomacia).toEqual({ turnosTregua: 5, turnosAviso: 1, vigenciaAviso: 3 });
    for (const v of Object.values(r.diplomacia)) expect(Number.isInteger(v) && v >= 1).toBe(true);
    expect(r.diplomacia.vigenciaAviso).toBeGreaterThan(r.diplomacia.turnosAviso);
  });

  it('victorias.umbralCerca 0,75 en (0, 1]', () => {
    expect(r.victorias).toEqual({ umbralCerca: 0.75 });
  });

  it('tabla de dificultad: Fácil 0,35/no/no, Normal 0,1/sí/no, Difícil 0/sí/sí (sin bonos)', () => {
    expect(r.ia).toEqual({
      facil: { probError: 0.35, frenaLider: false, coordina: false },
      normal: { probError: 0.1, frenaLider: true, coordina: false },
      dificil: { probError: 0, frenaLider: true, coordina: true },
    });
  });

  it('Horizonte: nombre, descripción y 3 etapas con nombre propio; la lista general de costos en orden', () => {
    const h = r.horizonte;
    expect(h.nombre).toBe('Proyecto Horizonte');
    expect(h.descripcion.trim()).not.toBe('');
    expect(h.etapas).toHaveLength(3);
    for (const e of h.etapas) {
      expect(e.nombre.trim()).not.toBe('');
      expect(e.descripcion.trim()).not.toBe('');
    }
    expect(new Set(h.etapas.map((e) => e.nombre)).size).toBe(h.etapas.length);
    expect(problemasListaCostos(h.costoOroPorEtapa, h.etapas.length)).toEqual([]);
    expect(datos.tecnologias[h.tecnologiaRequerida]).toBeDefined();
  });

  // Contrato (I, 22 dic), "Costos por tamaño": costos = reglasPorTamano[t].costoOroPorEtapaHorizonte ?? general.
  // Cada lista: enteros ≥ 1 que no bajan, a lo sumo horizonte.etapas.length; la que usa cada tamaño
  // (la propia o, si falta, la general) alcanza a su etapasHorizonte.
  it('Horizonte por tamaño: cada lista propia en orden y la que usa cada tamaño alcanza a su meta', () => {
    const h = r.horizonte;
    for (const [tam, t] of Object.entries(datos.reglasPorTamano)) {
      const propia = t.costoOroPorEtapaHorizonte;
      if (propia !== undefined) expect(problemasListaCostos(propia, h.etapas.length), tam).toEqual([]);
      const usada = propia ?? h.costoOroPorEtapa;
      expect(usada.length, `${tam}: costos para ${t.etapasHorizonte} etapas`).toBeGreaterThanOrEqual(t.etapasHorizonte);
    }
    // Hoy los dos tamaños traen su lista (reglas.json): la 3.ª etapa de mediano es la cara.
    expect(datos.reglasPorTamano.pequeno.costoOroPorEtapaHorizonte).toBeDefined();
    expect(datos.reglasPorTamano.mediano.costoOroPorEtapaHorizonte).toBeDefined();
  });

  it('problemasListaCostos detecta lo inválido (control del revisor)', () => {
    expect(problemasListaCostos([120, 200], 3)).toEqual([]);
    expect(problemasListaCostos([200, 120], 3).length).toBeGreaterThan(0); // baja
    expect(problemasListaCostos([0, 10], 3).length).toBeGreaterThan(0); // < 1
    expect(problemasListaCostos([1.5], 3).length).toBeGreaterThan(0); // no entero
    expect(problemasListaCostos([1, 2, 3, 4], 3).length).toBeGreaterThan(0); // más costos que etapas
  });

  it('rivalesMinimo: pequeño 1, mediano 2, y ≤ rivales', () => {
    expect(datos.reglasPorTamano.pequeno.rivalesMinimo).toBe(1);
    expect(datos.reglasPorTamano.mediano.rivalesMinimo).toBe(2);
    for (const t of Object.values(datos.reglasPorTamano)) {
      expect(Number.isInteger(t.rivalesMinimo) && t.rivalesMinimo >= 1).toBe(true);
      expect(t.rivalesMinimo).toBeLessThanOrEqual(t.rivales);
    }
  });

  it('líder { nombre, titulo } en cada pueblo real, no vacíos y distintos entre pueblos', () => {
    const reales = Object.values(datos.pueblos).filter((p) => p.soloPruebas !== true);
    expect(reales.length).toBeGreaterThanOrEqual(3);
    for (const p of reales) {
      expect(p.lider, p.id).toBeDefined();
      expect(p.lider!.nombre.trim(), p.id).not.toBe('');
      expect(p.lider!.titulo.trim(), p.id).not.toBe('');
    }
    expect(new Set(reales.map((p) => p.lider!.nombre)).size).toBe(reales.length);
  });
});
