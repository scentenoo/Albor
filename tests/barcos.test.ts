// Barcos, unidades de clase 'naval' (docs/contratos.md → "Barcos", P4-4): se mueven solo por agua, se
// compran en ciudades con puerto (formato 5) y agua libre en su territorio, pelean cuerpo a cuerpo solo contra barcos y,
// si tienen fuerzaDistancia y alcance, disparan a tierra o agua sin capturar nunca.
// Casos armados en un tablero limpio (todo pradera) con un mar pintado a mano al este.
import { describe, expect, it } from 'vitest';
import { distancia, hexesEnRadio } from '../src/engine/hex.ts';
import type { EstadoJuego, Hex, PrevisionCombate, SoloLectura } from '../src/engine/types.ts';
import { jugar } from './utiles/azar.ts';
import {
  aplicar,
  casilla,
  clave,
  configPueblos,
  copia,
  datos,
  eventosDe,
  hexCF,
  motor,
  pintar,
  ponerCiudad,
  ponerUnidad,
  rechazo,
  reglas,
  tableroLimpio,
} from './utiles/partidas.ts';
import { combateEsperado, problemasInvariantes, revisarAtaque } from './utiles/revisar.ts';

const esAgua = (e: SoloLectura<EstadoJuego>, h: Hex) => datos.terrenos[casilla(e, h).terreno]!.esAgua;

/**
 * Tablero de 2 jugadores en guerra. Columnas 9 a 15 son agua (costa). C = (8, 8) es tierra junto al mar;
 * W = (9, 8) y W2 = (10, 8) son agua. j0 y j1 conocen Pesca (barca) y Cascos y Velas (velero armado).
 */
function mar(): { e: EstadoJuego; C: Hex; W: Hex; W2: Hex } {
  const e = tableroLimpio({ jugadores: 2 });
  for (let fila = 0; fila < 16; fila++) for (let col = 9; col < 16; col++) pintar(e, hexCF(e, col, fila), 'costa');
  for (const j of ['j0', 'j1']) e.jugadores[j]!.tecnologiasConocidas.push('pesca', 'cascos-y-velas');
  ponerUnidad(e, 'u90', 'guerrero', 'j1', hexCF(e, 1, 1)); // para que j1 no quede eliminado
  return { e, C: hexCF(e, 8, 8), W: hexCF(e, 9, 8), W2: hexCF(e, 10, 8) };
}

/** Prevé, compara con el oráculo, ataca y revisa (como en combate.test.ts). */
function atacar(e: EstadoJuego, unidad: string, objetivo: Hex) {
  const prev = motor.preverCombate(e, unidad, objetivo);
  expect(prev).toEqual(combateEsperado(e, unidad, objetivo));
  const r = revisarAtaque(e, { tipo: 'atacar', jugador: e.jugadorActivo, unidad, objetivo });
  expect(r.problemas).toEqual([]);
  return { prev: prev as Extract<PrevisionCombate, { posible: true }>, estado: copia(r.estado!) }; // copia: el estado del motor es SoloLectura
}

describe('mover barcos: solo por agua', () => {
  it('accionesValidas lista destinos y todos son agua; a tierra o a una ciudad se rechaza', () => {
    const { e, C, W } = mar();
    ponerUnidad(e, 'u1', 'barca', 'j0', W);
    ponerCiudad(e, 'c1', 'j0', C);
    const destinos = motor.accionesValidas(e, 'j0').flatMap((a) => (a.tipo === 'mover-unidad' && a.unidad === 'u1' ? [a.destino] : []));
    expect(destinos.length).toBeGreaterThan(0);
    expect(destinos.filter((h) => !esAgua(e, h))).toEqual([]);
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: C })).not.toBeNull(); // su propia ciudad
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 7, 8) })).not.toBeNull(); // tierra
    const { estado } = aplicar(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 12, 8) });
    expect(estado.unidades['u1']!.posicion).toEqual(hexCF(e, 12, 8));
    expect(estado.unidades['u1']!.movimientosRestantes).toBe(datos.unidades['barca']!.movimiento - 3);
  });

  it('un barco no cruza tierra para llegar a otro mar; las unidades de tierra no entran al agua', () => {
    const { e, W } = mar();
    pintar(e, hexCF(e, 2, 8), 'costa'); // un charco al oeste, separado del mar por tierra
    ponerUnidad(e, 'u1', 'barca', 'j0', W);
    ponerUnidad(e, 'u2', 'guerrero', 'j0', hexCF(e, 8, 3));
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 2, 8) })).not.toBeNull();
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u2', destino: hexCF(e, 9, 3) })).not.toBeNull();
    const destinosTierra = motor.accionesValidas(e, 'j0').flatMap((a) => (a.tipo === 'mover-unidad' && a.unidad === 'u2' ? [a.destino] : []));
    expect(destinosTierra.filter((h) => esAgua(e, h))).toEqual([]);
  });
});

