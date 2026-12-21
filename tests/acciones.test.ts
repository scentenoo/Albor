// Acciones de la etapa 3 en casos armados (docs/contratos.md → "Moverse", "Vestigios", "Fundar",
// "Comprar", "sumar-asentamiento", "Niebla") y rendimiento de casillas y ciudades.
import { describe, expect, it } from 'vitest';
import { distancia, hexDeIndice, hexesEnRadio, igualHex, indiceDeHex, vecinos } from '../src/engine/hex.ts';
import { crearMotor } from '../src/engine/motor.ts';
import * as rendimiento from '../src/engine/rendimiento.ts';
import type { ApiRendimiento, EstadoJuego, Hex, SoloLectura, Unidad } from '../src/engine/types.ts';
import {
  aplicar,
  casilla,
  configPartida,
  datos,
  eventosDe,
  hexCF,
  motor,
  pintar,
  ponerCiudad,
  ponerUnidad,
  rechazo,
  redondear,
  reglas,
  tableroLimpio,
  terminar,
} from './utiles/partidas.ts';
import { problemasNiebla } from './utiles/revisar.ts';

// Contrato de rendimiento.ts comprobado por tsc (puede exportar más cosas; estas deben estar).
const api: ApiRendimiento = rendimiento;

// -----------------------------------------------------------------------------
// Búsqueda de camino del contrato, escrita aparte (oráculo)
// -----------------------------------------------------------------------------

/**
 * Por casilla: mayor movimiento restante con que se llega y de dónde (contrato, "Camino"): se expande
 * la abierta con más restante (empate: menor índice); vecinas en el orden de `vecinos`; solo se
 * reemplaza si se llega con MÁS restante. Entrar cuesta costoMovimiento; restante = max(0, r − costo).
 */
function alcanceEsperado(e: SoloLectura<EstadoJuego>, u: SoloLectura<Unidad>) {
  const m = e.mundos['origen']!;
  const n = m.casillas.length;
  const restante: (number | null)[] = new Array(n).fill(null);
  const padre: (number | null)[] = new Array(n).fill(null);
  const cerrada: boolean[] = new Array(n).fill(false);
  const ajena = (i: number) =>
    Object.values(e.unidades).some((o) => o.id !== u.id && o.dueno !== u.dueno && indiceDeHex(m, o.posicion) === i) ||
    Object.values(e.ciudades).some((c) => c.dueno !== u.dueno && indiceDeHex(m, c.posicion) === i);
  const inicio = indiceDeHex(m, u.posicion)!;
  restante[inicio] = u.movimientosRestantes;
  const abiertas = [inicio];
  while (abiertas.length > 0) {
    abiertas.sort((a, b) => restante[b]! - restante[a]! || a - b);
    const x = abiertas.shift()!;
    cerrada[x] = true;
    if (restante[x]! <= 0) continue;
    for (const h of vecinos(m.casillas[x]!.hex)) {
      const j = indiceDeHex(m, h);
      if (j === null || cerrada[j]) continue;
      const c = m.casillas[j]!;
      const t = datos.terrenos[c.terreno]!;
      if (!t.transitable || t.esAgua || c.asentamiento !== null || ajena(j)) continue;
      const nuevo = Math.max(0, restante[x]! - t.costoMovimiento);
      if (restante[j] === null || nuevo > restante[j]!) {
        if (restante[j] === null) abiertas.push(j);
        restante[j] = nuevo;
        padre[j] = x;
      }
    }
  }
  const propia = (i: number) => Object.values(e.unidades).some((o) => o.id !== u.id && o.dueno === u.dueno && indiceDeHex(m, o.posicion) === i);
  const destinos = restante.flatMap((r, i) => (r !== null && i !== inicio && !propia(i) ? [i] : []));
  const camino = (i: number): Hex[] => {
    const salida: Hex[] = [];
    for (let k: number | null = i; k !== null && padre[k] !== null; k = padre[k]!) salida.unshift(hexDeIndice(m, k));
    return salida;
  };
  return { restante, destinos, camino };
}

/** Destinos de mover que lista accionesValidas para una unidad (índices de casilla). */
function destinosListados(e: SoloLectura<EstadoJuego>, unidad: string): number[] {
  const m = e.mundos['origen']!;
  return motor.accionesValidas(e, e.jugadorActivo).flatMap((a) => (a.tipo === 'mover-unidad' && a.unidad === unidad ? [indiceDeHex(m, a.destino)!] : []));
}

const mover = (e: SoloLectura<EstadoJuego>, unidad: string, destino: Hex) =>
  aplicar(e, { tipo: 'mover-unidad', jugador: e.jugadorActivo, unidad, destino });

