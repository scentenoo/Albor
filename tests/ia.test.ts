// IA rival (contrato formato 6, "API de la IA" y comentario de ApiIA en types.ts), punto P4 del plan:
// - forma de la Api y errores (jugador no activo, humano, partida terminada);
// - determinismo: el mismo estado da las mismas acciones, también tras JSON.parse(JSON.stringify);
// - todas las acciones de decidirTurno dan ok aplicadas en orden; la última es terminar-turno salvo (I)
//   que una acción termine la partida (entonces acaba ahí, sin terminar-turno);
// - no mira niebla 0: cambiar casillas que siguen con niebla 0 al final del turno no cambia sus acciones;
// - cronómetro por rival en mediano (umbral holgado aquí; el real se imprime y va al informe).
// Sin Math.random: lo revisa tests/reglas-motor.test.ts sobre src/engine/**, que incluye src/engine/ai/.
import { describe, expect, it } from 'vitest';
import * as ia from '../src/engine/ai/index.ts';
import { decidirTurno, jugarTurno } from '../src/engine/ai/index.ts';
import type { ApiIA, EstadoJuego, IdJugador, SoloLectura } from '../src/engine/types.ts';
import { congelar, copia, datos, hexCF, motor, ponerUnidad, reglas } from './utiles/partidas.ts';
import { hastaTurnoDe, ponerCapitales, tableroRivales } from './utiles/rivales.ts';
import { configIA, topeTurnos } from './utiles/ia.ts';

const api: ApiIA = ia; // si a ai/index.ts le falta algo de ApiIA o cambia una firma, tsc avisa aquí

/** Aplica en orden las acciones de un turno; devuelve el estado final y los rechazos (debe quedar vacío). */
function aplicarTodas(e: SoloLectura<EstadoJuego>, acciones: readonly Parameters<typeof motor.aplicarAccion>[1][]) {
  let s: SoloLectura<EstadoJuego> = e;
  const rechazos: string[] = [];
  for (const a of acciones) {
    const r = motor.aplicarAccion(s, a);
    if (!r.ok) {
      rechazos.push(`${JSON.stringify(a)} → ${r.motivo}`);
      break;
    }
    s = r.estado;
  }
  return { estado: s, rechazos };
}

describe('ApiIA: forma y errores', () => {
  it('exporta decidirTurno y jugarTurno', () => {
    expect(typeof api.decidirTurno).toBe('function');
    expect(typeof api.jugarTurno).toBe('function');
  });

  it('Error si el jugador no es el activo, si es humano o si la partida terminó', () => {
    const e = tableroRivales({ jugadores: 2 }); // j0 humano (activo), j1 IA
    ponerCapitales(e);
    expect(() => decidirTurno(motor, e, 'j1')).toThrow(); // no es su turno
    expect(() => decidirTurno(motor, e, 'j0')).toThrow(); // humano
    const t = hastaTurnoDe(e, 'j1');
    expect(decidirTurno(motor, t, 'j1').acciones.length).toBeGreaterThan(0);
    const fin = copia(t);
    fin.final = { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 1 };
    expect(() => decidirTurno(motor, fin, 'j1')).toThrow();
  });
});

