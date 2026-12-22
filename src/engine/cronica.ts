// Crónica de la partida para la pantalla final (etapa 6; docs/contratos.md → "Pulir y crónica").
// Cumple `ApiCronica`: solo lee el estado (no cambia nada) y es determinista.
import { eventoVisiblePara } from './eventos.ts';
import type { ApiCronica, Evento, IdJugador, RazonDecisiva, SoloLectura } from './types.ts';
import type { Datos, Estado } from './util.ts';

/** Un hito con su prioridad (menor = más importante) y su posición en cronica.hitos. */
interface Candidato {
  hito: SoloLectura<Evento>;
  prioridad: number;
  indice: number;
}

/**
 * Prioridad de un hito para "Momentos clave", o null si se descarta (contrato, puntos 3 y 4).
 * `primeraCiudad` = índices (en hitos) de la primera 'ciudad-fundada' de cada jugador.
 */
function prioridad(datos: Datos, hito: SoloLectura<Evento>, indice: number, primeraCiudad: ReadonlySet<number>): number | null {
  switch (hito.tipo) {
    case 'victoria':
      return 1;
    case 'ciudad-capturada':
    case 'jugador-eliminado':
      return 2;
    case 'cerca-de-ganar':
    case 'guerra-declarada':
    case 'paz-firmada':
      return 3;
    case 'compra':
      return hito.que === 'etapa-horizonte' ? 3 : null;
    case 'tecnologia-completada':
      // `?.` ≈ "si existe": una tecnología que ya no está en los datos no es cumbre.
      return datos.tecnologias[hito.tecnologia]?.esCumbre === true ? 4 : null;
    case 'ciudad-fundada':
      return primeraCiudad.has(indice) ? 5 : null;
    default:
      // ciudad-especializada, asentamiento-sumado, partida-terminada y cualquier otro: fuera.
      return null;
  }
}

export function momentosClave(datos: Datos, estado: Estado, jugador: IdJugador, max = 12): SoloLectura<Evento>[] {
  const tope = Number.isNaN(max) ? 0 : Math.max(0, Math.floor(max));
  if (tope === 0) return [];
  const hitos = estado.cronica.hitos;
  const terminada = estado.final.estado === 'terminada';

  // Primera ciudad de cada jugador en TODOS los hitos (no solo los visibles). Set ≈ set de Python
  // (no va al estado, así que se puede usar).
  const primeraCiudad = new Set<number>();
  const yaFundo = new Set<IdJugador | null>();
  hitos.forEach((h, i) => {
    if (h.tipo !== 'ciudad-fundada' || yaFundo.has(h.jugador)) return;
    yaFundo.add(h.jugador);
    primeraCiudad.add(i);
  });

  const candidatos: Candidato[] = [];
  hitos.forEach((hito, indice) => {
    if (!terminada && !eventoVisiblePara(datos, estado, hito, jugador)) return;
    const p = prioridad(datos, hito, indice, primeraCiudad);
    if (p !== null) candidatos.push({ hito, prioridad: p, indice });
  });
  if (candidatos.length <= tope) return candidatos.map((c) => c.hito);

  // Los `tope` más importantes: menor prioridad primero y, en empate, el más reciente (índice mayor).
  const elegidos = [...candidatos].sort((a, b) => a.prioridad - b.prioridad || b.indice - a.indice).slice(0, tope);
  // De vuelta al orden original de hitos.
  elegidos.sort((a, b) => a.indice - b.indice);
  return elegidos.map((c) => c.hito);
}

export function turnoDecisivo(estado: Estado): { turno: number; razon: RazonDecisiva } | null {
  const f = estado.final;
  if (f.estado === 'en-curso') return null;
  // Aquí TypeScript ya sabe que `f` tiene ganador, via y turno (unión discriminada por `estado`).
  const { ganador, via, turno } = f;
  const victoria = { turno, razon: 'victoria' as const };

  if (via === 'puntuacion') {
    // Se recorre desde la última foto hacia atrás mientras el ganador siga solo arriba.
    const fotos = estado.cronica.turnos;
    let desde: number | null = null;
    for (let i = fotos.length - 1; i >= 0; i--) {
      const porJugador = fotos[i]!.porJugador;
      const mios = porJugador[ganador]?.puntos;
      if (mios === undefined) break;
      const soloArriba = estado.ordenJugadores.every((id) => {
        if (id === ganador) return true;
        const otros = porJugador[id]?.puntos;
        return otros === undefined || mios > otros;
      });
      if (!soloArriba) break;
      desde = fotos[i]!.turno;
    }
    return desde === null ? victoria : { turno: desde, razon: 'lider-desde' };
  }

  if (via === 'dominio' || via === 'ciencia') {
    const cerca = estado.cronica.hitos.find((h) => h.tipo === 'cerca-de-ganar' && h.quien === ganador && h.via === via);
    if (cerca !== undefined) return { turno: cerca.turno, razon: 'cerca-de-ganar' };
  }
  return victoria;
}

// Revisión de tipos: el módulo cumple el contrato (si una firma cambia, tsc avisa aquí).
const _api: ApiCronica = { turnoDecisivo, momentosClave };
void _api;
