// Combate determinista (docs/contratos.md → "Combate"): casos armados a mano en un tablero limpio.
// En cada caso se compara preverCombate con la fórmula del contrato escrita aparte (combateEsperado)
// y luego se ataca de verdad para ver que lo previsto es lo que pasa (revisarAtaque).
import { describe, expect, it } from 'vitest';
import { vecinos } from '../src/engine/hex.ts';
import type { EstadoJuego, Hex, PrevisionCombate } from '../src/engine/types.ts';
import { aplicar, casilla, datos, eventosDe, hexCF, motor, pintar, ponerCiudad, ponerUnidad, redondear, reglas, tableroLimpio } from './utiles/partidas.ts';
import { combateEsperado, revisarAtaque } from './utiles/revisar.ts';

const cb = reglas.combate;

/** Tablero de 2 jugadores en guerra; A al centro y B su vecina al este. */
function base(): { e: EstadoJuego; A: Hex; B: Hex } {
  const e = tableroLimpio({ jugadores: 2 });
  const A = hexCF(e, 7, 8);
  const B = vecinos(A)[0]!; // E (+1, 0)
  return { e, A, B };
}

/** Prevé, compara con el oráculo, ataca y revisa. Devuelve previsión y resultado. */
function atacar(e: EstadoJuego, unidad: string, objetivo: Hex) {
  const prev = motor.preverCombate(e, unidad, objetivo);
  expect(prev).toEqual(combateEsperado(e, unidad, objetivo));
  const r = revisarAtaque(e, { tipo: 'atacar', jugador: e.jugadorActivo, unidad, objetivo });
  expect(r.problemas).toEqual([]);
  return { prev: prev as Extract<PrevisionCombate, { posible: true }>, estado: r.estado!, eventos: r.eventos };
}

