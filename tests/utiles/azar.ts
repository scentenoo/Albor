// Partidas con acciones al azar CON SEMILLA (aleatorio.ts), sin IA. Las usan las pruebas de la etapa 4
// (investigación, consejero) y la simulación de la cumbre. No termina en .test.ts: Vitest no lo corre solo.
//
// Una "política" elige la acción del jugador activo entre las de accionesValidas. Viene de Python:
// es como pasar una función `politica(estado, validas, azar, en_este_turno) -> accion` como argumento.
import type { Accion, EstadoJuego, Evento, SoloLectura, TipoAccion } from '../../src/engine/types.ts';
import { costoInvestigacion } from '../../src/engine/investigacion.ts';
import { azarCon, datos, motor, requisitosCerrados } from './partidas.ts';

type Estado = SoloLectura<EstadoJuego>;
export type Politica = (e: Estado, validas: readonly Accion[], azar: () => number, enEsteTurno: number) => Accion;

/**
 * Pesos para elegir entre las acciones válidas (terminar-turno va aparte). El peso es POR ACCIÓN listada:
 * construir-camino sale una vez por casilla válida (decenas), por eso su peso es bajo (0,05), para que el
 * azar no gaste todo el oro en caminos (docs/plan.md, etapa 4c). Formato 5: sin sumar-asentamiento
 * (los asentamientos se toman entrando con mover-unidad).
 */
export const PESOS: Partial<Record<TipoAccion, number>> = {
  'mover-unidad': 1, atacar: 3, 'fundar-ciudad': 6, 'comprar-unidad': 2, 'comprar-edificio': 2, 'comprar-mejora': 0.3,
  'construir-camino': 0.05, investigar: 2, especializar: 4, 'expandir-frontera': 3,
  // Formato 6 (plan, P8): diplomacia con pesos bajos, para que el azar no pase la partida declarando y firmando.
  'avisar-guerra': 0.05, 'declarar-guerra': 0.1, 'proponer-paz': 0.1, 'responder-paz': 0.5, 'comprar-etapa-horizonte': 1,
};

/** Una al azar entre `opciones`, ponderada por PESOS. */
export function elegirPonderada(opciones: readonly Accion[], azar: () => number): Accion {
  const total = opciones.reduce((s, a) => s + (PESOS[a.tipo] ?? 1), 0);
  let x = azar() * total;
  for (const a of opciones) {
    x -= PESOS[a.tipo] ?? 1;
    if (x < 0) return a;
  }
  return opciones[opciones.length - 1]!;
}

/** Al azar: termina el turno con prob. 0,2 o tras 15 acciones; si no, una ponderada. */
export const politicaAzar: Politica = (_e, validas, azar, enEsteTurno) => {
  const otras = validas.filter((a) => a.tipo !== 'terminar-turno');
  if (otras.length === 0 || enEsteTurno >= 15 || azar() < 0.2) return validas[validas.length - 1]!;
  return elegirPonderada(otras, azar);
};

/**
 * Política de la simulación de cierre de la etapa 4 (docs/plan.md, etapa 4, paso 3):
 * 1. si puede fundar, funda;
 * 2. si no investiga nada del camino a la cumbre, elige la MÁS BARATA del camino (costo real; empate: id);
 * 3. si no, otra acción al azar (sin investigar, para no salirse del camino), o termina el turno
 *    (prob. 0,15 o tras 25 acciones en el turno).
 */
export function politicaCumbre(pueblo: string): Politica {
  const cumbre = datos.pueblos[pueblo]!.cumbre;
  const camino = new Set([cumbre, ...requisitosCerrados(cumbre)]);
  return (e, validas, azar, enEsteTurno) => {
    const fundar = validas.find((a) => a.tipo === 'fundar-ciudad');
    if (fundar !== undefined) return fundar;
    const j = e.jugadores[e.jugadorActivo]!;
    const enCamino = j.investigacionActual !== null && camino.has(j.investigacionActual);
    const delCamino = validas.flatMap((a) => (a.tipo === 'investigar' && camino.has(a.tecnologia) ? [a] : []));
    if (!enCamino && delCamino.length > 0) {
      const costo = (t: string) => costoInvestigacion(datos, j, t);
      return [...delCamino].sort((a, b) => costo(a.tecnologia) - costo(b.tecnologia) || (a.tecnologia < b.tecnologia ? -1 : 1))[0]!;
    }
    const otras = validas.filter((a) => a.tipo !== 'terminar-turno' && a.tipo !== 'investigar');
    if (otras.length === 0 || enEsteTurno >= 25 || azar() < 0.15) return validas[validas.length - 1]!;
    return elegirPonderada(otras, azar);
  };
}

export interface Paso {
  antes: Estado;
  validas: readonly Accion[];
  accion: Accion;
  despues: Estado; // SoloLectura: comparte partes con `antes` (copia ligera)
  eventos: Evento[];
  numero: number;
}

/**
 * Juega desde `inicio` hasta que la partida termine (o `maxPasos`). `alPaso` recibe cada paso para
 * revisarlo (si devuelve textos, se juntan como problemas). Sigue desde la copia JSON del estado.
 */
export function jugar(
  inicio: Estado,
  opciones: { semilla: number; politica?: Politica; alPaso?: (p: Paso) => string[] | void; maxPasos?: number },
): { final: EstadoJuego; acciones: Accion[]; problemas: string[] } {
  const azar = azarCon(opciones.semilla);
  const politica = opciones.politica ?? politicaAzar;
  const acciones: Accion[] = [];
  const problemas: string[] = [];
  let estado = structuredClone(inicio) as EstadoJuego;
  let enEsteTurno = 0;
  let numero = 0;
  while (estado.final.estado !== 'terminada') {
    if (++numero > (opciones.maxPasos ?? 40000)) {
      problemas.push('demasiados pasos (¿la partida no termina?)');
      break;
    }
    const validas = motor.accionesValidas(estado, estado.jugadorActivo);
    const accion = politica(estado, validas, azar, enEsteTurno);
    const r = motor.aplicarAccion(estado, accion);
    if (!r.ok) {
      problemas.push(`turno ${estado.turno}: elegida y rechazada ${JSON.stringify(accion)} → ${r.motivo}`);
      break;
    }
    const salida = opciones.alPaso?.({ antes: estado, validas, accion, despues: r.estado, eventos: r.eventos, numero });
    if (salida) for (const p of salida) if (problemas.length < 30) problemas.push(`turno ${estado.turno}, paso ${numero}: ${p}`);
    acciones.push(accion);
    enEsteTurno = accion.tipo === 'terminar-turno' ? 0 : enEsteTurno + 1;
    estado = JSON.parse(JSON.stringify(r.estado)) as EstadoJuego;
  }
  return { final: estado, acciones, problemas };
}