describe('determinismo y acciones ok', () => {
  // Pequeño entero en Normal (probError 0,1: también se prueba el azar local) y Fácil (0,35).
  const casos: [string, () => EstadoJuego][] = [
    ['pequeño, 3 IA, Normal, semilla 21', () => motor.crearPartida(configIA(21, 'pequeno', 3, 'normal'))],
    ['pequeño, 2 IA, Fácil, semilla 4', () => motor.crearPartida(configIA(4, 'pequeno', 2, 'facil'))],
  ];

  it.each(casos)('%s: mismo estado → mismas acciones (también tras JSON); todas ok; la partida termina', (_n, crear) => {
    let e: SoloLectura<EstadoJuego> = congelar(crear());
    const problemas: string[] = [];
    const todas: string[] = [];
    let turnos = 0;
    const tope = topeTurnos(e);
    while (e.final.estado !== 'terminada' && turnos < tope && problemas.length < 5) {
      const yo = e.jugadorActivo;
      const d1 = decidirTurno(motor, e, yo, { conRazones: true });
      const d2 = decidirTurno(motor, e, yo, { conRazones: true });
      const d3 = decidirTurno(motor, JSON.parse(JSON.stringify(e)) as EstadoJuego, yo, { conRazones: true });
      const texto = JSON.stringify(d1);
      if (JSON.stringify(d2) !== texto) problemas.push(`turno ${e.turno} de ${yo}: dos llamadas distintas`);
      if (JSON.stringify(d3) !== texto) problemas.push(`turno ${e.turno} de ${yo}: distinto tras JSON`);
      if (d1.razones.length !== d1.acciones.length) problemas.push(`turno ${e.turno}: razones y acciones de distinto largo`);
      const { estado, rechazos } = aplicarTodas(e, d1.acciones);
      for (const r of rechazos) problemas.push(`turno ${e.turno} de ${yo}: rechazada ${r}`);
      const ultima = d1.acciones[d1.acciones.length - 1]!;
      if (estado.final.estado === 'terminada') {
        // (I) Si una acción terminó la partida, la lista acaba en ella (sin terminar-turno).
        if (ultima.tipo === 'terminar-turno' && d1.acciones.length > 1 && aplicarTodas(e, d1.acciones.slice(0, -1)).estado.final.estado === 'terminada')
          problemas.push(`turno ${e.turno}: terminar-turno tras el final`);
      } else if (ultima.tipo !== 'terminar-turno') problemas.push(`turno ${e.turno}: no termina con terminar-turno`);
      // terminar-turno solo al final de la lista.
      if (d1.acciones.slice(0, -1).some((a) => a.tipo === 'terminar-turno')) problemas.push(`turno ${e.turno}: terminar-turno en medio`);
      // jugarTurno = decidir + aplicar.
      const j = jugarTurno(motor, e, yo);
      if (JSON.stringify(j.acciones) !== JSON.stringify(d1.acciones) || JSON.stringify(j.estado) !== JSON.stringify(estado))
        problemas.push(`turno ${e.turno}: jugarTurno distinto de decidir + aplicar`);
      todas.push(...d1.acciones.map((a) => a.tipo));
      e = congelar(JSON.parse(JSON.stringify(estado)) as EstadoJuego); // y la partida sigue desde la copia JSON
      turnos++;
    }
    expect(problemas).toEqual([]);
    expect(e.final.estado).toBe('terminada');
    // Que jugó de verdad: movió, fundó e investigó.
    for (const t of ['mover-unidad', 'fundar-ciudad', 'investigar']) expect(todas, t).toContain(t);
  }, 180_000);

  it('dos partidas enteras desde la misma config dan el mismo final', () => {
    const jugarEntera = () => {
      let e: SoloLectura<EstadoJuego> = motor.crearPartida(configIA(13, 'pequeno', 3, 'normal'));
      const tope = topeTurnos(e);
      for (let k = 0; k < tope && e.final.estado !== 'terminada'; k++) e = jugarTurno(motor, e, e.jugadorActivo).estado;
      return JSON.stringify(e);
    };
    const a = jugarEntera();
    expect(jugarEntera()).toBe(a);
    expect((JSON.parse(a) as EstadoJuego).final.estado).toBe('terminada');
  }, 120_000);
});

describe('turno de IA que gana: sin terminar-turno (contrato I)', () => {
  it('con una etapa por comprar y seguirTrasVictoria false, la lista acaba en la compra que gana', () => {
    const e = tableroRivales({ jugadores: 2, victorias: ['ciencia', 'puntuacion'], seguirTrasVictoria: false, personalidades: [null, 'constructora'] });
    ponerCapitales(e);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 3, 4));
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 9, 4));
    const meta = datos.reglasPorTamano.pequeno.etapasHorizonte;
    const c2 = e.ciudades['c2']!; // capital de j1
    c2.especializacion = 'academia';
    c2.etapasHorizonte = meta - 1;
    e.jugadores['j1']!.tecnologiasConocidas.push(reglas.horizonte.tecnologiaRequerida);
    e.jugadores['j1']!.oro = 5000;
    e.jugadores['j1']!.dificultad = 'dificil';
    const t = congelar(hastaTurnoDe(e, 'j1'));
    const d = decidirTurno(motor, t, 'j1');
    const ultima = d.acciones[d.acciones.length - 1]!;
    expect(ultima).toEqual({ tipo: 'comprar-etapa-horizonte', jugador: 'j1', ciudad: 'c2' });
    expect(d.acciones.some((a) => a.tipo === 'terminar-turno')).toBe(false);
    const { estado, rechazos } = aplicarTodas(t, d.acciones);
    expect(rechazos).toEqual([]);
    expect(estado.final).toMatchObject({ estado: 'terminada', ganador: 'j1', via: 'ciencia' });
    // jugarTurno devuelve ese mismo estado; y después ya no hay turno que decidir.
    const j = jugarTurno(motor, t, 'j1');
    expect(j.estado.final.estado).toBe('terminada');
    expect(() => decidirTurno(motor, j.estado, j.estado.jugadorActivo)).toThrow();
  });
});

