// Arma todo el contenido del juego (DatosJuego) a partir de los JSON de esta carpeta.
//
// `with { type: 'json' }` (atributos de importación) le dice a Node, Vite y Vitest que el
// archivo es JSON; así esta misma línea funciona en los tres sin configuración extra.
import terrenosJson from './terrenos.json' with { type: 'json' };
import recursosJson from './recursos.json' with { type: 'json' };
import mejorasJson from './mejoras.json' with { type: 'json' };
import reglasJson from './reglas.json' with { type: 'json' };
import plantillaPueblo from './plantilla-pueblo.json' with { type: 'json' };
import unidadesJson from './unidades.json' with { type: 'json' };
import edificiosJson from './edificios.json' with { type: 'json' };
import especializacionesJson from './especializaciones.json' with { type: 'json' };
import tecnologiasTroncoJson from './tecnologias-tronco.json' with { type: 'json' };
import tecnologiasTerrenoJson from './tecnologias-terreno.json' with { type: 'json' };
// Un archivo por pueblo (ArchivoPueblo). Agregar un pueblo = crear su JSON con la forma de
// los otros, importarlo aquí y sumarlo a ARCHIVOS_PUEBLO más abajo.
import puebloTarqa from './pueblos/tarqa.json' with { type: 'json' };
import puebloAveli from './pueblos/aveli.json' with { type: 'json' };
import puebloKauri from './pueblos/kauri.json' with { type: 'json' };
import erasJson from './eras.json' with { type: 'json' };
import personalidadesJson from './personalidades.json' with { type: 'json' };
import type {
  BandaAltura,
  CapaTecnologia,
  CategoriaRecurso,
  ClaseUnidad,
  Clima,
  CondicionAparicion,
  CostoPasoCamino,
  DatosJuego,
  DefNivelCamino,
  DefDificultadIA,
  DefEdificio,
  DefEra,
  DefEspecializacion,
  DefMejora,
  DefPersonalidad,
  DefPueblo,
  DefRecurso,
  DefTecnologia,
  DefTerreno,
  DefUnidad,
  Dificultad,
  Efecto,
  Era,
  Especializacion,
  FactorIA,
  FrasesPersonalidad,
  IdEdificio,
  IdRecurso,
  IdTecnologia,
  IdTerreno,
  IdTipoUnidad,
  NivelCamino,
  Personalidad,
  ReglasGenerales,
  ReglasPorTamano,
  Rendimiento,
  RendimientoParcial,
  TamanoMapa,
  ViaVictoria,
} from '../engine/types.ts';

// -----------------------------------------------------------------------------
// Por qué hacen falta estas funciones (viniendo de Python):
// TypeScript lee un JSON y deduce `"banda": "llano"` como `string` cualquiera, no como el
// Literal 'llano' que pide BandaAltura. En vez de forzarlo (un "cast", que no revisa nada),
// cada función de abajo busca el texto en la lista de valores permitidos y devuelve el valor
// ya con el tipo correcto; si no está, lanza Error al cargar. Es como validar con pydantic:
// revisión en tiempo de ejecución que además deja contento al revisor de tipos.
// -----------------------------------------------------------------------------