describe('mover-unidad', () => {
  it('en pradera (costo 1) un guerrero (2) llega a distancia 2; destinos = búsqueda del contrato', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const esp = alcanceEsperado(e, e.unidades['u1']!);
    const listados = destinosListados(e, 'u1');
    expect(listados).toEqual(esp.destinos);
    expect(listados).toHaveLength(18); // anillos 1 y 2
    const B = hexCF(e, 9, 8);
    const { estado, eventos } = mover(e, 'u1', B);
    expect(estado.unidades['u1']).toMatchObject({ posicion: B, movimientosRestantes: 0 });
    expect(eventosDe(eventos, 'unidad-movida')).toEqual([expect.objectContaining({ unidad: 'u1', camino: esp.camino(indiceDeHex(estado.mundos['origen']!, B)!) })]);
    expect(eventosDe(eventos, 'unidad-movida')[0]!.camino.at(-1)).toEqual(B);
  });

  it('siempre se puede dar un paso si queda movimiento (P-15): entrar a montaña (3) con 2 deja 0', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    const M = vecinos(A)[0]!;
    pintar(e, M, 'montana');
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { estado } = mover(e, 'u1', M);
    expect(estado.unidades['u1']!.movimientosRestantes).toBe(0);
    // Con 1 de movimiento al bosque (2) también se entra.
    const e2 = tableroLimpio({ jugadores: 1 });
    pintar(e2, M, 'bosque');
    ponerUnidad(e2, 'u1', 'guerrero', 'j0', A, { movimientosRestantes: 1 });
    expect(mover(e2, 'u1', M).estado.unidades['u1']!.movimientosRestantes).toBe(0);
  });

  it('una unidad por casilla (P-3): pasa por una propia, no termina ahí; no pasa por ajenas ni asentamientos', () => {
    const e = tableroLimpio({ jugadores: 2, guerra: false });
    // Pasillo: fila 8 de tierra entre columnas 5..9, el resto de alrededor agua.
    for (let col = 3; col <= 11; col++) for (const fila of [7, 9]) pintar(e, hexCF(e, col, fila), 'costa');
    const [c5, c6, c7, c8] = [5, 6, 7, 8].map((c) => hexCF(e, c, 8)) as [Hex, Hex, Hex, Hex];
    ponerUnidad(e, 'u1', 'explorador', 'j0', c5); // movimiento 3
    ponerUnidad(e, 'u2', 'guerrero', 'j0', c6);
    ponerUnidad(e, 'u9', 'guerrero', 'j1', hexCF(e, 15, 15));
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: c6 })).not.toBeNull();
    expect(mover(e, 'u1', c7).estado.unidades['u1']!.posicion).toEqual(c7); // pasa por encima de u2
    // Unidad ajena en c7: no se entra ni se pasa.
    const conAjena = structuredClone(e);
    ponerUnidad(conAjena, 'u3', 'guerrero', 'j1', c7);
    expect(rechazo(conAjena, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: c8 })).not.toBeNull();
    // Asentamiento en c7: igual.
    const conAsent = structuredClone(e);
    casilla(conAsent, c7).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 100 };
    expect(rechazo(conAsent, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: c7 })).not.toBeNull();
    expect(rechazo(conAsent, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: c8 })).not.toBeNull();
    // Ciudad ajena en c7: igual. Ciudad propia vacía: sí se entra.
    const conCiudad = structuredClone(e);
    ponerCiudad(conCiudad, 'c1', 'j1', c7);
    expect(rechazo(conCiudad, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: c7 })).not.toBeNull();
    const propia = structuredClone(e);
    ponerCiudad(propia, 'c1', 'j0', c7);
    expect(rechazo(propia, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: c7 })).toBeNull();
    // Agua: no.
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 5, 7) })).not.toBeNull();
  });

  it('rechazos: misma casilla, sin movimiento, ya actuó, ajena, lejos, fuera del mapa', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const m = (destino: Hex, x: EstadoJuego = e) => rechazo(x, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino });
    expect(m(A)).toBe('La unidad ya está en esa casilla.');
    expect(m(hexCF(e, 11, 8))).not.toBeNull();
    expect(m({ q: 99, r: 0 })).not.toBeNull();
    const sinMov = structuredClone(e);
    sinMov.unidades['u1']!.movimientosRestantes = 0;
    expect(m(hexCF(e, 8, 8), sinMov)).not.toBeNull();
    const actuo = structuredClone(e);
    actuo.unidades['u1']!.haActuado = true;
    expect(m(hexCF(e, 8, 8), actuo)).not.toBeNull();
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u404', destino: hexCF(e, 8, 8) })).not.toBeNull();
  });

  it('en mapas reales, los destinos y caminos coinciden con la búsqueda del contrato (10 semillas)', () => {
    const fallas: string[] = [];
    for (let s = 0; s < 10; s++) {
      const e = motor.crearPartida(configPartida(s, 'pequeno', 1));
      for (const u of Object.values(e.unidades)) {
        const esp = alcanceEsperado(e, u);
        const lista = destinosListados(e, u.id);
        if (JSON.stringify(lista) !== JSON.stringify(esp.destinos)) fallas.push(`semilla ${s} ${u.id}: destinos ${lista} ≠ ${esp.destinos}`);
        for (const i of lista) {
          const r = mover(e, u.id, hexDeIndice(e.mundos['origen']!, i));
          const ev = eventosDe(r.eventos, 'unidad-movida')[0]!;
          if (JSON.stringify(ev.camino) !== JSON.stringify(esp.camino(i))) fallas.push(`semilla ${s} ${u.id} → ${i}: camino`);
          if (r.estado.unidades[u.id]!.movimientosRestantes !== esp.restante[i]) fallas.push(`semilla ${s} ${u.id} → ${i}: restante`);
        }
      }
    }
    expect(fallas).toEqual([]);
  });
});

