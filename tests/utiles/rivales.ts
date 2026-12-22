// Utilidades de la etapa 5 (formato 6): tableros de 2 a 5 jugadores para diplomacia y victorias.
// docs/contratos.md → "Rivales y victorias". No termina en .test.ts: Vitest no lo corre solo.
import type { ConfigJugador, EstadoDiplomatico, EstadoJuego, IdJugador, Personalidad, SoloLectura, TamanoMapa, ViaVictoriaMVP } from '../../src/engine/types.ts';
import { aplicar, copia, hexCF, limpiarTablero, motor, ponerCiudad } from './partidas.ts';

export interface OpcionesRivales {
  /** De 1 a 5 (pequeño admite hasta 3; con 4 o 5 se usa mediano). */
  jugadores: number;
  /** Índices de los humanos (por defecto [0]). [] = todos IA. */
  humanos?: number[];
  tamano?: TamanoMapa;
  victorias?: ViaVictoriaMVP[];
  seguirTrasVictoria?: boolean;
  /** true (por defecto) = todos se conocen. */
  conocidos?: boolean;
  /** Personalidad de cada rival (por defecto la sortea el motor). */
  personalidades?: (Personalidad | null)[];
}

/**
 * Tablero limpio (todo pradera, niebla 2, sin unidades ni ciudades, contadores en 100) con N jugadores
 * de la plantilla, todos en paz, sin avisos ni propuestas. Ojo (como tableroLimpio): tras la primera
 * acción aceptada, un jugador sin ciudades ni unidades queda eliminado; las pruebas le ponen algo.
 */
export function tableroRivales(op: OpcionesRivales): EstadoJuego {
  const tamano = op.tamano ?? (op.jugadores > 3 ? 'mediano' : 'pequeno');
  const humanos = op.humanos ?? [0];
  const jugadores: ConfigJugador[] = Array.from({ length: op.jugadores }, (_, k) => ({
    pueblo: 'plantilla',
    esHumano: humanos.includes(k),
    personalidad: humanos.includes(k) ? null : (op.personalidades?.[k] ?? null),
  }));
  const e = copia(
    motor.crearPartida({
      semilla: 5,
      tamano,
      jugadores,
      dificultad: 'normal',
      victoriasActivas: op.victorias ?? ['dominio', 'ciencia', 'puntuacion'],
      seguirTrasVictoria: op.seguirTrasVictoria ?? true,
    }),
  );
  limpiarTablero(e);
  for (const id of e.ordenJugadores) {
    e.jugadores[id]!.conocidos = op.conocidos === false ? [] : e.ordenJugadores.filter((x) => x !== id);
    e.jugadores[id]!.cercaDeGanar = [];
  }
  return e;
}

/** Pone a la relación entre a y b en `estado` (y desdeTurno = turno actual), sin avisos ni propuestas. */
export function ponerRelacion(e: EstadoJuego, a: IdJugador, b: IdJugador, estado: EstadoDiplomatico): void {
  const clave = e.ordenJugadores.indexOf(a) < e.ordenJugadores.indexOf(b) ? `${a}|${b}` : `${b}|${a}`;
  e.diplomacia[clave] = { estado, desdeTurno: e.turno, pazPropuestaPor: null, avisoGuerraPor: null, avisoDesdeTurno: null };
}

/** La relación entre a y b del estado (para leerla en las pruebas). */
export function rel(e: SoloLectura<EstadoJuego>, a: IdJugador, b: IdJugador) {
  const clave = e.ordenJugadores.indexOf(a) < e.ordenJugadores.indexOf(b) ? `${a}|${b}` : `${b}|${a}`;
  return e.diplomacia[clave]!;
}

/**
 * Una capital original para cada jugador, en columnas separadas de la fila 3 (y 12 si no caben), con
 * capitalOriginal en el jugador. Ids c1, c2, … (c{k+1} es de j{k}).
 */
export function ponerCapitales(e: EstadoJuego): void {
  const lugares: [number, number][] = [[2, 3], [8, 3], [13, 3], [2, 12], [13, 12]];
  e.ordenJugadores.forEach((id, k) => {
    const [col, fila] = lugares[k]!;
    const c = ponerCiudad(e, `c${k + 1}`, id, hexCF(e, col, fila), { esCapitalOriginal: true, poblacion: 2 });
    e.jugadores[id]!.capitalOriginal = c.id;
  });
}

/** Termina turnos hasta que el activo sea `jugador` (al menos uno si ya lo es y `vuelta` es true). */
export function hastaTurnoDe(e: SoloLectura<EstadoJuego>, jugador: IdJugador, vuelta = false): EstadoJuego {
  let s = copia(e);
  let primero = vuelta;
  while (s.jugadorActivo !== jugador || primero) {
    primero = false;
    s = aplicar(s, { tipo: 'terminar-turno', jugador: s.jugadorActivo }).estado;
  }
  return s;
}