const BANDAS: readonly BandaAltura[] = ['agua-profunda', 'costa', 'llano', 'colina', 'montana'];
const CLIMAS: readonly Clima[] = ['frio', 'templado', 'seco', 'humedo'];
const CATEGORIAS: readonly CategoriaRecurso[] = ['basico', 'estrategico', 'lujo', 'natural-unico'];
const CLASES: readonly ClaseUnidad[] = ['civil', 'exploracion', 'cuerpo-a-cuerpo', 'distancia', 'montada', 'naval'];
const ERAS: readonly Era[] = ['aldeas', 'caminos', 'velas', 'engranajes'];
const CAPAS: readonly CapaTecnologia[] = ['tronco', 'propia', 'terreno'];
const ESPECIALIZACIONES: readonly Especializacion[] = ['forja', 'academia'];
const VIAS: readonly ViaVictoria[] = ['dominio', 'ciencia', 'puntuacion', 'economia', 'cultura', 'diplomacia'];
const CLAVES_RENDIMIENTO: readonly (keyof Rendimiento)[] = ['comida', 'oro', 'ciencia', 'cultura'];
const QUE_COMPRA: readonly ('unidad' | 'edificio' | 'mejora')[] = ['unidad', 'edificio', 'mejora'];
const NIVELES_CAMINO: readonly NivelCamino[] = ['tierra', 'piedra', 'tren'];
const TIPOS_COSTO_CAMINO: readonly CostoPasoCamino['tipo'][] = ['terreno', 'fijo'];
// Formato 6 (etapa 5): personalidades, factores que pesa la IA y dificultades.
const PERSONALIDADES: readonly Personalidad[] = ['guerrera', 'constructora', 'exploradora'];
const DIFICULTADES: readonly Dificultad[] = ['facil', 'normal', 'dificil'];
const FACTORES_IA: readonly FactorIA[] = [
  'atacar', 'defender', 'comprar-militar', 'fundar', 'tomar-asentamiento', 'explorar', 'edificios',
  'mejoras', 'caminos', 'puerto', 'horizonte', 'investigar', 'frenar-lider',
];
const FRASES: readonly (keyof FrasesPersonalidad)[] = [
  'saludo', 'aviso', 'declara', 'aceptaPazPerdiendo', 'aceptaPazCansancio', 'rechazaPaz', 'proponePaz',
];

/** Devuelve `valor` con el tipo de la lista si está en ella; si no, Error con `donde`. */
function elegirDeLista<T extends string>(lista: readonly T[], valor: string, donde: string): T {
  const encontrado = lista.find((x) => x === valor);
  if (encontrado === undefined) {
    throw new Error(`Dato inválido en ${donde}: "${valor}" no es uno de ${lista.join(', ')}.`);
  }
  return encontrado;
}

/** Forma de un terreno tal como sale del JSON: igual a DefTerreno pero con textos sueltos. */
type TerrenoJson = Omit<DefTerreno, 'generacion'> & {
  generacion?: { banda: string; climas?: string[] };
};

function comprobarTerrenos(json: Record<string, TerrenoJson>): Record<IdTerreno, DefTerreno> {
  const salida: Record<IdTerreno, DefTerreno> = {};
  for (const [id, t] of Object.entries(json)) {
    const { generacion, ...resto } = t; // ≈ separar una clave del dict y quedarse con el resto
    const def: DefTerreno = { ...resto };
    if (resto.aspecto !== undefined) {
      const { color, relieve } = resto.aspecto;
      // /^#[0-9a-f]{6}$/ ≈ re.fullmatch en Python: "#" y 6 dígitos hex en minúsculas.
      if (!/^#[0-9a-f]{6}$/.test(color)) {
        throw new Error(`Dato inválido en terrenos.${id}.aspecto.color: "${color}" debe ser "#rrggbb" en minúsculas.`);
      }
      const rangoOk = relieve >= -0.5 && relieve <= 1.5;
      const ladoOk = resto.esAgua ? relieve <= 0 : relieve > 0; // agua ≤ 0 < tierra
      if (!rangoOk || !ladoOk) {
        throw new Error(`Dato inválido en terrenos.${id}.aspecto.relieve: ${relieve} (rango −0,5..1,5; agua ≤ 0, tierra > 0).`);
      }
    }
    if (generacion !== undefined) {
      const banda = elegirDeLista(BANDAS, generacion.banda, `terrenos.${id}.generacion.banda`);
      def.generacion =
        generacion.climas === undefined
          ? { banda }
          : { banda, climas: generacion.climas.map((c) => elegirDeLista(CLIMAS, c, `terrenos.${id}.generacion.climas`)) };
    }
    salida[id] = def;
  }
  return salida;
}

type RecursoJson = Omit<DefRecurso, 'categoria'> & { categoria: string };

function comprobarRecursos(json: Record<string, RecursoJson>): Record<IdRecurso, DefRecurso> {
  const salida: Record<IdRecurso, DefRecurso> = {};
  for (const [id, r] of Object.entries(json)) {
    salida[id] = { ...r, categoria: elegirDeLista(CATEGORIAS, r.categoria, `recursos.${id}.categoria`) };
  }
  return salida;
}

// -----------------------------------------------------------------------------
// Efectos. En el JSON son objetos sueltos ({ "tipo": "defensa-ciudad", "extra": 6 }); aquí se
// revisa que el `tipo` exista y que traiga justo los campos de ese tipo, con su clase de valor.
// `unknown` ≈ "cualquier cosa, todavía sin revisar" (como Any, pero TypeScript obliga a revisar
// antes de usarlo).
// -----------------------------------------------------------------------------