describe('vestigios', () => {
  /** Pasillo de 3 casillas (resto agua): A → V → B. El vestigio en V queda en el camino. */
  function pasillo(tipo: 'oro' | 'ciencia' | 'unidad') {
    const e = tableroLimpio({ jugadores: 1 });
    for (let col = 3; col <= 11; col++) for (const fila of [7, 9]) pintar(e, hexCF(e, col, fila), 'costa');
    for (const col of [4, 10]) pintar(e, hexCF(e, col, 8), 'costa');
    const [A, V, B] = [5, 6, 7].map((c) => hexCF(e, c, 8)) as [Hex, Hex, Hex];
    casilla(e, V).vestigio = { tipo };
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    return { e, A, V, B };
  }

  it('oro: +premiosVestigio.oro al pasar por encima; la casilla queda sin vestigio', () => {
    const { e, V, B } = pasillo('oro');
    const oro = e.jugadores['j0']!.oro;
    const { estado, eventos } = mover(e, 'u1', B);
    expect(estado.jugadores['j0']!.oro).toBe(oro + reglas.premiosVestigio.oro);
    expect(casilla(estado, V).vestigio).toBeNull();
    // Formato 4: al ver la costa del pasillo aparece Pesca; ese evento va DESPUÉS de los de la acción.
    expect(eventos.map((x) => x.tipo)).toEqual(['unidad-movida', 'vestigio-encontrado', 'tecnologia-aparecida']);
    expect(eventosDe(eventos, 'tecnologia-aparecida')[0]).toMatchObject({ tecnologia: 'pesca', jugador: 'j0' });
    expect(eventosDe(eventos, 'vestigio-encontrado')[0]).toMatchObject({ vestigio: { tipo: 'oro' }, premio: `+${reglas.premiosVestigio.oro} de oro`, lugar: { mundo: 'origen', hex: V } });
  });

  it('ciencia: +premiosVestigio.ciencia a la barra de investigación', () => {
    const { e, B } = pasillo('ciencia');
    const { estado, eventos } = mover(e, 'u1', B);
    expect(estado.jugadores['j0']!.progresoInvestigacion).toBe(reglas.premiosVestigio.ciencia);
    expect(eventosDe(eventos, 'vestigio-encontrado')[0]!.premio).toBe(`+${reglas.premiosVestigio.ciencia} de ciencia`);
  });

  it('unidad: un explorador con 0 de movimiento en la primera casilla libre de hexesEnRadio(vestigio, 2)', () => {
    const { e, V, B } = pasillo('unidad');
    const { estado, eventos } = mover(e, 'u1', B);
    const nuevas = Object.values(estado.unidades).filter((u) => u.id !== 'u1');
    expect(nuevas).toHaveLength(1);
    const x = nuevas[0]!;
    expect(x).toMatchObject({ tipo: reglas.premiosVestigio.unidad, dueno: 'j0', movimientosRestantes: 0, vida: reglas.vidaUnidad });
    // La primera de hexesEnRadio(V, 2) que es tierra llano/colina y sin unidad (u1 ya está en B).
    const esperado = hexesEnRadio(V, 2).find((h) => {
      const i = indiceDeHex(estado.mundos['origen']!, h);
      if (i === null) return false;
      const c = estado.mundos['origen']!.casillas[i]!;
      const t = datos.terrenos[c.terreno]!;
      return !t.esAgua && !igualHex(h, B);
    });
    expect(x.posicion).toEqual(esperado);
    expect(eventosDe(eventos, 'vestigio-encontrado')[0]!.premio).toBe('Un explorador se une');
  });

  it('unidad sin lugar libre en hexesEnRadio(vestigio, 2) → premio de oro', () => {
    // Camino recto de 3 pasos A → P1 → P2 → V; todo lo demás a distancia ≤ 2 de V es agua.
    // P1 y P2 tienen unidades propias (se pasa por encima) y la que se mueve termina en V: no hay lugar.
    const e = tableroLimpio({ jugadores: 1 });
    const [A, P1, P2, V] = [4, 5, 6, 7].map((c) => hexCF(e, c, 8)) as [Hex, Hex, Hex, Hex];
    for (const h of hexesEnRadio(V, 2)) if (![P1, P2, V].some((x) => igualHex(x, h))) pintar(e, h, 'costa');
    casilla(e, V).vestigio = { tipo: 'unidad' };
    ponerUnidad(e, 'u1', 'explorador', 'j0', A); // movimiento 3
    ponerUnidad(e, 'u2', 'guerrero', 'j0', P1);
    ponerUnidad(e, 'u3', 'guerrero', 'j0', P2);
    const oro = e.jugadores['j0']!.oro;
    const { estado, eventos } = mover(e, 'u1', V);
    expect(Object.keys(estado.unidades).sort()).toEqual(['u1', 'u2', 'u3']);
    expect(estado.jugadores['j0']!.oro).toBe(oro + reglas.premiosVestigio.oro);
    expect(eventosDe(eventos, 'vestigio-encontrado')[0]).toMatchObject({ vestigio: { tipo: 'unidad' }, premio: `+${reglas.premiosVestigio.oro} de oro` });
  });

  it('unidad cuyo tipo no existe en los datos → premio de oro', () => {
    const otros = structuredClone(datos);
    otros.reglas.premiosVestigio.unidad = 'no-existe';
    const m2 = crearMotor(otros);
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    const B = vecinos(A)[0]!;
    casilla(e, B).vestigio = { tipo: 'unidad' };
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const r = m2.aplicarAccion(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: B });
    expect(r.ok).toBe(true);
    if (!r.ok) return; // (para que TypeScript sepa que hay estado)
    expect(Object.keys(r.estado.unidades)).toEqual(['u1']);
    expect(r.estado.jugadores['j0']!.oro).toBe(e.jugadores['j0']!.oro + otros.reglas.premiosVestigio.oro);
  });

  it('cualquier unidad recoge vestigios; el destino también cuenta', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    const B = vecinos(A)[0]!;
    casilla(e, B).vestigio = { tipo: 'oro' };
    ponerUnidad(e, 'u1', 'colono', 'j0', A);
    expect(casilla(mover(e, 'u1', B).estado, B).vestigio).toBeNull();
  });
});

