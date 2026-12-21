// Arma todo el contenido del juego (DatosJuego) a partir de los JSON de esta carpeta.
//
// `with { type: 'json' }` (atributos de importación) le dice a Node, Vite y Vitest que el
// archivo es JSON; así esta misma línea funciona en los tres sin configuración extra.
import terrenosJson from './terrenos.json' with { type: 'json' };
import recursosJson from './recursos.json' with { type: 'json' };
import mejorasJson from './mejoras.json' with { type: 'json' };
import reglasJson from './reglas.json' with { type: 'json' };
import plantillaPueblo from './plantilla-pueblo.json' with { type: 'json' };
import type {
  BandaAltura,
  CategoriaRecurso,
  Clima,
  DatosJuego,
  DefMejora,
  DefPueblo,
  DefRecurso,
  DefTerreno,
  IdRecurso,
  IdTerreno,
  ReglasGenerales,
  ReglasPorTamano,
  TamanoMapa,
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

// Estos JSON no tienen uniones de texto: `satisfies` revisa que calcen con el tipo sin cambiarlo
// (si falta o sobra un campo, tsc avisa aquí mismo).
const mejoras = mejorasJson satisfies Record<string, DefMejora>;
const reglas = reglasJson.reglas satisfies ReglasGenerales;
const reglasPorTamano = reglasJson.reglasPorTamano satisfies Record<TamanoMapa, ReglasPorTamano>;
const plantilla = plantillaPueblo satisfies DefPueblo;

export const datos: DatosJuego = {
  version: 'mvp-1',
  terrenos: comprobarTerrenos(terrenosJson),
  recursos: comprobarRecursos(recursosJson),
  mejoras,
  // Llegan en etapas siguientes (3: unidades, edificios, especializaciones; 4: tecnologías y pueblos).
  edificios: {},
  unidades: {},
  tecnologias: {},
  pueblos: { [plantilla.id]: plantilla },
  especializaciones: {},
  eras: [],
  reglas,
  reglasPorTamano,
};