type EfectoJson = {
  tipo: string;
  extra?: unknown;
  terreno?: string;
  recurso?: string;
  terrenos?: string[];
  clase?: string;
  que?: string;
  porcentaje?: number;
  costo?: number;
};

function numero(valor: unknown, donde: string): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`Dato inválido en ${donde}: se esperaba un número y llegó ${JSON.stringify(valor)}.`);
  }
  return valor;
}

function texto(valor: string | undefined, donde: string): string {
  if (valor === undefined) throw new Error(`Dato inválido en ${donde}: falta el campo.`);
  return valor;
}

/** Lista de textos obligatoria y no vacía (ej. `terrenos` de un efecto o de una aparición). */
function lista(valor: string[] | undefined, donde: string): string[] {
  if (valor === undefined || valor.length === 0) throw new Error(`Dato inválido en ${donde}: falta la lista o está vacía.`);
  return valor;
}

/** { "oro": 2 } → RendimientoParcial (solo claves comida/oro/ciencia/cultura con números). */
function rendimientoParcial(valor: unknown, donde: string): RendimientoParcial {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw new Error(`Dato inválido en ${donde}: se esperaba un objeto de rendimiento.`);
  }
  const salida: RendimientoParcial = {};
  for (const [clave, v] of Object.entries(valor)) {
    salida[elegirDeLista(CLAVES_RENDIMIENTO, clave, donde)] = numero(v, `${donde}.${clave}`);
  }
  return salida;
}

function comprobarEfecto(e: EfectoJson, donde: string): Efecto {
  const d = `${donde} (${e.tipo})`;
  switch (e.tipo) {
    case 'rendimiento-ciudad':
      return { tipo: e.tipo, extra: rendimientoParcial(e.extra, `${d}.extra`) };
    case 'rendimiento-terreno':
      return { tipo: e.tipo, terreno: texto(e.terreno, `${d}.terreno`), extra: rendimientoParcial(e.extra, `${d}.extra`) };
    case 'rendimiento-recurso':
      return { tipo: e.tipo, recurso: texto(e.recurso, `${d}.recurso`), extra: rendimientoParcial(e.extra, `${d}.extra`) };
    case 'porcentaje-rendimiento':
      return {
        tipo: e.tipo,
        recurso: elegirDeLista(CLAVES_RENDIMIENTO, texto(e.recurso, `${d}.recurso`), `${d}.recurso`),
        porcentaje: numero(e.porcentaje, `${d}.porcentaje`),
      };
    case 'vision-extra':
      return { tipo: e.tipo, terrenos: lista(e.terrenos, `${d}.terrenos`), extra: numero(e.extra, `${d}.extra`) };
    case 'defensa-ciudad':
      return { tipo: e.tipo, extra: numero(e.extra, `${d}.extra`) };
    case 'fuerza-unidades': {
      const extra = numero(e.extra, `${d}.extra`);
      return e.clase === undefined
        ? { tipo: e.tipo, extra }
        : { tipo: e.tipo, clase: elegirDeLista(CLASES, e.clase, `${d}.clase`), extra };
    }
    case 'descuento-compra':
      return {
        tipo: e.tipo,
        que: elegirDeLista(QUE_COMPRA, texto(e.que, `${d}.que`), `${d}.que`),
        porcentaje: numero(e.porcentaje, `${d}.porcentaje`),
      };
    case 'experiencia-inicial':
      return { tipo: e.tipo, extra: numero(e.extra, `${d}.extra`) };
    // --- Etapa 4 (solo de jugador; la prueba de datos revisa que no estén en edificios ni especializaciones) ---
    case 'movimiento-terreno':
      return { tipo: e.tipo, terrenos: lista(e.terrenos, `${d}.terrenos`), costo: numero(e.costo, `${d}.costo`) };
    case 'defensa-terreno':
      return { tipo: e.tipo, terrenos: lista(e.terrenos, `${d}.terrenos`), porcentaje: numero(e.porcentaje, `${d}.porcentaje`) };
    case 'movimiento-extra': {
      const extra = numero(e.extra, `${d}.extra`);
      return e.clase === undefined
        ? { tipo: e.tipo, extra }
        : { tipo: e.tipo, clase: elegirDeLista(CLASES, e.clase, `${d}.clase`), extra };
    }
    case 'curacion-extra':
      return { tipo: e.tipo, extra: numero(e.extra, `${d}.extra`) };
    case 'puntos':
      return { tipo: e.tipo, extra: numero(e.extra, `${d}.extra`) };
    default:
      throw new Error(`Dato inválido en ${donde}: el efecto "${e.tipo}" no existe.`);
  }
}

