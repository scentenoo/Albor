// Los 5 efectos nuevos de la etapa 4, todos de alcance jugador (docs/contratos.md → "Efectos nuevos"):
// movimiento-terreno, defensa-terreno, movimiento-extra, curacion-extra y puntos. Cada uno se prueba
// con las tecnologías reales de los pueblos que lo usan, y sin ellas para comparar.
import { describe, expect, it } from 'vitest';
import { vecinos } from '../src/engine/hex.ts';
import { crearMotor } from '../src/engine/motor.ts';
import type { DatosJuego, EstadoJuego, Hex } from '../src/engine/types.ts';
import { aplicar, datos, hexCF, motor, pintar, ponerCiudad, ponerUnidad, redondear, reglas, tableroLimpio, terminar } from './utiles/partidas.ts';
import { combateEsperado, revisarAtaque } from './utiles/revisar.ts';

/** j0 de `pueblo` que además conoce `tecnologias`; A = (7, 8) y B su vecina al este pintada de `terreno`. */
function caso(pueblo: string, tecnologias: string[], terreno: string, jugadores: 1 | 2 = 1): { e: EstadoJuego; A: Hex; B: Hex } {
  const e = tableroLimpio({ jugadores });
  e.jugadores['j0']!.pueblo = pueblo;
  e.jugadores['j0']!.tecnologiasConocidas.push(...tecnologias);
  const A = hexCF(e, 7, 8);
  const B = vecinos(A)[0]!;
  pintar(e, B, terreno);
  return { e, A, B };
}

/** Movimiento que le queda a un guerrero (2) tras entrar de A a B. */
function quedaTrasEntrar(pueblo: string, tecnologias: string[], terreno: string, m = motor): number {
  const { e, A, B } = caso(pueblo, tecnologias, terreno);
  ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
  const r = m.aplicarAccion(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: B });
  if (!r.ok) throw new Error(r.motivo);
  return r.estado.unidades['u1']!.movimientosRestantes;
}

const MOV_GUERRERO = datos.unidades['guerrero']!.movimiento;

describe('movimiento-terreno: entrar cuesta min(costoMovimiento, costo); con varios, el menor', () => {
  it('Kauri con Senderos Ocultos: el bosque cuesta 1 (sin la tecnología, su costo normal)', () => {
    const bosque = datos.terrenos['bosque']!.costoMovimiento;
    expect(quedaTrasEntrar('kauri', [], 'bosque')).toBe(Math.max(0, MOV_GUERRERO - bosque));
    expect(quedaTrasEntrar('kauri', ['senderos-ocultos'], 'bosque')).toBe(MOV_GUERRERO - 1);
  });

  it('Tarqa en montaña: Puentes Colgantes (2) y Túneles (1) → paga 1, el menor', () => {
    const montana = datos.terrenos['montana']!.costoMovimiento;
    expect(quedaTrasEntrar('tarqa', [], 'montana')).toBe(Math.max(0, MOV_GUERRERO - montana));
    expect(quedaTrasEntrar('tarqa', ['puentes-colgantes'], 'montana')).toBe(MOV_GUERRERO - 2);
    expect(quedaTrasEntrar('tarqa', ['puentes-colgantes', 'tuneles'], 'montana')).toBe(MOV_GUERRERO - 1);
  });

  it('un costo mayor que el del terreno no lo encarece (min)', () => {
    const d: DatosJuego = structuredClone(datos);
    d.pueblos['plantilla']!.ventaja.efectos = [{ tipo: 'movimiento-terreno', terrenos: ['pradera'], costo: 3 }];
    expect(quedaTrasEntrar('plantilla', [], 'pradera', crearMotor(d))).toBe(MOV_GUERRERO - datos.terrenos['pradera']!.costoMovimiento);
  });
});