describe('fórmula y previsto = ocurrido en casos armados', () => {
  it('guerrero contra guerrero en pradera, sanos: fuerzas iguales → danoBase a cada uno', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const { prev, estado } = atacar(e, 'u1', B);
    expect(prev).toMatchObject({ fuerzaAtacante: 12, fuerzaDefensor: 12, danoHecho: cb.danoBase, danoRecibido: cb.danoBase, aDistancia: false, atacanteAvanza: false });
    expect(estado.unidades['u1']!.vida).toBe(100 - cb.danoBase);
    expect(estado.unidades['u2']!.vida).toBe(100 - cb.danoBase);
  });

  it('heridas (P-6): un guerrero con 40 de vida pelea con 12 × (1 − 0,5 × 0,6) = 8,4', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A, { vida: 40 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const { prev } = atacar(e, 'u1', B);
    expect(prev.fuerzaAtacante).toBe(8.4);
    // d = −3,6 → factor = 25 / 28,6; hecho = redondear(30 × 0,874…) = 26; recibido = redondear(30 / 0,874…) = 34.
    expect(prev.danoHecho).toBe(26);
    expect(prev.danoRecibido).toBe(34);
    expect(prev.vidaFinalAtacante).toBe(6);
  });

  it('defensa del terreno (bosque +25 %) y rango del atacante (+10 % por rango)', () => {
    const { e, A, B } = base();
    pintar(e, B, 'bosque');
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A, { rango: 2, experiencia: reglas.experienciaPorRango[2]! });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const { prev } = atacar(e, 'u1', B);
    expect(prev.fuerzaAtacante).toBe(14.4); // 12 × 1,2
    expect(prev.fuerzaDefensor).toBe(15); // 12 × 1,25
  });

  it('los dos llegarían a 0 (P-15): el atacante queda con 1, el defensor muere y el atacante avanza', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A, { vida: 1 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B, { vida: 1 });
    const { prev, estado, eventos } = atacar(e, 'u1', B);
    expect(prev).toMatchObject({ danoHecho: 1, danoRecibido: 0, vidaFinalAtacante: 1, muereAtacante: false, muereDefensor: true, atacanteAvanza: true });
    expect(estado.unidades['u2']).toBeUndefined();
    expect(estado.unidades['u1']!.posicion).toEqual(B);
    expect(eventosDe(eventos, 'unidad-destruida').map((x) => x.unidad)).toEqual(['u2']);
  });

  it('el atacante puede morir; su unidad se borra con evento unidad-destruida', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A, { vida: 10 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const { prev, estado, eventos } = atacar(e, 'u1', B);
    expect(prev.muereAtacante).toBe(true);
    expect(estado.unidades['u1']).toBeUndefined();
    expect(eventosDe(eventos, 'unidad-destruida').map((x) => x.unidad)).toEqual(['u1']);
  });

  it('a distancia (arquero, alcance 2): sin daño recibido y sin avanzar aunque mate', () => {
    const { e, A } = base();
    const C = vecinos(vecinos(A)[0]!)[0]!; // dos al este
    ponerUnidad(e, 'u1', 'arquero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', C, { vida: 5 });
    const { prev, estado } = atacar(e, 'u1', C);
    expect(prev).toMatchObject({ aDistancia: true, danoRecibido: 0, muereDefensor: true, atacanteAvanza: false, fuerzaAtacante: 12 });
    expect(estado.unidades['u1']!.posicion).toEqual(A);
    expect(estado.unidades['u1']!.vida).toBe(100);
  });

  it('el arquero al lado también ataca a distancia; a distancia 3 no puede', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'arquero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    expect(atacar(e, 'u1', B).prev.aDistancia).toBe(true);
    const lejos = tableroLimpio({ jugadores: 2 });
    ponerUnidad(lejos, 'u1', 'arquero', 'j0', hexCF(lejos, 4, 8));
    ponerUnidad(lejos, 'u2', 'guerrero', 'j1', hexCF(lejos, 7, 8));
    expect(motor.preverCombate(lejos, 'u1', hexCF(lejos, 7, 8)).posible).toBe(false);
  });

  it('a distancia contra un asentamiento no captura (P-8): queda en 1; con vida 1 ya no se puede', () => {
    const { e, A } = base();
    const C = vecinos(vecinos(A)[0]!)[0]!;
    casilla(e, C).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 5 };
    ponerUnidad(e, 'u1', 'arquero', 'j0', A);
    const { prev, estado } = atacar(e, 'u1', C);
    expect(prev).toMatchObject({ objetivo: { clase: 'asentamiento', asentamiento: 'a1' }, danoHecho: 4, vidaFinalDefensor: 1, muereDefensor: false });
    expect(casilla(estado, C).asentamiento?.vida).toBe(1);
    // Con vida 1, otro arquero ya no puede.
    const e2 = structuredClone(estado);
    ponerUnidad(e2, 'u3', 'arquero', 'j0', vecinos(C)[0]!);
    expect(motor.preverCombate(e2, 'u3', C)).toMatchObject({ posible: false });
  });

  it('a distancia contra una ciudad tampoco captura', () => {
    const { e, A } = base();
    const C = vecinos(vecinos(A)[0]!)[0]!;
    ponerCiudad(e, 'c1', 'j1', C, { vida: 3 });
    ponerUnidad(e, 'u1', 'arquero', 'j0', A);
    const { prev, estado } = atacar(e, 'u1', C);
    expect(prev.vidaFinalDefensor).toBe(1);
    expect(estado.ciudades['c1']!.dueno).toBe('j1');
  });

  it('cuerpo a cuerpo contra un asentamiento en 0 (P-9): pasa a ser ciudad del atacante, que avanza', () => {
    const { e, A, B } = base();
    casilla(e, B).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 5 };
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { prev, estado, eventos } = atacar(e, 'u1', B);
    expect(prev).toMatchObject({ muereDefensor: true, atacanteAvanza: true, objetivo: { clase: 'asentamiento' } });
    const ciudad = Object.values(estado.ciudades).find((c) => c.posicion.q === B.q && c.posicion.r === B.r)!;
    expect(ciudad).toMatchObject({ dueno: 'j0', fundador: null, nombre: 'Ormel', poblacion: 2, vida: redondear(reglas.vidaCiudadBase * cb.fraccionVidaTrasCaptura) });
    // Primera ciudad de j0 → es su capital original.
    expect(ciudad.esCapitalOriginal).toBe(true);
    expect(estado.jugadores['j0']!.capitalOriginal).toBe(ciudad.id);
    expect(casilla(estado, B)).toMatchObject({ asentamiento: null, dueno: 'j0', ciudadDuena: ciudad.id });
    expect(estado.unidades['u1']!.posicion).toEqual(B);
    expect(eventosDe(eventos, 'asentamiento-sumado')).toHaveLength(1);
    expect(estado.cronica.hitos.some((h) => h.tipo === 'asentamiento-sumado')).toBe(true);
  });

  it('cuerpo a cuerpo contra una ciudad en 0: cambia de dueño con sus casillas, vida a la mitad, avanza', () => {
    const { e, A, B } = base();
    ponerCiudad(e, 'c1', 'j1', B, { vida: 2, poblacion: 3 });
    ponerUnidad(e, 'u9', 'guerrero', 'j1', hexCF(e, 12, 3)); // para que j1 no quede eliminado
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { prev, estado, eventos } = atacar(e, 'u1', B);
    expect(prev).toMatchObject({ objetivo: { clase: 'ciudad', ciudad: 'c1' }, muereDefensor: true, atacanteAvanza: true });
    expect(estado.ciudades['c1']).toMatchObject({ dueno: 'j0', vida: redondear(reglas.vidaCiudadBase * cb.fraccionVidaTrasCaptura) });
    expect(estado.mundos['origen']!.casillas.filter((c) => c.ciudadDuena === 'c1').every((c) => c.dueno === 'j0')).toBe(true);
    expect(eventosDe(eventos, 'ciudad-capturada')).toEqual([expect.objectContaining({ ciudad: 'c1', deJugador: 'j1' })]);
  });

  it('fuerza de la ciudad: base + por población + muralla (defensa-ciudad), con heridas', () => {
    const { e, A, B } = base();
    ponerCiudad(e, 'c1', 'j1', B, { poblacion: 4, edificios: ['muralla'], vida: 100 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { prev } = atacar(e, 'u1', B);
    // (10 + 1×4 + 6) × (1 − 0,5 × 0,5) = 15
    expect(prev.fuerzaDefensor).toBe(15);
  });

  it('una unidad que cae dentro de una ciudad con vida: el atacante no avanza y la ciudad no cambia', () => {
    const { e, A, B } = base();
    ponerCiudad(e, 'c1', 'j1', B);
    ponerUnidad(e, 'u2', 'colono', 'j1', B, { vida: 5 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { prev, estado } = atacar(e, 'u1', B);
    expect(prev).toMatchObject({ objetivo: { clase: 'unidad', unidad: 'u2' }, muereDefensor: true, atacanteAvanza: false });
    expect(estado.unidades['u1']!.posicion).toEqual(A);
    expect(estado.ciudades['c1']!.dueno).toBe('j1');
  });

  it('colono vencido se pierde (P-15) y el atacante avanza a su casilla', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u2', 'colono', 'j1', B, { vida: 20 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { estado } = atacar(e, 'u1', B);
    expect(estado.unidades['u2']).toBeUndefined();
    expect(estado.unidades['u1']!.posicion).toEqual(B);
  });

  it.each(['colono', 'explorador'])('%s puede atacar con su fuerza baja (P-15)', (tipo) => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', tipo, 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const { prev } = atacar(e, 'u1', B);
    expect(prev.fuerzaAtacante).toBe(datos.unidades[tipo]!.fuerza);
    expect(prev.danoRecibido).toBeGreaterThan(prev.danoHecho);
  });

  it('después de atacar (P-9): haActuado, 0 de movimiento, experiencia y subida de rango', () => {
    const { e, A, B } = base();
    // 8 de experiencia + 5 al atacar = 13 ≥ 10 → rango 1.
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A, { experiencia: 8 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B, { experiencia: 7 });
    const { estado, eventos } = atacar(e, 'u1', B);
    expect(estado.unidades['u1']).toMatchObject({ haActuado: true, movimientosRestantes: 0, experiencia: 13, rango: 1 });
    expect(estado.unidades['u2']).toMatchObject({ experiencia: 10, rango: 1 });
    expect(eventosDe(eventos, 'unidad-subio-rango').map((x) => x.unidad).sort()).toEqual(['u1', 'u2']);
    // Ya actuó: no puede mover ni volver a atacar.
    expect(motor.aplicarAccion(estado, { tipo: 'atacar', jugador: 'j0', unidad: 'u1', objetivo: B }).ok).toBe(false);
    expect(motor.accionesValidas(estado, 'j0').filter((a) => 'unidad' in a && a.unidad === 'u1')).toEqual([]);
  });

  it('el evento unidad-subio-rango del que avanza lleva la casilla final', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A, { experiencia: 8 });
    ponerUnidad(e, 'u2', 'colono', 'j1', B, { vida: 5 });
    const { estado, eventos } = atacar(e, 'u1', B);
    expect(estado.unidades['u1']!.posicion).toEqual(B);
    expect(eventosDe(eventos, 'unidad-subio-rango')[0]!.lugar).toEqual({ mundo: 'origen', hex: B });
  });

  it('la previsión no cambia el estado (es una función de solo lectura)', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const antes = JSON.stringify(e);
    motor.preverCombate(e, 'u1', B);
    expect(JSON.stringify(e)).toBe(antes);
  });
});