const comprobarEfectos = (lista: EfectoJson[], donde: string): Efecto[] =>
  lista.map((e, i) => comprobarEfecto(e, `${donde}[${i}]`));

// --- Unidades, edificios, tecnologías, especializaciones, eras y pueblos ---------------

type UnidadJson = Omit<DefUnidad, 'clase' | 'era'> & { clase: string; era: string };

function comprobarUnidades(json: Record<string, UnidadJson>): Record<IdTipoUnidad, DefUnidad> {
  const salida: Record<IdTipoUnidad, DefUnidad> = {};
  for (const [id, u] of Object.entries(json)) {
    salida[id] = {
      ...u,
      clase: elegirDeLista(CLASES, u.clase, `unidades.${id}.clase`),
      era: elegirDeLista(ERAS, u.era, `unidades.${id}.era`),
    };
  }
  return salida;
}

type EdificioJson = Omit<DefEdificio, 'efectos' | 'especializacion'> & { efectos?: EfectoJson[]; especializacion?: string };

function comprobarEdificios(json: Record<string, EdificioJson>): Record<IdEdificio, DefEdificio> {
  const salida: Record<IdEdificio, DefEdificio> = {};
  for (const [id, e] of Object.entries(json)) {
    const { efectos, especializacion, ...resto } = e;
    const def: DefEdificio = { ...resto };
    if (efectos !== undefined) def.efectos = comprobarEfectos(efectos, `edificios.${id}.efectos`);
    if (especializacion !== undefined) {
      def.especializacion = elegirDeLista(ESPECIALIZACIONES, especializacion, `edificios.${id}.especializacion`);
    }
    salida[id] = def;
  }
  return salida;
}

type TecnologiaJson = Omit<DefTecnologia, 'era' | 'capa' | 'apareceCon' | 'empujaVictoria' | 'desbloquea'> & {
  era: string;
  capa: string;
  apareceCon?: AparicionJson;
  empujaVictoria?: string;
  desbloquea: { unidades?: string[]; edificios?: string[]; mejoras?: string[]; efectos?: EfectoJson[] };
};

type AparicionJson = { tipo: string; terrenos?: string[]; recursos?: string[] };

function comprobarAparicion(a: AparicionJson, donde: string): CondicionAparicion {
  if (a.tipo === 'terreno-visto') return { tipo: a.tipo, terrenos: lista(a.terrenos, `${donde}.terrenos`) };
  if (a.tipo === 'recurso-visto') return { tipo: a.tipo, recursos: lista(a.recursos, `${donde}.recursos`) };
  throw new Error(`Dato inválido en ${donde}.tipo: "${a.tipo}" no es terreno-visto ni recurso-visto.`);
}

/** Junta varios archivos de tecnologías (tronco, terreno y árboles propios). Id repetido → Error. */
function comprobarTecnologias(archivos: Record<string, TecnologiaJson>[]): Record<IdTecnologia, DefTecnologia> {
  const salida: Record<IdTecnologia, DefTecnologia> = {};
  for (const json of archivos) {
    for (const [id, t] of Object.entries(json)) {
      if (Object.hasOwn(salida, id)) throw new Error(`Dato inválido: la tecnología "${id}" está repetida.`);
      const { era, capa, apareceCon, empujaVictoria, desbloquea, ...resto } = t;
      const { efectos, ...desbloqueaResto } = desbloquea;
      const def: DefTecnologia = {
        ...resto,
        era: elegirDeLista(ERAS, era, `tecnologias.${id}.era`),
        capa: elegirDeLista(CAPAS, capa, `tecnologias.${id}.capa`),
        desbloquea:
          efectos === undefined
            ? { ...desbloqueaResto }
            : { ...desbloqueaResto, efectos: comprobarEfectos(efectos, `tecnologias.${id}.desbloquea.efectos`) },
      };
      if (apareceCon !== undefined) def.apareceCon = comprobarAparicion(apareceCon, `tecnologias.${id}.apareceCon`);
      if (empujaVictoria !== undefined) {
        def.empujaVictoria = elegirDeLista(VIAS, empujaVictoria, `tecnologias.${id}.empujaVictoria`);
      }
      salida[id] = def;
    }
  }
  return salida;
}

