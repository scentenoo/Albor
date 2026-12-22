// Etapa 5 (rendimiento): accionesValidas hace UNA búsqueda de movimiento por unidad (antes, una más
// por cada destino al validarlo). Esta prueba compara la versión nueva contra la anterior
// (`accionesValidasReferencia`, que se dejó en el motor solo para esto): misma lista y mismo orden,
// en partidas al azar con semilla. Y mide el tiempo con ~20 unidades.
import { describe, expect, it } from 'vitest';
import { accionesValidas, accionesValidasReferencia } from '../src/engine/acciones/index.ts';
import { terrenoDe } from '../src/engine/comun.ts';
import type { EstadoJuego } from '../src/engine/types.ts';
import { jugar } from './utiles/azar.ts';
import { configPartida, configPueblos, datos, motor, ponerUnidad } from './utiles/partidas.ts';

/** Juega al azar y compara las dos versiones cada `cada` pasos (y en cada estado con guerra o muchas unidades). */
function compararEnPartida(inicio: EstadoJuego, semilla: number, cada: number): { comparados: number; problemas: string[] } {
  let comparados = 0;
  const { problemas } = jugar(inicio, {
    semilla,
    alPaso: (p) => {
      if (p.numero % cada !== 0) return [];
      comparados++;
      const j = p.antes.jugadorActivo;
      // `validas` es lo que devolvió motor.accionesValidas (la versión nueva) en ese paso.
      const vieja = accionesValidasReferencia(datos, p.antes, j);
      if (JSON.stringify(p.validas) !== JSON.stringify(vieja)) return [`distintas para ${j} (nueva ${p.validas.length}, vieja ${vieja.length})`];
      // Y para un jugador que no tiene el turno, las dos dan [].
      const otro = p.antes.ordenJugadores.find((id) => id !== j);
      if (otro !== undefined && accionesValidas(datos, p.antes, otro).length !== 0) return ['otro jugador con acciones'];
      return [];
    },
  });
  return { comparados, problemas };
}

describe('accionesValidas (una búsqueda por unidad) = versión anterior', () => {
  const casos: [string, () => EstadoJuego, number][] = [
    ['pequeño, 2 jugadores, semilla 11', () => motor.crearPartida(configPartida(11, 'pequeno', 2)), 5],
    ['pequeño, 3 pueblos, semilla 23', () => motor.crearPartida(configPueblos(23, 'pequeno', ['aveli', 'tarqa', 'kauri'])), 7],
    ['mediano, 2 pueblos, semilla 5', () => motor.crearPartida(configPueblos(5, 'mediano', ['kauri', 'aveli'])), 9],
  ];
  for (const [nombre, crear, cada] of casos) {
    it(nombre, () => {
      const { comparados, problemas } = compararEnPartida(crear(), 1000 + cada, cada);
      expect(problemas).toEqual([]);
      expect(comparados).toBeGreaterThan(30);
    }, 30_000); // la versión anterior es lenta a propósito: margen para cuando corren todas las pruebas juntas
  }
});

describe('accionesValidas: tiempo con ~20 unidades', () => {
  it('mediano real con 20 unidades propias: mucho más rápida que la versión anterior', () => {
    const e = motor.crearPartida(configPartida(9, 'mediano', 2));
    const m = e.mundos['origen']!;
    // Todo visible para j0 (así los ataques y destinos no dependen de la niebla de la semilla).
    m.niebla['j0'] = m.casillas.map(() => 2);
    // 20 unidades de j0 repartidas en tierra transitable libre, con varios tipos (movimiento 2 a 4).
    const tipos = ['jinete', 'explorador', 'guerrero', 'arquero', 'lancero'];
    const ocupadas = new Set(Object.values(e.unidades).map((u) => `${u.posicion.q},${u.posicion.r}`));
    for (const c of Object.values(e.ciudades)) ocupadas.add(`${c.posicion.q},${c.posicion.r}`);
    let k = 0;
    for (let i = 0; i < m.casillas.length && k < 20; i += 13) {
      const cas = m.casillas[i]!;
      const t = terrenoDe(datos, cas);
      const clave = `${cas.hex.q},${cas.hex.r}`;
      if (t === null || t.esAgua || !t.transitable || ocupadas.has(clave) || cas.asentamiento !== null) continue;
      ocupadas.add(clave);
      ponerUnidad(e, `u${500 + k}`, tipos[k % tipos.length]!, 'j0', cas.hex);
      k++;
    }
    expect(k).toBe(20);

    const medir = (f: () => unknown): number => {
      const tiempos: number[] = [];
      for (let r = 0; r < 7; r++) {
        const t0 = performance.now();
        f();
        tiempos.push(performance.now() - t0);
      }
      return tiempos.sort((a, b) => a - b)[3]!; // mediana de 7
    };
    const nueva = accionesValidas(datos, e, 'j0');
    expect(nueva).toEqual(accionesValidasReferencia(datos, e, 'j0'));
    expect(nueva.filter((a) => a.tipo === 'mover-unidad').length).toBeGreaterThan(100);
    const msNueva = medir(() => accionesValidas(datos, e, 'j0'));
    const msVieja = medir(() => accionesValidasReferencia(datos, e, 'j0'));
    console.log(`accionesValidas con 20 unidades: nueva ${msNueva.toFixed(1)} ms, anterior ${msVieja.toFixed(1)} ms`);
    // Margen amplio para máquinas lentas: al menos 3 veces más rápida y bajo 50 ms (meta: < 15 ms).
    expect(msNueva * 3).toBeLessThan(msVieja);
    expect(msNueva).toBeLessThan(50);
  }, 30_000);
});