describe('niebla al moverse (2 → 1 al dejar de ver)', () => {
  it('lo que ve la unidad pasa a 2; lo que ya no ve pasa de 2 a 1; lo nunca visto queda en 0', () => {
    const e = tableroLimpio({ jugadores: 1, niebla: 0 });
    const A = hexCF(e, 3, 8);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    // Primera acción: sale de A hacia el este.
    const B = hexCF(e, 5, 8);
    const r1 = mover(e, 'u1', B);
    expect(problemasNiebla(e, r1.estado)).toEqual([]);
    const nb1 = r1.estado.mundos['origen']!.niebla['j0']!;
    const m = r1.estado.mundos['origen']!;
    const vision = datos.unidades['guerrero']!.vision;
    nb1.forEach((v, i) => expect(v).toBe(distancia(hexDeIndice(m, i), B) <= vision ? 2 : 0));
    // Siguiente turno se aleja más: lo de antes que ya no ve queda en 1.
    const t = terminar(r1.estado).estado;
    const C = hexCF(e, 7, 8);
    const r2 = mover(t, 'u1', C);
    expect(problemasNiebla(t, r2.estado)).toEqual([]);
    const nb2 = r2.estado.mundos['origen']!.niebla['j0']!;
    nb2.forEach((v, i) => {
      const h = hexDeIndice(m, i);
      const esperado = distancia(h, C) <= vision ? 2 : distancia(h, B) <= vision ? 1 : 0;
      expect(v, `casilla ${i}`).toBe(esperado);
    });
  });

  it('en una partida real, lo visto solo por radioVisionInicial pasa a 1 en la primera acción si nadie lo ve', () => {
    for (const s of [0, 1, 2, 3, 4]) {
      const e = motor.crearPartida(configPartida(s, 'pequeno', 1));
      const r = terminar(e);
      expect(problemasNiebla(e, r.estado), `semilla ${s}`).toEqual([]);
    }
  });

  it('vistaExtra del terreno suma visión (colinas +1)', () => {
    const e = tableroLimpio({ jugadores: 1, niebla: 0 });
    const A = hexCF(e, 6, 8);
    const H = vecinos(A)[0]!;
    pintar(e, H, 'colinas');
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const r = mover(e, 'u1', H);
    expect(problemasNiebla(e, r.estado)).toEqual([]);
    const m = r.estado.mundos['origen']!;
    const radio = datos.unidades['guerrero']!.vision + (datos.terrenos['colinas']!.vistaExtra ?? 0);
    expect(r.estado.mundos['origen']!.niebla['j0']!.filter((v) => v === 2)).toHaveLength(hexesEnRadio(H, radio).filter((h) => indiceDeHex(m, h) !== null).length);
  });
});