describe('quién puede atacar y a qué (rechazos)', () => {
  it.each([
    ['en paz', (e: EstadoJuego): void => void (e.diplomacia['j0|j1']!.estado = 'paz')],
    ['casilla no visible (niebla 1)', (e: EstadoJuego): void => void e.mundos['origen']!.niebla['j0']!.fill(1)],
    ['ya actuó', (e: EstadoJuego): void => void (e.unidades['u1']!.haActuado = true)],
    ['sin movimiento', (e: EstadoJuego): void => void (e.unidades['u1']!.movimientosRestantes = 0)],
    ['objetivo en el agua (cuerpo a cuerpo)', (e: EstadoJuego): void => pintar(e, e.unidades['u2']!.posicion, 'costa')],
    ['unidad propia', (e: EstadoJuego): void => void (e.unidades['u2']!.dueno = 'j0')],
  ] as [string, (e: EstadoJuego) => void][])('%s → posible: false y atacar da ok: false', (_n, arma) => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    arma(e);
    expect(motor.preverCombate(e, 'u1', B).posible).toBe(false);
    const r = motor.aplicarAccion(e, { tipo: 'atacar', jugador: 'j0', unidad: 'u1', objetivo: B });
    expect(r.ok).toBe(false);
  });

  it('casilla vacía, lejana o fuera del mapa → no', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    expect(motor.preverCombate(e, 'u1', B).posible).toBe(false);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 10, 8));
    expect(motor.preverCombate(e, 'u1', hexCF(e, 10, 8)).posible).toBe(false);
    expect(motor.preverCombate(e, 'u1', { q: -50, r: 0 }).posible).toBe(false);
  });

  it('un asentamiento libre se puede atacar siempre, aun sin guerra con nadie (1 jugador)', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    const B = vecinos(A)[0]!;
    casilla(e, B).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 100 };
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    expect(atacar(e, 'u1', B).prev.objetivo).toEqual({ clase: 'asentamiento', asentamiento: 'a1' });
  });

  it('preverCombate con una unidad que no es del jugador activo → posible: false', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    expect(motor.preverCombate(e, 'u2', A).posible).toBe(false);
    expect(motor.preverCombate(e, 'u404', A).posible).toBe(false);
  });

  it('accionesValidas lista exactamente los ataques posibles de cada unidad', () => {
    const { e, A, B } = base();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u3', 'arquero', 'j0', hexCF(e, 7, 10));
    ponerUnidad(e, 'u2', 'guerrero', 'j1', B);
    const ataques = motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'atacar');
    expect(ataques).toEqual([
      { tipo: 'atacar', jugador: 'j0', unidad: 'u1', objetivo: B },
      { tipo: 'atacar', jugador: 'j0', unidad: 'u3', objetivo: B },
    ]);
    // Y al aplicar una, sigue el turno (mismo jugador).
    expect(aplicar(e, ataques[0]!).estado.jugadorActivo).toBe('j0');
  });
});

