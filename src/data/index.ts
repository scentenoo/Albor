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
import erasJson from './eras.json' with { type: 'json' };
import type {
  BandaAltura,
  CapaTecnologia,
  CategoriaRecurso,
  ClaseUnidad,
  Clima,
  CondicionAparicion,
  DatosJuego,
  DefEdificio,
  DefEra,
  DefEspecializacion,
  DefMejora,
  DefPueblo,
  DefRecurso,
  DefTecnologia,
  DefTerreno,
  DefUnidad,
  Efecto,
  Era,
  Especializacion,
  IdEdificio,
  IdRecurso,
  IdTecnologia,
  IdTerreno,
  IdTipoUnidad,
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
      if (e.terrenos === undefined) throw new Error(`Dato inválido en ${d}.terrenos: falta el campo.`);
      return { tipo: e.tipo, terrenos: e.terrenos, extra: numero(e.extra, `${d}.extra`) };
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
    case 'unidad-naval-inicial':
      return { tipo: e.tipo };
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
  apareceCon?: { tipo: string; terreno?: string; recurso?: string };
  empujaVictoria?: string;
  desbloquea: { unidades?: string[]; edificios?: string[]; mejoras?: string[]; efectos?: EfectoJson[] };
};

function comprobarAparicion(a: { tipo: string; terreno?: string; recurso?: string }, donde: string): CondicionAparicion {
  if (a.tipo === 'terreno-visto') return { tipo: a.tipo, terreno: texto(a.terreno, `${donde}.terreno`) };
  if (a.tipo === 'recurso-visto') return { tipo: a.tipo, recurso: texto(a.recurso, `${donde}.recurso`) };
  throw new Error(`Dato inválido en ${donde}.tipo: "${a.tipo}" no es terreno-visto ni recurso-visto.`);
}

/** Junta varios archivos de tecnologías (tronco; en la etapa 4 también terreno y árboles propios). */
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

// Estos JSON no tienen uniones de texto: `satisfies` revisa que calcen con el tipo sin cambiarlo
// (si falta o sobra un campo, tsc avisa aquí mismo).
const mejoras = mejorasJson satisfies Record<string, DefMejora>;
const reglas = reglasJson.reglas satisfies ReglasGenerales;
const reglasPorTamano = reglasJson.reglasPorTamano satisfies Record<TamanoMapa, ReglasPorTamano>;
const plantilla = comprobarPueblo(plantillaPueblo);

export const datos: DatosJuego = {
  version: 'mvp-1',
  terrenos: comprobarTerrenos(terrenosJson),
  recursos: comprobarRecursos(recursosJson),
  mejoras,
  edificios: comprobarEdificios(edificiosJson),
  unidades: comprobarUnidades(unidadesJson),
  // Etapa 4: se suman las ramas de terreno y un archivo por árbol propio de cada pueblo.
  tecnologias: comprobarTecnologias([tecnologiasTroncoJson]),
  pueblos: { [plantilla.id]: plantilla },
  especializaciones: comprobarEspecializaciones(especializacionesJson),
  eras: comprobarEras(erasJson),
  reglas,
  reglasPorTamano,
};