describe('comprar barcos: puerto (formato 5) y agua libre en el territorio', () => {
  it('va a la primera casilla de hexesEnRadio(centro, radio) que es agua del territorio y sin unidad; llega sin movimiento', () => {
    const { e } = mar();
    const C = hexCF(e, 8, 7); // fila impar: tiene 3 vecinas de agua
    ponerCiudad(e, 'c1', 'j0', C, { edificios: ['puerto'] });
    e.jugadores['j0']!.oro = 500;
    const aguas = hexesEnRadio(C, 1).filter((h) => esAgua(e, h) && casilla(e, h).ciudadDuena === 'c1');
    expect(aguas.length).toBeGreaterThanOrEqual(2);
    ponerUnidad(e, 'u5', 'barca', 'j0', aguas[0]!); // la primera ya está ocupada
    expect(motor.accionesValidas(e, 'j0')).toContainEqual({ tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'barca' });
    const { estado, eventos } = aplicar(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'barca' });
    const nueva = Object.values(estado.unidades).find((u) => u.tipo === 'barca' && u.id !== 'u5')!;
    expect(nueva.posicion).toEqual(aguas[1]);
    expect(nueva.movimientosRestantes).toBe(reglas.unidadCompradaPuedeActuar ? datos.unidades['barca']!.movimiento : 0);
    expect(eventosDe(eventos, 'compra')).toHaveLength(1);
  });

  it('sin agua en el territorio, o con toda el agua ocupada: "La ciudad no tiene agua libre en su territorio."', () => {
    const MOTIVO = 'La ciudad no tiene agua libre en su territorio.';
    const { e } = mar();
    e.jugadores['j0']!.oro = 500;
    // Tierra adentro con un puerto puesto a mano (no se podría comprar ahí): la regla del agua libre.
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 4, 8), { edificios: ['puerto'] });
    expect(rechazo(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'barca' })).toBe(MOTIVO);
    expect(motor.accionesValidas(e, 'j0').some((a) => a.tipo === 'comprar-unidad' && a.tipoUnidad === 'barca')).toBe(false);
    // Ciudad costera con toda su agua ocupada.
    const { e: e2, C } = mar();
    e2.jugadores['j0']!.oro = 500;
    ponerCiudad(e2, 'c1', 'j0', C, { edificios: ['puerto'] });
    hexesEnRadio(C, 1).filter((h) => esAgua(e2, h)).forEach((h, k) => ponerUnidad(e2, `u${20 + k}`, 'barca', 'j0', h));
    expect(rechazo(e2, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'barca' })).toBe(MOTIVO);
    // Una unidad de tierra se sigue comprando en esa misma ciudad.
    expect(rechazo(e2, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' })).toBeNull();
  });
});