// capitalOriginal (decisión del integrador al cerrar la etapa 3, en contratos.md desde la etapa 4):
// cuenta la ciudad fundada, sumada o de un asentamiento vencido; una ciudad capturada a otro jugador NUNCA.
describe('capitalOriginal: qué ciudad cuenta como la capital con que empezó', () => {
  it('capturar la ciudad de otro jugador no la vuelve capital del que captura (aunque no tenga ninguna)', () => {
    const { e, A, B } = base();
    ponerCiudad(e, 'c1', 'j1', B, { vida: 2, esCapitalOriginal: true });
    e.jugadores['j1']!.capitalOriginal = 'c1';
    ponerUnidad(e, 'u9', 'guerrero', 'j1', hexCF(e, 12, 3));
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    expect(e.jugadores['j0']!.capitalOriginal).toBeNull();
    const { estado } = atacar(e, 'u1', B);
    expect(estado.ciudades['c1']!.dueno).toBe('j0');
    expect(estado.jugadores['j0']!.capitalOriginal).toBeNull();
    // Sigue siendo la capital original de j1 (cuenta para Dominio aunque cambie de dueño).
    expect(estado.ciudades['c1']!.esCapitalOriginal).toBe(true);
    expect(estado.jugadores['j1']!.capitalOriginal).toBe('c1');
    // La primera ciudad que j0 funda después sí es su capital.
    ponerUnidad(estado, 'u5', 'colono', 'j0', hexCF(estado, 2, 12));
    const f = aplicar(estado, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u5' }).estado;
    const nueva = Object.values(f.ciudades).find((c) => c.id !== 'c1')!;
    expect(nueva.esCapitalOriginal).toBe(true);
    expect(f.jugadores['j0']!.capitalOriginal).toBe(nueva.id);
  });

  it('un asentamiento vencido cuando ya hay capital: ciudad nueva, pero no es capital', () => {
    const { e, A, B } = base();
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 2, 12), { esCapitalOriginal: true });
    e.jugadores['j0']!.capitalOriginal = 'c1';
    casilla(e, B).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 5 };
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { estado } = atacar(e, 'u1', B);
    const nueva = Object.values(estado.ciudades).find((c) => c.posicion.q === B.q && c.posicion.r === B.r)!;
    expect(nueva.esCapitalOriginal).toBe(false);
    expect(estado.jugadores['j0']!.capitalOriginal).toBe('c1');
  });
});