type EspecializacionJson = Omit<DefEspecializacion, 'id' | 'niveles'> & {
  id: string;
  niveles: { nivel: number; efectos: EfectoJson[] }[];
};

function comprobarEspecializaciones(
  json: Record<string, EspecializacionJson>,
): Partial<Record<Especializacion, DefEspecializacion>> {
  const salida: Partial<Record<Especializacion, DefEspecializacion>> = {};
  for (const [clave, e] of Object.entries(json)) {
    const id = elegirDeLista(ESPECIALIZACIONES, e.id, `especializaciones.${clave}.id`);
    if (id !== clave) throw new Error(`Dato inválido en especializaciones.${clave}: la clave no coincide con id "${id}".`);
    salida[id] = {
      ...e,
      id,
      niveles: e.niveles.map((n) => ({
        nivel: n.nivel,
        efectos: comprobarEfectos(n.efectos, `especializaciones.${id}.niveles(${n.nivel}).efectos`),
      })),
    };
  }
  return salida;
}

function comprobarEras(json: { id: string; nombre: string; orden: number }[]): DefEra[] {
  return json.map((e, i) => ({ ...e, id: elegirDeLista(ERAS, e.id, `eras[${i}].id`) }));
}

type PuebloJson = Omit<DefPueblo, 'ventaja'> & { ventaja: { descripcion: string; efectos: EfectoJson[] } };

function comprobarPueblo(p: PuebloJson): DefPueblo {
  return {
    ...p,
    ventaja: { descripcion: p.ventaja.descripcion, efectos: comprobarEfectos(p.ventaja.efectos, `pueblos.${p.id}.ventaja.efectos`) },
  };
}

/** Forma de un nivel de camino tal como sale del JSON (textos sueltos en vez de uniones). */
type NivelCaminoJson = { nivel: string; tecnologia: string | null; costo: { tipo: string; fracciones: number } };

/**
 * Revisa reglas.caminos.niveles (contratos.md, "Caminos por niveles"): niveles válidos y sin
 * repetir; solo el primero sin tecnología; fracciones enteras ≥ 1; y cada nivel no más caro que
 * el anterior en pradera (c = 1). Que la tecnología exista se revisa al final, con el árbol armado.
 */
function comprobarNivelesCamino(json: NivelCaminoJson[]): DefNivelCamino[] {
  if (json.length === 0) throw new Error('Dato inválido en reglas.caminos.niveles: la lista está vacía.');
  const vistos = new Set<string>();
  let costoAnterior = Infinity;
  return json.map((n, i) => {
    const donde = `reglas.caminos.niveles[${i}]`;
    const nivel = elegirDeLista(NIVELES_CAMINO, n.nivel, `${donde}.nivel`);
    if (vistos.has(nivel)) throw new Error(`Dato inválido en ${donde}.nivel: "${nivel}" está repetido.`);
    vistos.add(nivel);
    if (i === 0 && n.tecnologia !== null) {
      throw new Error(`Dato inválido en ${donde}.tecnologia: el primer nivel no lleva tecnología (null).`);
    }
    if (i > 0 && n.tecnologia === null) {
      throw new Error(`Dato inválido en ${donde}.tecnologia: solo el primer nivel puede ir sin tecnología.`);
    }
    const tipo = elegirDeLista(TIPOS_COSTO_CAMINO, n.costo.tipo, `${donde}.costo.tipo`);
    const fracciones = numero(n.costo.fracciones, `${donde}.costo.fracciones`);
    if (!Number.isInteger(fracciones) || fracciones < 1) {
      throw new Error(`Dato inválido en ${donde}.costo.fracciones: ${fracciones} debe ser un entero ≥ 1.`);
    }
    // Con c = 1 (pradera) los dos tipos cuestan lo mismo: `fracciones`.
    if (fracciones > costoAnterior) {
      throw new Error(`Dato inválido en ${donde}.costo.fracciones: ${fracciones} es más caro que el nivel anterior (${costoAnterior}).`);
    }
    costoAnterior = fracciones;
    // Se arma cada rama de la unión por separado para que TypeScript sepa cuál es.
    const costo: CostoPasoCamino = tipo === 'terreno' ? { tipo: 'terreno', fracciones } : { tipo: 'fijo', fracciones };
    return { nivel, tecnologia: n.tecnologia, costo };
  });
}

