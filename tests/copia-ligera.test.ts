// Etapa 5 (rendimiento): aplicarAccion copia menos (util.ts → clonarParaAccion: comparte las partes
// que nada cambia por dentro). Dos comprobaciones con las funciones de src/engine/copia-ligera.ts:
// 1. comprobarCopiaLigera: partidas al azar con semilla; en cada paso la entrada se congela entera
//    (escribir en ella lanza error), su JSON no cambia y el resultado es igual al de la copia
//    profunda de antes (aplicarAccionReferencia).
// 2. Partidas con IA: jugarTurno con el motor normal y con motorReferencia(datos) da lo mismo,
//    turno a turno, con los estados congelados (así la IA tampoco puede escribir en ellos).
import { describe, expect, it } from 'vitest';
import { comprobarCopiaLigera, congelarTodo, motorReferencia } from '../src/engine/copia-ligera.ts';
import { jugarTurno } from '../src/engine/ai/index.ts';
import type { EstadoJuego, SoloLectura, TipoAccion } from '../src/engine/types.ts';
import { configPartida, configPueblos, datos, hexCF, motor, ponerCiudad, ponerUnidad } from './utiles/partidas.ts';
import { ponerRelacion, tableroRivales } from './utiles/rivales.ts';
import { configIA, topeTurnos } from './utiles/ia.ts';

/** Escaramuza: 3 jugadores que se conocen, ciudades y tropas cerca, j0|j1 ya en guerra (para que haya combate y diplomacia). */
function escaramuza(): EstadoJuego {
  const e = tableroRivales({ jugadores: 3, humanos: [0] });
  const centros: [number, number][] = [[4, 4], [11, 4], [7, 11]];
  e.ordenJugadores.forEach((id, k) => {
    const [c, f] = centros[k]!;
    ponerCiudad(e, `c${k + 1}`, id, hexCF(e, c, f), { poblacion: 3 });
    ['guerrero', 'arquero', 'explorador'].forEach((t, i) => ponerUnidad(e, `u${k * 10 + i + 1}`, t, id, hexCF(e, c + 1 + i, f + 1)));
    e.jugadores[id]!.oro = 200;
  });
  ponerRelacion(e, 'j0', 'j1', 'guerra');
  return e;
}

describe('copia ligera de aplicarAccion = copia profunda de antes (al azar, entrada congelada)', () => {
  const casos: [string, () => EstadoJuego, number][] = [
    ['pequeño, 2 jugadores, semilla 11', () => motor.crearPartida(configPartida(11, 'pequeno', 2)), 11],
    ['pequeño, 3 pueblos, semilla 23', () => motor.crearPartida(configPueblos(23, 'pequeno', ['aveli', 'tarqa', 'kauri'])), 23],
    ['mediano, 2 pueblos, semilla 5', () => motor.crearPartida(configPueblos(5, 'mediano', ['kauri', 'aveli'])), 5],
    ['mediano, 4 jugadores IA con las 3 victorias, semilla 8', () => motor.crearPartida(configIA(8, 'mediano', 4, 'normal')), 8],
    ['escaramuza pequeña de 3 (guerra, ataques, capturas)', escaramuza, 43],
  ];
  const tiposVistos = new Set<TipoAccion>();

  it.each(casos)('%s', (_nombre, crear, semilla) => {
    const r = comprobarCopiaLigera(datos, crear(), semilla);
    for (const t of r.tipos) tiposVistos.add(t);
    expect(r.problemas).toEqual([]);
    expect(r.pasos).toBeGreaterThan(300); // que de verdad jugó una partida larga
  }, 120_000);

  it('entre las 5 partidas se probaron mover, atacar, fundar, comprar, investigar, diplomacia y terminar', () => {
    const faltan = (['mover-unidad', 'atacar', 'fundar-ciudad', 'comprar-unidad', 'investigar', 'avisar-guerra', 'declarar-guerra', 'terminar-turno'] as TipoAccion[])
      .filter((t) => !tiposVistos.has(t));
    expect(faltan).toEqual([]);
  });
});

describe('partidas con IA: motor normal = motorReferencia, turno a turno', () => {
  const ref = motorReferencia(datos);
  const casos: [string, () => EstadoJuego, number][] = [
    // [nombre, partida, tope de turnos de jugador (Infinity = hasta el final)]
    ['pequeño, 3 IA, semilla 7 (entera)', () => motor.crearPartida(configIA(7, 'pequeno', 3, 'normal')), Infinity],
    ['mediano, 5 IA, semilla 9 (primeras 12 rondas)', () => motor.crearPartida(configIA(9, 'mediano', 5, 'dificil')), 60],
  ];

  it.each(casos)('%s', (_nombre, crear, tope) => {
    let estado: SoloLectura<EstadoJuego> = crear();
    const max = Math.min(tope, topeTurnos(estado));
    let turnos = 0;
    const diferencias: string[] = [];
    while (estado.final.estado !== 'terminada' && turnos < max && diferencias.length === 0) {
      congelarTodo(estado);
      const activo = estado.jugadorActivo;
      const a = jugarTurno(motor, estado, activo);
      const b = jugarTurno(ref, estado, activo);
      // JSON.stringify compara también el orden de las claves (el contrato pide JSON idéntico).
      if (JSON.stringify(a.acciones) !== JSON.stringify(b.acciones)) diferencias.push(`turno ${estado.turno} de ${activo}: acciones distintas`);
      else if (JSON.stringify(a.eventos) !== JSON.stringify(b.eventos)) diferencias.push(`turno ${estado.turno} de ${activo}: eventos distintos`);
      else if (JSON.stringify(a.estado) !== JSON.stringify(b.estado)) diferencias.push(`turno ${estado.turno} de ${activo}: estado distinto`);
      estado = a.estado;
      turnos++;
    }
    expect(diferencias).toEqual([]);
    if (tope === Infinity) expect(estado.final.estado).toBe('terminada');
    else expect(turnos).toBe(tope);
  }, 240_000);
});
