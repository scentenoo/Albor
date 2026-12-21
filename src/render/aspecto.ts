// Colores y alturas de las casillas en la maqueta 3D.
// Lee `DefTerreno.aspecto`; si falta, usa la tabla por banda de docs/contratos.md
// ("Aspecto de los terrenos"). Solo lee datos: no cambia nada.
import type { AspectoTerreno, BandaAltura, DefTerreno, EstadoNiebla, SoloLectura } from '../engine/types.ts';

/** Tabla del contrato: aspecto por defecto según `generacion.banda`. */
const ASPECTO_POR_BANDA: Record<BandaAltura, AspectoTerreno> = {
  'agua-profunda': { color: '#1f4e79', relieve: -0.3 },
  costa: { color: '#3d8fb0', relieve: -0.1 },
  llano: { color: '#8fb35a', relieve: 0.1 },
  colina: { color: '#a8955a', relieve: 0.35 },
  montana: { color: '#8c8378', relieve: 0.8 },
};

/** Última fila de la tabla: terreno sin `generacion` (o id que no existe en los datos). */
const ASPECTO_SIN_BANDA: AspectoTerreno = { color: '#b5a98f', relieve: 0.1 };

/**
 * Casilla nunca vista (niebla 0): mismo color y relieve para todas, así no delata
 * si debajo hay agua, tierra o montaña. Hay 3 variantes para que Samir elija con `?niebla=1|2|3`.
 */
export type VarianteNiebla = 1 | 2 | 3;

export interface EstiloNiebla {
  /** Color y relieve de toda casilla con niebla 0. */
  readonly aspecto: AspectoTerreno;
  /**
   * Solo la variante 2 ("papel quemado"): color de las casillas de niebla que tocan lo explorado.
   * Se aclara hacia ese borde según la distancia a lo ya visto, que el jugador ya conoce:
   * nunca depende del terreno de abajo, así que no delata nada.
   */
  readonly borde?: string;
}

export const ESTILOS_NIEBLA: Record<VarianteNiebla, EstiloNiebla> = {
  // 1) Azul pizarra oscuro, como nubes de noche (por defecto).
  1: { aspecto: { color: '#2b4372', relieve: 0.15 } },
  // 2) Casi negro cálido; el borde con lo explorado queda tostado, como papel quemado.
  2: { aspecto: { color: '#14100d', relieve: 0.15 }, borde: '#3a2618' },
  // 3) Bruma gris azulada media, más alta que las colinas: nubes apoyadas sobre la maqueta.
  3: { aspecto: { color: '#7a95cc', relieve: 0.5 } },
};

/** Lee `?niebla=1|2|3`; cualquier otra cosa (o nada) = 1. */
export function varianteNiebla(texto: string | null): VarianteNiebla {
  return texto === '2' ? 2 : texto === '3' ? 3 : 1;
}

/** Aspecto de la niebla por defecto (variante 1). */
export const ASPECTO_NIEBLA: AspectoTerreno = ESTILOS_NIEBLA[1].aspecto;

const COLOR_VALIDO = /^#[0-9a-f]{6}$/i;

/** Aspecto final de un terreno (def puede ser undefined si el id no existe en los datos). */
export function aspectoDeTerreno(def: SoloLectura<DefTerreno> | undefined): AspectoTerreno {
  const porBanda = def?.generacion !== undefined ? ASPECTO_POR_BANDA[def.generacion.banda] : ASPECTO_SIN_BANDA;
  const a = def?.aspecto;
  if (a === undefined) return porBanda;
  // Si el dato viene raro, se cae a la tabla en vez de romper el dibujo.
  const color = COLOR_VALIDO.test(a.color) ? a.color.toLowerCase() : porBanda.color;
  const relieve = Number.isFinite(a.relieve) ? Math.min(1.5, Math.max(-0.5, a.relieve)) : porBanda.relieve;
  return { color, relieve };
}

/** Aspecto que se dibuja según la niebla del jugador de la pantalla. */
export function aspectoVisible(
  def: SoloLectura<DefTerreno> | undefined,
  niebla: EstadoNiebla,
  variante: VarianteNiebla = 1,
): AspectoTerreno {
  return niebla === 0 ? ESTILOS_NIEBLA[variante].aspecto : aspectoDeTerreno(def);
}

/**
 * Número "al azar" fijo para una casilla: mismo índice + misma semilla = mismo valor en [0, 1).
 * Sirve para variar un poco los tonos sin Math.random (el mapa no "baila" al recargar).
 * `Math.imul` multiplica enteros de 32 bits como en C (en Python sería (a*b) & 0xffffffff).
 */
export function azarDecorativo(indice: number, semilla: number, canal = 0): number {
  let h = (indice * 0x9e3779b1) ^ semilla ^ (canal * 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296; // >>> 0 lo vuelve entero sin signo
}