describe('defensa-terreno: la unidad que defiende parada ahí, en una sola multiplicación', () => {
  /** j0 (plantilla) ataca desde A a un guerrero de j1 (kauri) parado en B. */
  function ataque(tecnologiasJ1: string[], terreno: string) {
    const e = tableroLimpio({ jugadores: 2 });
    const A = hexCF(e, 7, 8);
    const B = vecinos(A)[0]!;
    pintar(e, B, terreno);
    e.jugadores['j1']!.pueblo = 'kauri';
    e.jugadores['j1']!.tecnologiasConocidas.push(...tecnologiasJ1);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const prev = motor.preverCombate(e, 'u1', B);
    expect(prev).toEqual(combateEsperado(e, 'u1', B));
    expect(revisarAtaque(e, { tipo: 'atacar', jugador: 'j0', unidad: 'u1', objetivo: B }).problemas).toEqual([]);
    return prev;
  }

  it('Guardianes del Bosque (+20 % en bosque y selva): 12 × (100 + 25 + 20) / 100 = 17,4', () => {
    const f = datos.unidades['guerrero']!.fuerza;
    const pct = datos.terrenos['bosque']!.defensa;
    expect(ataque([], 'bosque')).toMatchObject({ fuerzaDefensor: redondear(f * (100 + pct) / 10) / 10 });
    expect(ataque(['guardianes-del-bosque'], 'bosque')).toMatchObject({ fuerzaDefensor: redondear(f * (100 + pct + 20) / 10) / 10 });
    expect(ataque(['guardianes-del-bosque'], 'bosque')).toMatchObject({ fuerzaDefensor: 17.4 });
    // En pradera no cuenta.
    expect(ataque(['guardianes-del-bosque'], 'pradera')).toMatchObject({ fuerzaDefensor: f });
  });

  it('no sube la fuerza del que ataca desde ese terreno', () => {
    const e = tableroLimpio({ jugadores: 2 });
    const A = hexCF(e, 7, 8);
    const B = vecinos(A)[0]!;
    pintar(e, A, 'bosque');
    e.jugadores['j0']!.pueblo = 'kauri';
    e.jugadores['j0']!.tecnologiasConocidas.push('guardianes-del-bosque');
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    expect(motor.preverCombate(e, 'u1', B)).toMatchObject({ fuerzaAtacante: datos.unidades['guerrero']!.fuerza });
  });
});

describe('movimiento-extra: movimiento máximo = movimiento + Σ extra (de su clase o sin clase)', () => {
  /** j0 con una barca (en agua) y un guerrero; Pesca conocida. */
  function puerto(tecnologias: string[], pueblo = 'plantilla') {
    const e = tableroLimpio({ jugadores: 1 });
    for (let fila = 0; fila < 16; fila++) for (let col = 10; col < 16; col++) pintar(e, hexCF(e, col, fila), 'costa');
    e.jugadores['j0']!.pueblo = pueblo;
    e.jugadores['j0']!.tecnologiasConocidas.push('pesca', ...tecnologias);
    ponerUnidad(e, 'u1', 'barca', 'j0', hexCF(e, 12, 8), { movimientosRestantes: 0 });
    ponerUnidad(e, 'u2', 'guerrero', 'j0', hexCF(e, 4, 8), { movimientosRestantes: 0 });
    return e;
  }
  const BARCA = datos.unidades['barca']!.movimiento;

  it('el cierre repone movimiento + extra: Navegación +1 naval; con Astilleros (Avelí) +2; el guerrero no cambia', () => {
    const tras = (t: string[], p?: string) => terminar(puerto(t, p)).estado.unidades;
    expect(tras([])['u1']!.movimientosRestantes).toBe(BARCA);
    expect(tras(['navegacion'])['u1']!.movimientosRestantes).toBe(BARCA + 1);
    expect(tras(['navegacion', 'astilleros'], 'aveli')['u1']!.movimientosRestantes).toBe(BARCA + 2);
    expect(tras(['navegacion', 'astilleros'], 'aveli')['u2']!.movimientosRestantes).toBe(MOV_GUERRERO);
  });

  it('una tecnología con movimiento-extra completada en el paso 3 ya cuenta en el paso 4 del mismo cierre', () => {
    const e = puerto([]);
    e.jugadores['j0']!.tecnologiasAparecidas.push('pesca', 'navegacion');
    e.jugadores['j0']!.investigacionActual = 'navegacion';
    e.jugadores['j0']!.progresoInvestigacion = datos.tecnologias['navegacion']!.costo;
    const { estado } = terminar(e);
    expect(estado.jugadores['j0']!.tecnologiasConocidas).toContain('navegacion');
    expect(estado.unidades['u1']!.movimientosRestantes).toBe(BARCA + 1);
  });

  it('"no se movió" (para curar) = le queda su movimiento máximo con el extra', () => {
    const quieta = puerto(['navegacion']);
    Object.assign(quieta.unidades['u1']!, { vida: 50, movimientosRestantes: BARCA + 1 });
    expect(terminar(quieta).estado.unidades['u1']!.vida).toBe(50 + reglas.curacion.unidad);
    const movida = puerto(['navegacion']);
    Object.assign(movida.unidades['u1']!, { vida: 50, movimientosRestantes: BARCA }); // gastó 1
    expect(terminar(movida).estado.unidades['u1']!.vida).toBe(50);
  });

  it('al comprar: con unidadCompradaPuedeActuar true llega con el máximo (con el extra); con false, con 0', () => {
    const conCiudad = (m = motor) => {
      const e = puerto(['navegacion']);
      ponerCiudad(e, 'c1', 'j0', hexCF(e, 9, 7), { edificios: ['puerto'] }); // formato 5: barcos solo con puerto
      e.jugadores['j0']!.oro = 500;
      const r = m.aplicarAccion(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'barca' });
      if (!r.ok) throw new Error(r.motivo);
      return Object.values(r.estado.unidades).find((u) => u.tipo === 'barca' && u.id !== 'u1')!.movimientosRestantes;
    };
    expect(conCiudad()).toBe(reglas.unidadCompradaPuedeActuar ? BARCA + 1 : 0);
    const d: DatosJuego = structuredClone(datos);
    d.reglas.unidadCompradaPuedeActuar = !reglas.unidadCompradaPuedeActuar;
    expect(conCiudad(crearMotor(d))).toBe(d.reglas.unidadCompradaPuedeActuar ? BARCA + 1 : 0);
  });
});