// --- Formato 6: personalidades de la IA, dificultades y Horizonte ---------------------

/** Forma de una personalidad tal como sale del JSON (textos sueltos en vez de uniones). */
type PersonalidadJson = Omit<DefPersonalidad, 'id' | 'pesos' | 'frases'> & {
  id: string;
  pesos: Record<string, number>;
  frases: Record<string, string>;
};

/**
 * Revisa personalidades.json: justo las 3 personalidades (clave = id), los 13 pesos de
 * FactorIA (números ≥ 0, ni uno más ni uno menos), las 7 frases no vacías y la guerra con
 * ventaja ≥ 1 y turnos enteros ≥ 1. Devuelve el Record ya con los tipos correctos.
 */
function comprobarPersonalidades(json: Record<string, PersonalidadJson>): Record<Personalidad, DefPersonalidad> {
  const claves = Object.keys(json);
  const faltan = PERSONALIDADES.filter((p) => !claves.includes(p));
  if (faltan.length > 0 || claves.length !== PERSONALIDADES.length) {
    throw new Error(`Dato inválido en personalidades: deben ser justo ${PERSONALIDADES.join(', ')} (hay: ${claves.join(', ')}).`);
  }
  const salida: Partial<Record<Personalidad, DefPersonalidad>> = {};
  for (const [clave, p] of Object.entries(json)) {
    const donde = `personalidades.${clave}`;
    const id = elegirDeLista(PERSONALIDADES, p.id, `${donde}.id`);
    if (id !== clave) throw new Error(`Dato inválido en ${donde}: la clave no coincide con id "${id}".`);
    // Pesos: se arma el Record recorriendo la lista fija, así TypeScript sabe que están los 13.
    const sobran = Object.keys(p.pesos).filter((k) => !FACTORES_IA.some((f) => f === k));
    if (sobran.length > 0) throw new Error(`Dato inválido en ${donde}.pesos: factores que no existen: ${sobran.join(', ')}.`);
    const pesos = {} as Record<FactorIA, number>; // se llena completo en el bucle de abajo
    for (const f of FACTORES_IA) {
      const v = numero(p.pesos[f], `${donde}.pesos.${f}`);
      if (v < 0) throw new Error(`Dato inválido en ${donde}.pesos.${f}: ${v} debe ser ≥ 0.`);
      pesos[f] = v;
    }
    const frases = {} as FrasesPersonalidad;
    for (const k of FRASES) {
      const t = p.frases[k];
      if (typeof t !== 'string' || t.trim() === '') throw new Error(`Dato inválido en ${donde}.frases.${k}: falta la frase.`);
      frases[k] = t;
    }
    const sobranFrases = Object.keys(p.frases).filter((k) => !FRASES.some((f) => f === k));
    if (sobranFrases.length > 0) throw new Error(`Dato inválido en ${donde}.frases: sobran ${sobranFrases.join(', ')}.`);
    const { ventajaParaAvisar, turnosParaAceptarPaz } = p.guerra;
    if (numero(ventajaParaAvisar, `${donde}.guerra.ventajaParaAvisar`) < 1) {
      throw new Error(`Dato inválido en ${donde}.guerra.ventajaParaAvisar: ${ventajaParaAvisar} debe ser ≥ 1.`);
    }
    if (!Number.isInteger(turnosParaAceptarPaz) || turnosParaAceptarPaz < 1) {
      throw new Error(`Dato inválido en ${donde}.guerra.turnosParaAceptarPaz: ${turnosParaAceptarPaz} debe ser un entero ≥ 1.`);
    }
    if (numero(p.reservaOro, `${donde}.reservaOro`) < 0) throw new Error(`Dato inválido en ${donde}.reservaOro: debe ser ≥ 0.`);
    salida[id] = { ...p, id, pesos, frases };
  }
  // Ya se revisó arriba que están las 3 claves.
  return salida as Record<Personalidad, DefPersonalidad>;
}

