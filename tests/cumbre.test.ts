// Simulación de cierre de la etapa 4 (docs/plan.md, etapa 4, paso 3): cada pueblo debe poder llegar a
// su cumbre en una partida mediana de 1 jugador y 60 turnos, jugando al azar con semilla (aleatorio.ts)
// así: fundar si se puede; investigar siempre la más barata del camino a la cumbre; el resto al azar
// entre accionesValidas (politicaCumbre en tests/utiles/azar.ts). Informe: docs/balance/etapa4-cumbre.md.
//
// Cada partida tarda ~1,5–2 s. Con `npm test` corre la semilla 0 de cada pueblo (3 partidas). Las 15 del
// cierre (semillas 0–4) corren aparte, en PowerShell:
//   $env:ALBOR_SIM = 'completa'; npm test -- tests/cumbre.test.ts; Remove-Item Env:ALBOR_SIM
// (process.env ≈ os.environ de Python.)
import { describe, expect, it } from 'vitest';
import { jugar, politicaCumbre } from './utiles/azar.ts';
import { configPueblos, datos, motor, PUEBLOS_REALES } from './utiles/partidas.ts';

const COMPLETA = process.env['ALBOR_SIM'] === 'completa';
const SEMILLAS = COMPLETA ? [0, 1, 2, 3, 4] : [0];
const casos = PUEBLOS_REALES.flatMap((pueblo) => SEMILLAS.map((semilla) => ({ pueblo, semilla })));

describe(`cumbre en 60 turnos, mediano, 1 jugador (${COMPLETA ? 'completa: semillas 0–4' : 'rápida: semilla 0'})`, () => {
  it('los pueblos que se simulan son tarqa, aveli y kauri', () => {
    expect([...PUEBLOS_REALES]).toEqual(['aveli', 'kauri', 'tarqa']);
  });

  it.each(casos)('$pueblo, semilla $semilla: llega a su cumbre antes del límite', ({ pueblo, semilla }) => {
    const cumbre = datos.pueblos[pueblo]!.cumbre;
    const inicio = motor.crearPartida({ ...configPueblos(semilla, 'mediano', [pueblo]), victoriasActivas: ['puntuacion'] });
    expect(inicio.limiteTurnos).toBe(60);
    let turnoCumbre: number | null = null;
    const { final, acciones, problemas } = jugar(inicio, {
      semilla: 1000 + semilla, // azar de la prueba (no toca estado.rng)
      politica: politicaCumbre(pueblo),
      alPaso: ({ eventos }) => {
        for (const ev of eventos) if (ev.tipo === 'tecnologia-completada' && ev.tecnologia === cumbre && turnoCumbre === null) turnoCumbre = ev.turno;
      },
    });
    expect(problemas).toEqual([]);
    expect(final.final.estado).toBe('terminada');
    expect(final.turno).toBe(60);
    // Una línea por partida para el informe (sale en la consola de Vitest).
    console.log(`CUMBRE ${pueblo} semilla ${semilla}: turno ${turnoCumbre ?? 'NO'} · ${final.jugadores['j0']!.tecnologiasConocidas.length} tecnologías · ${Object.keys(final.ciudades).length} ciudades · ${acciones.length} acciones`);
    expect(turnoCumbre, `${pueblo} s${semilla} no llegó a ${cumbre}`).not.toBeNull();
    expect(turnoCumbre!).toBeLessThanOrEqual(60);
    expect(final.jugadores['j0']!.tecnologiasConocidas).toContain(cumbre);
    // Determinismo: las mismas acciones desde la misma semilla dan el mismo estado final.
    if (semilla === 0) {
      let e = motor.crearPartida({ ...configPueblos(semilla, 'mediano', [pueblo]), victoriasActivas: ['puntuacion'] });
      for (const a of acciones) {
        const r = motor.aplicarAccion(e, a);
        if (!r.ok) throw new Error(r.motivo);
        e = r.estado;
      }
      expect(e).toEqual(final);
    }
  }, 60_000); // partida de 60 turnos: con la máquina ocupada pasa de los 5 s por defecto
});