describe('la IA no mira la niebla 0', () => {
  /**
   * Cambia, en una copia, lo que hay en las casillas que `yo` tiene con niebla 0 en `inicio` y también al
   * final de su turno (`fin`): recurso (otro o ninguno) y vestigio (se pone o se quita). Y la vida de las
   * unidades ajenas que no ve (niebla < 2) ni al empezar ni al terminar. No se tocan terreno, ríos,
   * asentamientos ni posiciones: cambiarían lo que lista el motor (caminos y casillas ocupadas), que la
   * IA sí puede usar ("explorar" hacia un destino de accionesValidas).
   */
  function cambiarLoOculto(inicio: SoloLectura<EstadoJuego>, fin: SoloLectura<EstadoJuego>, yo: IdJugador): { estado: EstadoJuego; cambios: number } {
    const e = copia(inicio);
    const m = e.mundos['origen']!;
    const n0 = inicio.mundos['origen']!.niebla[yo]!;
    const n1 = fin.mundos['origen']!.niebla[yo]!;
    const recursos = Object.keys(datos.recursos).sort();
    let cambios = 0;
    m.casillas.forEach((c, i) => {
      if (n0[i] !== 0 || n1[i] !== 0) return;
      const k = c.recurso === null ? 0 : recursos.indexOf(c.recurso) + 1;
      c.recurso = k < recursos.length ? recursos[k]! : null;
      c.vestigio = c.vestigio === null ? { tipo: 'oro' } : null;
      cambios++;
    });
    for (const u of Object.values(e.unidades)) {
      if (u.dueno === yo) continue;
      const idx = m.casillas.findIndex((c) => c.hex.q === u.posicion.q && c.hex.r === u.posicion.r);
      if (n0[idx]! < 2 && n1[idx]! < 2) {
        u.vida = Math.max(1, Math.floor(u.vida / 3));
        cambios++;
      }
    }
    return { estado: e, cambios };
  }

  it('pequeño y mediano: en turnos de toda la partida, cambiar lo oculto no cambia las acciones', () => {
    const problemas: string[] = [];
    let probados = 0;
    for (const [cfg, cada] of [[configIA(31, 'pequeno', 3, 'dificil'), 3], [configIA(32, 'mediano', 5, 'normal'), 7]] as const) {
      let e: SoloLectura<EstadoJuego> = motor.crearPartida(cfg);
      const tope = topeTurnos(e);
      for (let k = 0; k < tope && e.final.estado !== 'terminada'; k++) {
        const yo = e.jugadorActivo;
        const j = jugarTurno(motor, e, yo);
        if (k % cada === 0) {
          const { estado: oculto, cambios } = cambiarLoOculto(e, j.estado, yo);
          if (cambios > 0) {
            probados++;
            const a = decidirTurno(motor, e, yo).acciones;
            const b = decidirTurno(motor, oculto, yo).acciones;
            if (JSON.stringify(a) !== JSON.stringify(b)) {
              const i = a.findIndex((x, n) => JSON.stringify(x) !== JSON.stringify(b[n]));
              problemas.push(`${cfg.tamano} s${cfg.semilla}, turno ${e.turno} de ${yo} (${cambios} cambios): difiere en la acción ${i}: ${JSON.stringify(a[i])} vs ${JSON.stringify(b[i])}`);
            }
          }
        }
        e = j.estado;
      }
    }
    expect(problemas.slice(0, 5)).toEqual([]);
    expect(probados).toBeGreaterThan(30);
  }, 240_000);
});

describe('cronómetro de la IA en mediano', () => {
  it('partida mediana de 5 IA en Difícil: ningún turno de rival pasa de 2 s (presupuesto 0,5 s; el real se imprime)', () => {
    let e: SoloLectura<EstadoJuego> = motor.crearPartida(configIA(3, 'mediano', 5, 'dificil'));
    const tope = topeTurnos(e);
    const tiempos: number[] = [];
    for (let k = 0; k < tope && e.final.estado !== 'terminada'; k++) {
      const t0 = performance.now(); // reloj solo en la prueba, nunca en el motor ni la IA
      e = jugarTurno(motor, e, e.jugadorActivo).estado;
      tiempos.push(performance.now() - t0);
    }
    const orden = [...tiempos].sort((a, b) => a - b);
    const media = tiempos.reduce((s, x) => s + x, 0) / tiempos.length;
    const p95 = orden[Math.floor(0.95 * (orden.length - 1))]!;
    const max = orden[orden.length - 1]!;
    console.log(`IA mediano (5 IA, Difícil, semilla 3): ${tiempos.length} turnos, media ${media.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, máx ${max.toFixed(1)} ms`);
    expect(e.final.estado).toBe('terminada');
    // Holgado a propósito: con la CPU ocupada (otras pruebas en paralelo) los tiempos suben.
    // La meta de 0,5 s se mide en el informe de balance (sim) y aquí con la mediana.
    expect(max).toBeLessThan(2000);
    expect(orden[Math.floor(orden.length / 2)]!).toBeLessThan(500);
  }, 300_000);
});