/** Revisa reglas.ia: las 3 dificultades, probError en [0, 1] y que ninguna dé menos errores con menos dificultad. */
function comprobarDificultades(ia: Record<Dificultad, DefDificultadIA>): Record<Dificultad, DefDificultadIA> {
  let anterior = Infinity;
  for (const d of DIFICULTADES) {
    const p = numero(ia[d].probError, `reglas.ia.${d}.probError`);
    if (p < 0 || p > 1) throw new Error(`Dato inválido en reglas.ia.${d}.probError: ${p} debe estar entre 0 y 1.`);
    if (p > anterior) throw new Error(`Dato inválido en reglas.ia.${d}.probError: ${p} es mayor que el de la dificultad anterior.`);
    anterior = p;
  }
  return ia;
}

// Estos JSON no tienen uniones de texto: `satisfies` revisa que calcen con el tipo sin cambiarlo
// (si falta o sobra un campo, tsc avisa aquí mismo). En reglas, `caminos.niveles` sí tiene
// uniones: se separa, se revisa con su función y se vuelve a juntar.
const mejoras = mejorasJson satisfies Record<string, DefMejora>;
const { caminos: caminosJson, ...restoReglas } = reglasJson.reglas;
const reglas = {
  ...restoReglas,
  caminos: { ...caminosJson, niveles: comprobarNivelesCamino(caminosJson.niveles) },
} satisfies ReglasGenerales;
const reglasPorTamano = reglasJson.reglasPorTamano satisfies Record<TamanoMapa, ReglasPorTamano>;
comprobarDificultades(reglas.ia);
const personalidades = comprobarPersonalidades(personalidadesJson);
const plantilla = comprobarPueblo(plantillaPueblo);

// --- Archivos de pueblo (ArchivoPueblo) --------------------------------------------------

type ArchivoPuebloJson = {
  pueblo: PuebloJson;
  tecnologias: Record<string, TecnologiaJson>;
  unidades: Record<string, UnidadJson>;
  edificios: Record<string, EdificioJson>;
};

const ARCHIVOS_PUEBLO: ArchivoPuebloJson[] = [puebloTarqa, puebloAveli, puebloKauri];

/**
 * Suma `nuevos` a `base` y lanza Error si una clave ya estaba (≈ dict.update de Python, pero
 * sin pisar nada). `que` es para el mensaje ("unidad", "edificio"…).
 */
function juntarSinRepetir<T>(base: Record<string, T>, nuevos: Record<string, T>, que: string, origen: string): Record<string, T> {
  for (const [id, valor] of Object.entries(nuevos)) {
    if (Object.hasOwn(base, id)) throw new Error(`Dato inválido en ${origen}: ${que} "${id}" está repetido.`);
    base[id] = valor;
  }
  return base;
}

const pueblos: Record<string, DefPueblo> = { [plantilla.id]: plantilla };
const unidades = comprobarUnidades(unidadesJson);
const edificios = comprobarEdificios(edificiosJson);
for (const archivo of ARCHIVOS_PUEBLO) {
  const origen = `pueblos/${archivo.pueblo.id}.json`;
  juntarSinRepetir(pueblos, { [archivo.pueblo.id]: comprobarPueblo(archivo.pueblo) }, 'el pueblo', origen);
  juntarSinRepetir(unidades, comprobarUnidades(archivo.unidades), 'la unidad', origen);
  juntarSinRepetir(edificios, comprobarEdificios(archivo.edificios), 'el edificio', origen);
}

export const datos: DatosJuego = {
  version: 'mvp-1',
  terrenos: comprobarTerrenos(terrenosJson),
  recursos: comprobarRecursos(recursosJson),
  mejoras,
  edificios,
  unidades,
  // Tronco, ramas de terreno y el árbol propio de cada pueblo (un id repetido → Error).
  tecnologias: comprobarTecnologias([tecnologiasTroncoJson, tecnologiasTerrenoJson, ...ARCHIVOS_PUEBLO.map((a) => a.tecnologias)]),
  pueblos,
  especializaciones: comprobarEspecializaciones(especializacionesJson),
  eras: comprobarEras(erasJson),
  reglas,
  reglasPorTamano,
  personalidades,
};