describe('combate con barcos', () => {
  it('barco contra barco al lado: cuerpo a cuerpo; si gana, avanza', () => {
    const { e, W, W2 } = mar();
    ponerUnidad(e, 'u1', 'barca', 'j0', W);
    ponerUnidad(e, 'u2', 'barca', 'j1', W2, { vida: 10 });
    const { prev, estado } = atacar(e, 'u1', W2);
    expect(prev).toMatchObject({ aDistancia: false, muereDefensor: true, atacanteAvanza: true });
    expect(estado.unidades['u1']!.posicion).toEqual(W2);
  });

  it('un barco sin disparo no ataca a tierra; una unidad de tierra no ataca cuerpo a cuerpo al agua', () => {
    const { e, C, W } = mar();
    ponerUnidad(e, 'u1', 'barca', 'j0', W);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', C);
    expect(motor.preverCombate(e, 'u1', C)).toMatchObject({ posible: false });
    expect(rechazo(e, { tipo: 'atacar', jugador: 'j0', unidad: 'u1', objetivo: C })).not.toBeNull();
    const { e: e2, C: C2, W: W3 } = mar();
    ponerUnidad(e2, 'u1', 'guerrero', 'j0', C2);
    ponerUnidad(e2, 'u2', 'barca', 'j1', W3);
    expect(motor.preverCombate(e2, 'u1', W3)).toMatchObject({ posible: false });
  });

  it('una unidad a distancia de tierra puede disparar a un barco (previsto = ocurrido)', () => {
    const { e, C, W } = mar();
    ponerUnidad(e, 'u1', 'arquero', 'j0', C);
    ponerUnidad(e, 'u2', 'barca', 'j1', W);
    const { prev } = atacar(e, 'u1', W);
    expect(prev).toMatchObject({ aDistancia: true, danoRecibido: 0, atacanteAvanza: false });
  });

  it('barco con disparo (velero armado): a distancia 1 y 2 contra tierra o agua; a 3 no; nunca avanza', () => {
    const { e, C, W2 } = mar();
    const alcance = datos.unidades['velero-armado']!.alcance!;
    ponerUnidad(e, 'u1', 'velero-armado', 'j0', W2);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', C, { vida: 5 });
    expect(distancia(W2, C)).toBe(2);
    const { prev, estado } = atacar(e, 'u1', C);
    expect(prev).toMatchObject({ aDistancia: true, danoRecibido: 0, atacanteAvanza: false, muereDefensor: true });
    expect(estado.unidades['u1']!.posicion).toEqual(W2);
    // Contra otro barco al lado también dispara (no cuerpo a cuerpo).
    const { e: e2, W: Wa, W2: Wb } = mar();
    ponerUnidad(e2, 'u1', 'velero-armado', 'j0', Wa);
    ponerUnidad(e2, 'u2', 'barca', 'j1', Wb);
    expect(atacar(e2, 'u1', Wb).prev).toMatchObject({ aDistancia: true });
    // Fuera de alcance.
    const lejos = hexCF(e2, 9 + alcance + 1, 8);
    ponerUnidad(e2, 'u3', 'barca', 'j1', lejos);
    expect(distancia(Wa, lejos)).toBe(alcance + 1);
    expect(motor.preverCombate(e2, 'u1', lejos)).toMatchObject({ posible: false });
  });

  it('un barco nunca captura: contra una ciudad la deja en 1 (P-8); con vida 1 ya no puede', () => {
    const { e, C, W } = mar();
    ponerCiudad(e, 'c1', 'j1', C, { vida: 3 });
    ponerUnidad(e, 'u1', 'velero-armado', 'j0', W);
    const { prev, estado } = atacar(e, 'u1', C);
    expect(prev.vidaFinalDefensor).toBe(1);
    expect(estado.ciudades['c1']!.dueno).toBe('j1');
    const e2 = structuredClone(e);
    e2.ciudades['c1']!.vida = 1;
    expect(motor.preverCombate(e2, 'u1', C)).toMatchObject({ posible: false });
  });

  it('accionesValidas lista exactamente los ataques posibles del barco', () => {
    const { e, C, W, W2 } = mar();
    ponerUnidad(e, 'u1', 'velero-armado', 'j0', W);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', C);
    ponerUnidad(e, 'u3', 'barca', 'j1', W2);
    ponerUnidad(e, 'u4', 'barca', 'j1', hexCF(e, 14, 2)); // lejos
    const listados = motor.accionesValidas(e, 'j0').flatMap((a) => (a.tipo === 'atacar' && a.unidad === 'u1' ? [clave(a.objetivo)] : []));
    const m = e.mundos['origen']!;
    const posibles = m.casillas.map((c) => c.hex).filter((h) => motor.preverCombate(e, 'u1', h).posible).map(clave);
    expect(listados.sort()).toEqual(posibles.sort());
    expect(posibles.sort()).toEqual([clave(C), clave(W2)].sort());
  });
});

describe('partida al azar con Avelí (canoa desde el turno 1) y Tarqa en pequeño', () => {
  it('barcos siempre en agua y tierra nunca en agua; invariantes; en cada ataque previsto = ocurrido', () => {
    const inicio = motor.crearPartida({ ...configPueblos(6, 'pequeno', ['aveli', 'tarqa']), victoriasActivas: ['puntuacion'] });
    let navales = 0;
    const { problemas } = jugar(inicio, {
      semilla: 66,
      alPaso: ({ antes, accion, despues, eventos }) => {
        const p = problemasInvariantes(despues);
        navales = Math.max(navales, Object.values(despues.unidades).filter((u) => datos.unidades[u.tipo]!.clase === 'naval').length);
        if (accion.tipo === 'atacar') {
          const prev = motor.preverCombate(antes, accion.unidad, accion.objetivo);
          const ev = eventosDe(eventos, 'combate')[0];
          if (ev === undefined || clave(ev.prevision) !== clave(prev)) p.push(`previsto ${JSON.stringify(prev)} ≠ evento ${JSON.stringify(ev?.prevision)}`);
        }
        return p;
      },
    });
    expect(problemas).toEqual([]);
    expect(navales).toBeGreaterThanOrEqual(1); // la canoa inicial, al menos
  });
});