describe('fundar-ciudad (P-10)', () => {
  it('colono en pradera: ciudad c{contador} con los campos del contrato; el colono desaparece', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    ponerUnidad(e, 'u1', 'colono', 'j0', A);
    const { estado, eventos } = aplicar(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' });
    const id = `c${e.contadores.ciudad}`;
    expect(estado.contadores.ciudad).toBe(e.contadores.ciudad + 1);
    expect(estado.unidades['u1']).toBeUndefined();
    const nombre = datos.pueblos['plantilla']!.nombresCiudades[0]!;
    expect(estado.ciudades[id]).toEqual({
      id, nombre, dueno: 'j0', fundador: 'j0', esCapitalOriginal: true, mundo: 'origen', posicion: A,
      poblacion: reglas.poblacionInicialCiudad, comida: 0, nivel: 1, radioTerritorio: 1, edificios: [],
      especializacion: null, etapasHorizonte: 0, vida: reglas.vidaCiudadBase, comprasEsteTurno: 0,
    });
    expect(estado.jugadores['j0']!.capitalOriginal).toBe(id);
    for (const h of hexesEnRadio(A, 1)) expect(casilla(estado, h)).toMatchObject({ dueno: 'j0', ciudadDuena: id });
    expect(eventosDe(eventos, 'ciudad-fundada')).toEqual([expect.objectContaining({ ciudad: id })]);
    expect(estado.cronica.hitos.map((h) => h.tipo)).toContain('ciudad-fundada');
  });

  it('la segunda ciudad usa el segundo nombre y no es capital', () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerUnidad(e, 'u1', 'colono', 'j0', hexCF(e, 3, 8));
    ponerUnidad(e, 'u2', 'colono', 'j0', hexCF(e, 10, 8));
    const a = aplicar(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' }).estado;
    const b = aplicar(a, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u2' }).estado;
    const segunda = Object.values(b.ciudades).find((c) => c.posicion.q === hexCF(e, 10, 8).q && c.posicion.r === 8)!;
    expect(segunda.nombre).toBe(datos.pueblos['plantilla']!.nombresCiudades[1]);
    expect(segunda.esCapitalOriginal).toBe(false);
  });

  it('en montaña sí (decisión de Samir); en agua no', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    pintar(e, A, 'montana');
    ponerUnidad(e, 'u1', 'colono', 'j0', A);
    expect(rechazo(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).toBeNull();
    pintar(e, A, 'costa');
    expect(rechazo(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).not.toBeNull();
    pintar(e, A, 'colinas');
    expect(rechazo(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).toBeNull();
  });

  it('distancia ≥ distanciaMinimaCiudades a toda ciudad y asentamiento libre', () => {
    const d = reglas.distanciaMinimaCiudades;
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    ponerUnidad(e, 'u1', 'colono', 'j0', A);
    const cerca = structuredClone(e);
    ponerCiudad(cerca, 'c1', 'j0', hexCF(e, 7 + d - 1, 8));
    expect(rechazo(cerca, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).not.toBeNull();
    const justo = structuredClone(e);
    ponerCiudad(justo, 'c1', 'j0', hexCF(e, 7 + d, 8));
    expect(rechazo(justo, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).toBeNull();
    const asent = structuredClone(e);
    casilla(asent, hexCF(e, 7 + d - 1, 8)).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 100 };
    expect(rechazo(asent, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).not.toBeNull();
  });

  it('territorio: toma solo casillas sin dueño y sin asentamiento; en casilla de otro jugador no se funda', () => {
    const e = tableroLimpio({ jugadores: 2, guerra: false });
    const A = hexCF(e, 7, 8);
    const [E, NE] = vecinos(A) as [Hex, Hex];
    ponerCiudad(e, 'c1', 'j1', hexCF(e, 11, 8)); // radio 1: no llega
    Object.assign(casilla(e, E), { dueno: 'j1', ciudadDuena: 'c1' });
    // (Fuera del radio de c1 a propósito: solo importa que tenga dueño.)
    ponerUnidad(e, 'u1', 'colono', 'j0', A);
    const { estado } = aplicar(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' });
    expect(casilla(estado, E).dueno).toBe('j1');
    expect(casilla(estado, NE).dueno).toBe('j0');
    const ajena = structuredClone(e);
    ajena.unidades['u1']!.posicion = E;
    expect(rechazo(ajena, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).not.toBeNull();
  });

  it('rechazos: unidad sin puedeFundar, colono sin movimiento, colono ajeno', () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 3, 3));
    ponerUnidad(e, 'u2', 'colono', 'j0', hexCF(e, 10, 10), { movimientosRestantes: 0 });
    expect(rechazo(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' })).not.toBeNull();
    expect(rechazo(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u2' })).not.toBeNull();
  });
});

describe('compras y su límite', () => {
  function conCiudad(oro = 500) {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 7, 8);
    ponerCiudad(e, 'c1', 'j0', A);
    e.jugadores['j0']!.oro = oro;
    return { e, A };
  }

  it('unidad: resta el oro, cuenta la compra, aparece en el centro sin movimiento (P-4) y no se mueve ese turno', () => {
    const { e, A } = conCiudad();
    const costo = api.costoCompra(datos, e, 'j0', 'c1', 'unidad', 'guerrero')!;
    expect(costo).toBe(datos.unidades['guerrero']!.costoOro);
    const { estado, eventos } = aplicar(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' });
    expect(estado.jugadores['j0']!.oro).toBe(500 - costo);
    expect(estado.ciudades['c1']!.comprasEsteTurno).toBe(1);
    const u = Object.values(estado.unidades)[0]!;
    expect(u).toMatchObject({ tipo: 'guerrero', posicion: A, movimientosRestantes: 0, dueno: 'j0', experiencia: 0 });
    expect(eventosDe(eventos, 'compra')).toEqual([expect.objectContaining({ que: 'unidad', id: 'guerrero', costo })]);
    expect(motor.accionesValidas(estado, 'j0').filter((a) => a.tipo === 'mover-unidad')).toEqual([]);
    // Al cerrar el turno ya tiene movimiento y la ciudad puede volver a comprar.
    const t = terminar(estado).estado;
    expect(t.unidades[u.id]!.movimientosRestantes).toBe(datos.unidades['guerrero']!.movimiento);
    expect(t.ciudades['c1']!.comprasEsteTurno).toBe(0);
  });

  it('límite: una compra por ciudad y turno (unidad o edificio); otra ciudad sí puede', () => {
    const { e } = conCiudad();
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 2, 2));
    const s = aplicar(e, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c1', edificio: 'monumento' }).estado;
    expect(rechazo(s, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' })).not.toBeNull();
    expect(rechazo(s, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c1', edificio: 'monumento' })).not.toBeNull();
    expect(rechazo(s, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c2', tipoUnidad: 'guerrero' })).toBeNull();
  });

  it('mejoras no cuentan como compra (P-5): se compran con la compra del turno ya hecha y no la gastan', () => {
    const { e, A } = conCiudad();
    const P = vecinos(A)[0]!;
    const s = aplicar(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' }).estado;
    const { estado, eventos } = aplicar(s, { tipo: 'comprar-mejora', jugador: 'j0', lugar: { mundo: 'origen', hex: P }, mejora: 'granja' });
    expect(estado.ciudades['c1']!.comprasEsteTurno).toBe(1);
    expect(casilla(estado, P).mejora).toBe('granja');
    expect(estado.jugadores['j0']!.oro).toBe(s.jugadores['j0']!.oro - datos.mejoras['granja']!.costoOro);
    expect(eventosDe(eventos, 'compra')[0]).toMatchObject({ que: 'mejora', id: 'granja' });
    // Dos mejoras en el mismo turno también.
    const P2 = vecinos(A)[1]!;
    expect(rechazo(estado, { tipo: 'comprar-mejora', jugador: 'j0', lugar: { mundo: 'origen', hex: P2 }, mejora: 'granja' })).toBeNull();
  });

  it('mejora: no en el centro, no repetida, terreno válido, solo en casilla propia', () => {
    const { e, A } = conCiudad();
    const mej = (hex: Hex, mejora = 'granja', x: EstadoJuego = e) => rechazo(x, { tipo: 'comprar-mejora', jugador: 'j0', lugar: { mundo: 'origen', hex }, mejora });
    expect(mej(A)).not.toBeNull();
    expect(mej(vecinos(A)[0]!, 'mina')).not.toBeNull(); // mina no va en pradera
    expect(mej(hexCF(e, 2, 2))).not.toBeNull(); // sin dueño
    const con = aplicar(e, { tipo: 'comprar-mejora', jugador: 'j0', lugar: { mundo: 'origen', hex: vecinos(A)[0]! }, mejora: 'granja' }).estado;
    expect(mej(vecinos(A)[0]!, 'pastizal', con)).not.toBeNull();
  });

  it('requisitos: arquero y granero piden su tecnología; edificio repetido no; oro insuficiente no', () => {
    const { e } = conCiudad();
    expect(rechazo(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'arquero' })).not.toBeNull();
    expect(rechazo(e, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c1', edificio: 'granero' })).not.toBeNull();
    const sabe = structuredClone(e);
    sabe.jugadores['j0']!.tecnologiasConocidas.push('vigias-y-cercos', 'surcos-y-semillas');
    expect(rechazo(sabe, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'arquero' })).toBeNull();
    expect(rechazo(sabe, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c1', edificio: 'granero' })).toBeNull();
    const conMonumento = structuredClone(e);
    conMonumento.ciudades['c1']!.edificios = ['monumento'];
    expect(rechazo(conMonumento, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c1', edificio: 'monumento' })).not.toBeNull();
    const pobre = conCiudad(datos.unidades['guerrero']!.costoOro - 1).e;
    expect(rechazo(pobre, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' })).not.toBeNull();
    expect(rechazo(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'dragon' })).not.toBeNull();
  });

  it('con el centro ocupado la unidad va a la primera casilla libre del territorio; sin lugar → rechazo', () => {
    const { e, A } = conCiudad();
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    const { estado } = aplicar(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'explorador' });
    const primera = hexesEnRadio(A, 1).find((h) => !igualHex(h, A))!;
    expect(Object.values(estado.unidades).find((u) => u.tipo === 'explorador')!.posicion).toEqual(primera);
    const lleno = structuredClone(e);
    hexesEnRadio(A, 1).forEach((h, k) => {
      if (!igualHex(h, A)) ponerUnidad(lleno, `u${k + 10}`, 'guerrero', 'j0', h);
    });
    expect(rechazo(lleno, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'explorador' })).not.toBeNull();
  });

  it('el edificio se agrega al final de edificios y su rendimiento entra al total de la ciudad', () => {
    const { e } = conCiudad();
    const antes = api.rendimientoCiudad(datos, e, 'c1').total.cultura;
    const { estado } = aplicar(e, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c1', edificio: 'monumento' });
    expect(estado.ciudades['c1']!.edificios).toEqual(['monumento']);
    expect(api.rendimientoCiudad(datos, estado, 'c1').total.cultura).toBe(antes + (datos.edificios['monumento']!.rendimiento?.cultura ?? 0));
  });
});

describe('sumar-asentamiento (P-11)', () => {
  function caso() {
    const e = tableroLimpio({ jugadores: 1 });
    const S = hexCF(e, 7, 8);
    casilla(e, S).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 100 };
    ponerUnidad(e, 'u1', 'explorador', 'j0', vecinos(S)[0]!);
    return { e, S };
  }
  const sumar = (S: Hex, via: 'cultura' | 'oro') => ({ tipo: 'sumar-asentamiento', jugador: 'j0', lugar: { mundo: 'origen', hex: S }, via }) as const;

  it('con cultura: se vuelve ciudad (fundador null, nombre y población del asentamiento) y es la capital', () => {
    const { e, S } = caso();
    e.jugadores['j0']!.cultura = reglas.costoSumarAsentamiento.cultura + 3;
    const { estado, eventos } = aplicar(e, sumar(S, 'cultura'));
    expect(estado.jugadores['j0']!.cultura).toBe(3);
    const c = Object.values(estado.ciudades)[0]!;
    expect(c).toMatchObject({ dueno: 'j0', fundador: null, nombre: 'Ormel', poblacion: 2, nivel: 1, radioTerritorio: 1, vida: reglas.vidaCiudadBase, esCapitalOriginal: true });
    expect(casilla(estado, S)).toMatchObject({ asentamiento: null, dueno: 'j0', ciudadDuena: c.id });
    expect(eventosDe(eventos, 'asentamiento-sumado')).toEqual([expect.objectContaining({ asentamiento: 'a1', ciudad: c.id })]);
    expect(estado.cronica.hitos.some((h) => h.tipo === 'asentamiento-sumado')).toBe(true);
  });

  it('con oro; sin alcanzar no; sin unidad cerca no; sin verlo (niebla ≠ 2) no', () => {
    const { e, S } = caso();
    e.jugadores['j0']!.oro = reglas.costoSumarAsentamiento.oro;
    expect(aplicar(e, sumar(S, 'oro')).estado.jugadores['j0']!.oro).toBe(0);
    e.jugadores['j0']!.oro = reglas.costoSumarAsentamiento.oro - 1;
    expect(rechazo(e, sumar(S, 'oro'))).not.toBeNull();
    e.jugadores['j0']!.oro = 1000;
    const lejos = structuredClone(e);
    lejos.unidades['u1']!.posicion = hexCF(e, 7 + reglas.distanciaSumarAsentamiento + 1, 8);
    expect(rechazo(lejos, sumar(S, 'oro'))).not.toBeNull();
    const ciego = structuredClone(e);
    ciego.mundos['origen']!.niebla['j0']![indiceDeHex(ciego.mundos['origen']!, S)!] = 1;
    expect(rechazo(ciego, sumar(S, 'oro'))).not.toBeNull();
  });
});

describe('rendimiento (ApiRendimiento)', () => {
  const vacia = () => tableroLimpio({ jugadores: 1 });

  it('río suma reglas.rendimientoRio (+1 comida) en rendimientoCasilla, también sin dueño', () => {
    const e = vacia();
    const c = casilla(e, hexCF(e, 7, 8));
    const sin = api.rendimientoCasilla(datos, c);
    c.rio = true;
    expect(api.rendimientoCasilla(datos, c)).toEqual({ ...sin, comida: sin.comida + (reglas.rendimientoRio.comida ?? 0) });
    expect(api.rendimientoCasilla(datos, c, null)).toEqual(api.rendimientoCasilla(datos, c));
    expect(reglas.rendimientoRio.comida).toBe(1);
  });

  it('recurso solo con su mejora; la mejora suma lo suyo', () => {
    const e = vacia();
    const c = casilla(e, hexCF(e, 7, 8)); // pradera: 2 de comida
    c.recurso = 'trigo';
    expect(api.rendimientoCasilla(datos, c)).toEqual({ comida: 2, oro: 0, ciencia: 0, cultura: 0 });
    c.mejora = 'granja';
    const t = datos.recursos['trigo']!.rendimiento.comida! + datos.mejoras['granja']!.rendimiento.comida!;
    expect(api.rendimientoCasilla(datos, c)).toEqual({ comida: 2 + t, oro: 0, ciencia: 0, cultura: 0 });
    c.mejora = 'pastizal'; // otra mejora: el trigo no rinde, el pastizal sí
    expect(api.rendimientoCasilla(datos, c).comida).toBe(2 + datos.mejoras['pastizal']!.rendimiento.comida!);
  });

  it('casillas trabajadas (P-1): centro primero; mayor suma, luego mayor comida, luego orden de hexesEnRadio', () => {
    const e = vacia();
    const A = hexCF(e, 7, 8);
    ponerCiudad(e, 'c1', 'j0', A, { poblacion: 3 });
    const anillo = hexesEnRadio(A, 1).slice(1); // las 6 vecinas en el orden del contrato
    // pradera = 2 (2 comida); bosque = 2 (1+1); colinas = 2 (1+1); desierto = 1; con río pradera = 3.
    pintar(e, anillo[0]!, 'desierto');
    pintar(e, anillo[1]!, 'bosque');
    pintar(e, anillo[2]!, 'pradera', { rio: true });
    pintar(e, anillo[3]!, 'colinas');
    pintar(e, anillo[4]!, 'pradera');
    pintar(e, anillo[5]!, 'pradera');
    const r = api.rendimientoCiudad(datos, e, 'c1');
    // 3 = pradera con río; luego suma 2: praderas (más comida) antes que bosque/colinas; empate → orden.
    expect(r.casillasTrabajadas).toEqual([A, anillo[2], anillo[4], anillo[5]]);
  });

  it('total = casillas + base + población × porHabitante + edificios + efectos, con porcentajes y redondeo', () => {
    const e = vacia();
    const A = hexCF(e, 7, 8);
    ponerCiudad(e, 'c1', 'j0', A, { poblacion: 2, edificios: ['monumento'] });
    const r = api.rendimientoCiudad(datos, e, 'c1');
    const casillas = r.casillasTrabajadas.map((h) => api.rendimientoCasilla(datos, casilla(e, h)));
    for (const k of ['comida', 'oro', 'ciencia', 'cultura'] as const) {
      const esperado = casillas.reduce((s, x) => s + x[k], 0) + (reglas.rendimientoCiudadBase[k] ?? 0) + 2 * (reglas.rendimientoPorHabitante[k] ?? 0) + (datos.edificios['monumento']!.rendimiento?.[k] ?? 0);
      expect(r.total[k], k).toBe(esperado);
    }
    expect(r.casillasTrabajadas).toHaveLength(3);
    // comidaFaltante y turnosParaCrecer (techo, ≥ 1).
    const umbral = reglas.comidaParaCrecer.base + reglas.comidaParaCrecer.porPoblacion * 2;
    expect(r.comidaFaltante).toBe(umbral);
    expect(r.turnosParaCrecer).toBe(Math.max(1, Math.ceil(umbral / r.total.comida)));
  });

  it('turnosParaCrecer: null sin comida; 1 si ya sobra; ingresoJugador = suma de ciudades', () => {
    const e = vacia();
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 7, 8), { poblacion: 1, comida: 10_000 });
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 2, 2), { poblacion: 1 });
    expect(api.rendimientoCiudad(datos, e, 'c1')).toMatchObject({ comidaFaltante: 0, turnosParaCrecer: 1 });
    const a = api.rendimientoCiudad(datos, e, 'c1').total;
    const b = api.rendimientoCiudad(datos, e, 'c2').total;
    expect(api.ingresoJugador(datos, e, 'j0')).toEqual({ comida: a.comida + b.comida, oro: a.oro + b.oro, ciencia: a.ciencia + b.ciencia, cultura: a.cultura + b.cultura });
    // Todo desierto sin comida y sin comida base → null.
    const sinComida = structuredClone(datos);
    sinComida.reglas.rendimientoCiudadBase = { oro: 1 };
    for (const h of hexesEnRadio(hexCF(e, 7, 8), 1)) pintar(e, h, 'desierto');
    expect(api.rendimientoCiudad(sinComida, e, 'c1').turnosParaCrecer).toBeNull();
    expect(() => api.rendimientoCiudad(datos, e, 'c404')).toThrow(Error);
  });

  it('costoCompra: descuentos de ciudad (forja) redondeados; null si el id no existe; vidaMaxCiudad', () => {
    const e = vacia();
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 7, 8), { poblacion: reglas.poblacionPorNivel[7]!, especializacion: 'forja' });
    // Forja nivel 3 y 7: −15 % y −15 % = −30 %.
    expect(api.costoCompra(datos, e, 'j0', 'c1', 'unidad', 'colono')).toBe(redondear((datos.unidades['colono']!.costoOro * 70) / 100));
    expect(api.costoCompra(datos, e, 'j0', 'c1', 'edificio', 'monumento')).toBe(datos.edificios['monumento']!.costoOro);
    expect(api.costoCompra(datos, e, 'j0', 'c1', 'unidad', 'dragon')).toBeNull();
    expect(api.vidaMaxCiudad(datos, e.ciudades['c1']!)).toBe(reglas.vidaCiudadBase);
    expect(api.efectosDeCiudad(datos, e.ciudades['c1']!)).toEqual(datos.especializaciones['forja']!.niveles.flatMap((n) => n.efectos));
    expect(api.efectosDeJugador(datos, e.jugadores['j0']!)).toEqual([]); // plantilla sin ventaja; el Fogón no trae efectos
  });
});