// Cada nivel de camino con tecnología debe apuntar a una que exista (ya con todo el árbol armado).
for (const [i, n] of datos.reglas.caminos.niveles.entries()) {
  if (n.tecnologia !== null && !Object.hasOwn(datos.tecnologias, n.tecnologia)) {
    throw new Error(`Dato inválido en reglas.caminos.niveles[${i}].tecnologia: "${n.tecnologia}" no existe.`);
  }
}

// Formato 6: el Horizonte tiene una etapa con nombre por cada costo; cada tamaño cobra su propia
// lista (costoOroPorEtapaHorizonte) o, si no la trae, la general, y esa lista alcanza para sus etapas;
// diplomacia y "cerca de ganar" con números válidos; mínimo ≤ máximo de rivales.
{
  const h = datos.reglas.horizonte;
  // Lista de costos válida: enteros ≥ 1 que no bajan y no más costos que etapas con nombre.
  const validarCostos = (lista: number[], donde: string): void => {
    if (lista.length > h.etapas.length) {
      throw new Error(`Dato inválido en ${donde}: hay ${lista.length} costos y solo ${h.etapas.length} etapas con nombre.`);
    }
    for (const [i, c] of lista.entries()) {
      if (!Number.isInteger(c) || c < 1 || (i > 0 && c < (lista[i - 1] ?? 0))) {
        throw new Error(`Dato inválido en ${donde}[${i}]: ${c} (enteros ≥ 1 y que no bajen).`);
      }
    }
  };
  validarCostos(h.costoOroPorEtapa, 'reglas.horizonte.costoOroPorEtapa');
  if (!Object.hasOwn(datos.tecnologias, h.tecnologiaRequerida)) {
    throw new Error(`Dato inválido en reglas.horizonte.tecnologiaRequerida: "${h.tecnologiaRequerida}" no existe.`);
  }
  for (const [tam, r] of Object.entries(datos.reglasPorTamano)) {
    // `??` = "si falta, usa la general" (como `x if x is not None else y`).
    const propia = r.costoOroPorEtapaHorizonte;
    if (propia !== undefined) validarCostos(propia, `reglasPorTamano.${tam}.costoOroPorEtapaHorizonte`);
    const costos = propia ?? h.costoOroPorEtapa;
    const donde = propia !== undefined ? `reglasPorTamano.${tam}.costoOroPorEtapaHorizonte` : 'reglas.horizonte.costoOroPorEtapa';
    if (r.etapasHorizonte > costos.length) {
      throw new Error(`Dato inválido en reglasPorTamano.${tam}.etapasHorizonte: pide ${r.etapasHorizonte} y ${donde} tiene ${costos.length} costos.`);
    }
    if (!Number.isInteger(r.rivalesMinimo) || r.rivalesMinimo < 0 || r.rivalesMinimo > r.rivales) {
      throw new Error(`Dato inválido en reglasPorTamano.${tam}.rivalesMinimo: ${r.rivalesMinimo} (entero entre 0 y ${r.rivales}).`);
    }
  }
  const d = datos.reglas.diplomacia;
  for (const [k, v] of Object.entries(d)) {
    if (!Number.isInteger(v) || v < 1) throw new Error(`Dato inválido en reglas.diplomacia.${k}: ${v} debe ser un entero ≥ 1.`);
  }
  if (d.vigenciaAviso <= d.turnosAviso) {
    throw new Error('Dato inválido en reglas.diplomacia: vigenciaAviso debe ser mayor que turnosAviso (si no, nunca se podría declarar).');
  }
  // Cada pueblo real (no de pruebas) trae su líder para la tarjeta de diplomacia (P5-4).
  for (const p of Object.values(datos.pueblos)) {
    if (p.soloPruebas !== true && (p.lider === undefined || p.lider.nombre.trim() === '' || p.lider.titulo.trim() === '')) {
      throw new Error(`Dato inválido en pueblos/${p.id}.json: falta lider { nombre, titulo }.`);
    }
  }
  const u = datos.reglas.victorias.umbralCerca;
  if (u <= 0 || u > 1) throw new Error(`Dato inválido en reglas.victorias.umbralCerca: ${u} debe estar en (0, 1].`);
}