describe('curacion-extra: si la unidad cura al cerrar, cura además Σ extra (con el mismo tope)', () => {
  function herido(tecnologias: string[], vida: number, extra: Partial<{ movimientosRestantes: number }> = {}) {
    const e = tableroLimpio({ jugadores: 1 });
    e.jugadores['j0']!.pueblo = 'kauri';
    e.jugadores['j0']!.tecnologiasConocidas.push(...tecnologias);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 7, 8), { vida, ...extra });
    return terminar(e).estado.unidades['u1']!.vida;
  }
  const cura = reglas.curacion.unidad; // fuera del territorio

  it('Herbolaria +5; con Remedios +10; sin ellas, lo normal', () => {
    expect(herido([], 50)).toBe(50 + cura);
    expect(herido(['herbolaria'], 50)).toBe(50 + cura + 5);
    expect(herido(['herbolaria', 'remedios'], 50)).toBe(50 + cura + 10);
  });

  it('tope en la vida máxima; si se movió no cura nada (tampoco el extra)', () => {
    expect(herido(['herbolaria'], reglas.vidaUnidad - 3)).toBe(reglas.vidaUnidad);
    expect(herido(['herbolaria'], 50, { movimientosRestantes: 1 })).toBe(50);
  });
});

describe('puntos: la cumbre suma su extra a los puntos del jugador', () => {
  it.each(['tarqa', 'aveli', 'kauri'])('%s: conocer la cumbre suma porTecnologia + el extra del efecto puntos', (pueblo) => {
    const e = tableroLimpio({ jugadores: 1 });
    e.jugadores['j0']!.pueblo = pueblo;
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 7, 8), { poblacion: 3 });
    const antes = motor.puntos(e, 'j0');
    const cumbre = datos.pueblos[pueblo]!.cumbre;
    const extra = (datos.tecnologias[cumbre]!.desbloquea.efectos ?? []).reduce((s, x) => (x.tipo === 'puntos' ? s + x.extra : s), 0);
    expect(extra).toBe(50); // P4-3: propuesta 50
    e.jugadores['j0']!.tecnologiasConocidas.push(cumbre);
    expect(motor.puntos(e, 'j0')).toBe(antes + reglas.puntos.porTecnologia + extra);
  });

  it('el RegistroTurno del cierre usa esos mismos puntos', () => {
    const e = tableroLimpio({ jugadores: 1 });
    e.jugadores['j0']!.pueblo = 'kauri';
    e.jugadores['j0']!.tecnologiasConocidas.push('el-arbol-del-consejo');
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 7, 8));
    const { estado } = aplicar(e, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(estado.cronica.turnos.at(-1)!.porJugador['j0']!.puntos).toBe(motor.puntos(estado, 'j0'));
  });
});
