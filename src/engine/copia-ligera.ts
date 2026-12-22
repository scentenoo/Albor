// Comprobación de la copia ligera de aplicarAccion (etapa 5, rendimiento). No es una regla del juego:
// son funciones puras para que una prueba (tests/, de pruebas-balance) o un script las llamen.
//
// Revisa en cada paso de una partida con semilla:
// 1. que aplicarAccion NO modifique el estado de entrada: se congela entero (Object.freeze, recursivo)
//    antes de aplicar; en un módulo ES (modo estricto) escribir en algo congelado lanza TypeError.
//    Además se compara el JSON de la entrada antes y después.
// 2. que dé exactamente lo mismo que la versión anterior (aplicarAccionReferencia, copia profunda):
//    mismo JSON de { ok, estado | motivo, eventos }.
import { aleatorio, rngDesdeSemilla } from './aleatorio.ts';
import { accionesValidas, aplicarAccion, aplicarAccionReferencia } from './acciones/index.ts';
import { crearMotor } from './motor.ts';
import type { Accion, EstadoAleatorio, EstadoJuego, Motor, TipoAccion } from './types.ts';
import type { Datos, Estado } from './util.ts';

/** Congela `x` y todo lo que cuelga de él (lo ya congelado se salta: los estados comparten partes). */
export function congelarTodo<T>(x: T): T {
  if (typeof x !== 'object' || x === null || Object.isFrozen(x)) return x;
  Object.freeze(x);
  for (const v of Object.values(x)) congelarTodo(v);
  return x;
}

/** Un motor igual al normal pero con la copia profunda de antes (para comparar partidas con IA). */
export function motorReferencia(datos: Datos): Motor {
  return { ...crearMotor(datos), aplicarAccion: (estado, accion) => aplicarAccionReferencia(datos, estado, accion) };
}

/** Pesos por acción listada (como la política al azar de las pruebas): pocos caminos y mejoras. */
const PESOS: Partial<Record<TipoAccion, number>> = {
  'mover-unidad': 1, atacar: 3, 'fundar-ciudad': 6, 'comprar-unidad': 2, 'comprar-edificio': 2, 'comprar-mejora': 0.3,
  'construir-camino': 0.05, investigar: 2, especializar: 4, 'expandir-frontera': 3,
  'avisar-guerra': 0.1, 'declarar-guerra': 0.2, 'proponer-paz': 0.1, 'responder-paz': 0.5, 'comprar-etapa-horizonte': 1,
};

export interface ResultadoComprobacion {
  pasos: number;
  /** Tipos de acción que se probaron (para ver que hubo combate, diplomacia, etc.). */
  tipos: TipoAccion[];
  problemas: string[];
}

/**
 * Juega `inicio` al azar con `semilla` (hasta que termine o `maxPasos`) y revisa cada acción.
 * Política: termina el turno con prob. 0,2 o tras 15 acciones; si no, una ponderada por PESOS.
 * Para con los primeros 5 problemas.
 */
export function comprobarCopiaLigera(datos: Datos, inicio: Estado, semilla: number, maxPasos = 20_000): ResultadoComprobacion {
  let rng: EstadoAleatorio = rngDesdeSemilla(semilla);
  const azar = (): number => {
    const s = aleatorio(rng);
    rng = s.rng;
    return s.valor;
  };
  const tipos = new Set<TipoAccion>();
  const problemas: string[] = [];
  // JSON ida y vuelta: el inicio queda propio de esta función (y se puede congelar sin afectar a nadie).
  // De solo lectura (`Estado`): aplicarAccion devuelve SoloLectura<EstadoJuego> y aquí nunca se modifica a mano.
  let estado: Estado = JSON.parse(JSON.stringify(inicio)) as EstadoJuego;
  let enEsteTurno = 0;
  let pasos = 0;
  for (; pasos < maxPasos && estado.final.estado !== 'terminada' && problemas.length < 5; pasos++) {
    const validas = accionesValidas(datos, estado, estado.jugadorActivo);
    if (validas.length === 0) {
      problemas.push(`paso ${pasos}: sin acciones válidas`);
      break;
    }
    const otras = validas.filter((a) => a.tipo !== 'terminar-turno');
    let accion: Accion = validas[validas.length - 1]!; // terminar-turno va al final de la lista
    if (otras.length > 0 && enEsteTurno < 15 && azar() >= 0.2) {
      const total = otras.reduce((s, a) => s + (PESOS[a.tipo] ?? 1), 0);
      let x = azar() * total;
      accion = otras[otras.length - 1]!;
      for (const a of otras) {
        x -= PESOS[a.tipo] ?? 1;
        if (x < 0) {
          accion = a;
          break;
        }
      }
    }
    tipos.add(accion.tipo);
    const jsonAntes = JSON.stringify(estado);
    congelarTodo(estado);
    let nuevo;
    try {
      nuevo = aplicarAccion(datos, estado, accion);
    } catch (err) {
      problemas.push(`paso ${pasos} (${accion.tipo}): modificó la entrada congelada: ${String(err)}`);
      break;
    }
    if (JSON.stringify(estado) !== jsonAntes) problemas.push(`paso ${pasos} (${accion.tipo}): cambió el estado de entrada`);
    const viejo = aplicarAccionReferencia(datos, estado, accion);
    if (JSON.stringify(nuevo) !== JSON.stringify(viejo)) problemas.push(`paso ${pasos} (${accion.tipo}): resultado distinto de la versión anterior`);
    if (!nuevo.ok) {
      problemas.push(`paso ${pasos} (${accion.tipo}): rechazada: ${nuevo.motivo}`);
      break;
    }
    enEsteTurno = accion.tipo === 'terminar-turno' ? 0 : enEsteTurno + 1;
    estado = nuevo.estado;
  }
  // Orden alfabético: la lista no depende del orden en que aparecieron.
  return { pasos, tipos: [...tipos].sort(), problemas };
}
