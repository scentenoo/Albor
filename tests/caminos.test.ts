// Etapa 4c, formato 5 (docs/contratos.md → "Caminos, puertos y asentamientos"):
// - construir-camino: los 7 rechazos en su orden, el costo fijo y que no gasta compra;
// - movimiento en medios puntos: camino = mitad, el medio punto suelto se pierde, río +1, puente;
//   caminos ajenos también sirven;
// - asentamientos libres: se toman entrando (solo como destino), no se atacan;
// - conexión con la capital (BFS + salto entre puertos), +1 de oro antes de los porcentajes;
// - puerto (agua en el territorio) y barcos (solo con puerto, salvo la canoa inicial de Avelí);
// - accionesValidas ⇔ aplicarAccion con construir-camino, y partidas al azar contra los oráculos.
import { describe, expect, it } from 'vitest';
import * as caminos from '../src/engine/caminos.ts';
import { hexDeIndice, hexesEnRadio, indiceDeHex, vecinos } from '../src/engine/hex.ts';
import { ingresoJugador, rendimientoCiudad, vidaMaxCiudad } from '../src/engine/rendimiento.ts';
import type { Accion, ApiCaminos, DatosJuego, EstadoJuego, Evento, Hex, SoloLectura } from '../src/engine/types.ts';
import { elegirPonderada, jugar, type Politica } from './utiles/azar.ts';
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
  redondear,
  reglas,
  tableroLimpio,
  terminar,
} from './utiles/partidas.ts';
import { alcanceEsperado, conectadasEsperadas, problemasInvariantes } from './utiles/revisar.ts';

// tsc revisa que caminos.ts exporte lo de ApiCaminos con esas firmas (puede exportar más).
const api: ApiCaminos = caminos;

const COSTO = reglas.caminos.costoOro;
const TEC = reglas.caminos.tecnologia;
const lugar = (hex: Hex) => ({ mundo: 'origen', hex });
const construir = (hex: Hex, jugador = 'j0'): Accion => ({ tipo: 'construir-camino', jugador, lugar: lugar(hex) });
const mover = (e: SoloLectura<EstadoJuego>, unidad: string, destino: Hex) =>
  aplicar(e, { tipo: 'mover-unidad', jugador: e.jugadorActivo, unidad, destino });
const tipos = (eventos: readonly Evento[]) => eventos.map((x) => x.tipo);
/** Le da a un jugador una tecnología (sin investigarla): en pruebas armadas a mano. */
const saber = (e: EstadoJuego, ...tecs: string[]) => e.jugadores['j0']!.tecnologiasConocidas.push(...tecs);
/** Hace suya (de la ciudad `ciudad`) una casilla, a mano. */
const adueñar = (e: EstadoJuego, h: Hex, dueno: string, ciudad: string) => Object.assign(casilla(e, h), { dueno, ciudadDuena: ciudad });

// =============================================================================
// caminos.ts: tieneCamino, tienePuerto, capitalDe
// =============================================================================
describe('caminos.ts (ApiCaminos)', () => {
  it('tieneCamino: Casilla.camino o centro de una ciudad de cualquier dueño; false fuera del mapa', () => {
    const e = tableroLimpio({ jugadores: 2 });
    const A = hexCF(e, 3, 3);
    const B = hexCF(e, 10, 10);
    const P = hexCF(e, 6, 6);
    ponerCiudad(e, 'c1', 'j0', A);
    ponerCiudad(e, 'c2', 'j1', B);
    casilla(e, P).camino = true;
    expect(api.tieneCamino(e, lugar(A))).toBe(true);
    expect(api.tieneCamino(e, lugar(B))).toBe(true); // ciudad ajena también
    expect(api.tieneCamino(e, lugar(P))).toBe(true);
    expect(api.tieneCamino(e, lugar(hexCF(e, 7, 6)))).toBe(false);
    expect(api.tieneCamino(e, lugar({ q: 99, r: 0 }))).toBe(false);
    expect(api.tieneCamino(e, { mundo: 'luna', hex: P })).toBe(false);
  });

  it('tienePuerto: algún edificio con puerto: true', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const c = ponerCiudad(e, 'c1', 'j0', hexCF(e, 3, 3), { edificios: ['monumento'] });
    expect(api.tienePuerto(datos, c)).toBe(false);
    c.edificios.push('puerto');
    expect(api.tienePuerto(datos, c)).toBe(true);
  });

  it('capitalDe: la original si es suya; si no, la de menor id NUMÉRICO (c9 antes que c10); null sin ciudades', () => {
    const e = tableroLimpio({ jugadores: 2 });
    expect(api.capitalDe(e, 'j0')).toBeNull();
    ponerCiudad(e, 'c10', 'j0', hexCF(e, 3, 3));
    ponerCiudad(e, 'c9', 'j0', hexCF(e, 10, 10));
    ponerCiudad(e, 'c1', 'j1', hexCF(e, 3, 12), { esCapitalOriginal: true });
    e.jugadores['j0']!.capitalOriginal = 'c1'; // su capital original hoy es de j1
    expect(api.capitalDe(e, 'j0')).toBe('c9');
    e.ciudades['c1']!.dueno = 'j0';
    expect(api.capitalDe(e, 'j0')).toBe('c1');
  });
});

// =============================================================================
// construir-camino
// =============================================================================
describe('construir-camino', () => {
  /** j0 con la ciudad c1 en A = (7, 8), Caminos de Piedra y 100 de oro. P = vecina de A (propia, pradera). */
  function base() {
    const e = tableroLimpio({ jugadores: 2, guerra: false });
    const A = hexCF(e, 7, 8);
    ponerCiudad(e, 'c1', 'j0', A);
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 12, 8));
    saber(e, TEC);
    e.jugadores['j0']!.oro = 100;
    return { e, A, P: vecinos(A)[0]! };
  }
  const M = {
    mapa: 'Esa casilla no está en el mapa.',
    tecnologia: `Hace falta ${datos.tecnologias[TEC]!.nombre} para construir caminos.`,
    territorio: 'Solo puedes construir caminos en tu territorio.',
    agua: 'No se construyen caminos en el agua.',
    ciudad: 'La ciudad ya cuenta como camino.',
    yaHay: 'Esa casilla ya tiene camino.',
    oro: `Te falta oro: el camino cuesta ${COSTO}.`,
  };

  it('los 7 rechazos con su texto exacto', () => {
    const { e, A, P } = base();
    expect(M.tecnologia).toBe('Hace falta Caminos de Piedra para construir caminos.');
    expect(rechazo(e, construir({ q: 99, r: 0 }))).toBe(M.mapa);
    expect(rechazo(e, { tipo: 'construir-camino', jugador: 'j0', lugar: { mundo: 'luna', hex: P } })).toBe(M.mapa);
    const sinTec = copia(e);
    sinTec.jugadores['j0']!.tecnologiasConocidas = sinTec.jugadores['j0']!.tecnologiasConocidas.filter((t) => t !== TEC);
    expect(rechazo(sinTec, construir(P))).toBe(M.tecnologia);
    expect(rechazo(e, construir(hexCF(e, 2, 2)))).toBe(M.territorio); // sin dueño
    expect(rechazo(e, construir(vecinos(hexCF(e, 12, 8))[0]!))).toBe(M.territorio); // de j1
    const agua = copia(e);
    pintar(agua, P, 'costa');
    expect(rechazo(agua, construir(P))).toBe(M.agua);
    expect(rechazo(e, construir(A))).toBe(M.ciudad);
    const ya = copia(e);
    casilla(ya, P).camino = true;
    expect(rechazo(ya, construir(P))).toBe(M.yaHay);
    const pobre = copia(e);
    pobre.jugadores['j0']!.oro = COSTO - 1;
    expect(rechazo(pobre, construir(P))).toBe(M.oro);
  });

  it('orden: cuando fallan varias, el motivo es el de la primera regla que falla', () => {
    const { e, A, P } = base();
    // Sin tecnología, sin oro y además fuera del mapa → 1.
    const todo = copia(e);
    todo.jugadores['j0']!.tecnologiasConocidas = [];
    todo.jugadores['j0']!.oro = 0;
    expect(rechazo(todo, construir({ q: 99, r: 0 }))).toBe(M.mapa);
    // Sin tecnología en casilla ajena, en agua → 2.
    const ajenaAgua = copia(todo);
    pintar(ajenaAgua, hexCF(e, 2, 2), 'costa');
    expect(rechazo(ajenaAgua, construir(hexCF(e, 2, 2)))).toBe(M.tecnologia);
    // Con tecnología: agua sin dueño y sin oro → 3.
    const sinOro = copia(e);
    sinOro.jugadores['j0']!.oro = 0;
    pintar(sinOro, hexCF(e, 2, 2), 'costa');
    expect(rechazo(sinOro, construir(hexCF(e, 2, 2)))).toBe(M.territorio);
    // Agua propia sin oro → 4.
    pintar(sinOro, P, 'costa');
    expect(rechazo(sinOro, construir(P))).toBe(M.agua);
    // Centro de ciudad sin oro (y con camino: true puesto a mano) → 5.
    casilla(sinOro, A).camino = true;
    expect(rechazo(sinOro, construir(A))).toBe(M.ciudad);
    // Ya tiene camino y sin oro → 6.
    const Q = vecinos(A)[1]!;
    casilla(sinOro, Q).camino = true;
    expect(rechazo(sinOro, construir(Q))).toBe(M.yaHay);
  });

  it('efecto: camino = true, −costoOro fijo, sin gastar compra, evento camino-construido en la casilla; sin unidad', () => {
    const { e, P } = base();
    e.ciudades['c1']!.comprasEsteTurno = reglas.comprasPorCiudadPorTurno; // la compra del turno ya se usó
    const { estado, eventos } = aplicar(e, construir(P));
    expect(casilla(estado, P).camino).toBe(true);
    expect(estado.jugadores['j0']!.oro).toBe(100 - COSTO);
    expect(estado.ciudades['c1']!.comprasEsteTurno).toBe(reglas.comprasPorCiudadPorTurno);
    expect(eventos).toEqual([{ tipo: 'camino-construido', costo: COSTO, turno: 1, jugador: 'j0', lugar: lugar(P) }]);
    expect(Object.keys(estado.unidades)).toEqual([]); // no hizo falta ninguna unidad
    // Con justo el costo también.
    const justo = copia(e);
    justo.jugadores['j0']!.oro = COSTO;
    expect(aplicar(justo, construir(P)).estado.jugadores['j0']!.oro).toBe(0);
  });

  it('sin descuentos: con Gremios de Oficio (−10 % edificios) y una Forja (−unidades) sigue costando costoOro', () => {
    const { e, P } = base();
    saber(e, 'gremios-de-oficio');
    Object.assign(e.ciudades['c1']!, { especializacion: 'forja', poblacion: 21, nivel: 7 });
    expect(aplicar(e, construir(P)).estado.jugadores['j0']!.oro).toBe(100 - COSTO);
  });

  it('se puede en montaña, pantano, con mejora y con río (y el camino no se borra si la casilla cambia de dueño)', () => {
    const { e, A } = base();
    const [a, b, c, d] = vecinos(A) as [Hex, Hex, Hex, Hex];
    pintar(e, a, 'montana');
    pintar(e, b, 'pantano');
    casilla(e, c).mejora = 'granja';
    casilla(e, d).rio = true;
    let s: EstadoJuego = e;
    for (const h of [a, b, c, d]) s = aplicar(s, construir(h)).estado;
    for (const h of [a, b, c, d]) expect(casilla(s, h).camino).toBe(true);
    expect(s.jugadores['j0']!.oro).toBe(100 - 4 * COSTO);
  });
});

// =============================================================================
// Movimiento en medios puntos
// =============================================================================
describe('movimiento con caminos y ríos (medios puntos)', () => {
  /** Fila 8 con camino de la columna 5 a la 12 (sin dueño: el movimiento no mira de quién es). */
  function fila() {
    const e = tableroLimpio({ jugadores: 1 });
    for (let col = 5; col <= 12; col++) casilla(e, hexCF(e, col, 8)).camino = true;
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 5, 8)); // movimiento 2 = 4 medios
    return e;
  }
  /** Destinos de mover listados = los del oráculo (por índice). */
  function destinosCalzan(e: SoloLectura<EstadoJuego>, unidad: string) {
    const m = e.mundos['origen']!;
    const listados = motor.accionesValidas(e, e.jugadorActivo).flatMap((a) => (a.tipo === 'mover-unidad' && a.unidad === unidad ? [indiceDeHex(m, a.destino)!] : []));
    expect(listados).toEqual(alcanceEsperado(e, e.unidades[unidad]!).destinos);
  }

  it('por camino cuesta la mitad: un guerrero (2) avanza 4 casillas; la 5.ª no', () => {
    const e = fila();
    destinosCalzan(e, 'u1');
    const { estado, eventos } = mover(e, 'u1', hexCF(e, 9, 8));
    expect(estado.unidades['u1']!.movimientosRestantes).toBe(0);
    expect(eventosDe(eventos, 'unidad-movida')[0]!.camino).toEqual([6, 7, 8, 9].map((c) => hexCF(e, c, 8)));
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 10, 8) })).not.toBeNull();
  });

  it('el medio punto suelto se pierde al terminar cada movimiento: 1 paso + 2 pasos (3), no 4', () => {
    const e = fila();
    const uno = mover(e, 'u1', hexCF(e, 6, 8)).estado; // 4 − 1 = 3 medios → floor(3/2) = 1
    expect(uno.unidades['u1']!.movimientosRestantes).toBe(1);
    expect(rechazo(uno, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 9, 8) })).not.toBeNull();
    const dos = mover(uno, 'u1', hexCF(e, 8, 8)).estado;
    expect(dos.unidades['u1']!.movimientosRestantes).toBe(0);
  });

  it('por camino a una montaña con camino: 3 medios; queda 1 medio y aún da un paso (P-15)', () => {
    const e = fila();
    pintar(e, hexCF(e, 6, 8), 'montana');
    destinosCalzan(e, 'u1');
    expect(mover(e, 'u1', hexCF(e, 6, 8)).estado.unidades['u1']!.movimientosRestantes).toBe(0); // floor(1/2)
    expect(mover(e, 'u1', hexCF(e, 7, 8)).estado.unidades['u1']!.movimientosRestantes).toBe(0);
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 8, 8) })).not.toBeNull();
  });

  it('solo una de las dos con camino: costo normal (2 × c)', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 5, 8);
    const B = hexCF(e, 6, 8);
    casilla(e, B).camino = true; // A sin camino
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    expect(mover(e, 'u1', B).estado.unidades['u1']!.movimientosRestantes).toBe(1);
  });

  describe('ríos y puentes (A = (5, 8) → B = (6, 8), guerrero con 2)', () => {
    function rio(op: { rioA?: boolean; rioB?: boolean; caminoA?: boolean; caminoB?: boolean }) {
      const e = tableroLimpio({ jugadores: 1 });
      const A = hexCF(e, 5, 8);
      const B = hexCF(e, 6, 8);
      Object.assign(casilla(e, A), { rio: op.rioA ?? false, camino: op.caminoA ?? false });
      Object.assign(casilla(e, B), { rio: op.rioB ?? false, camino: op.caminoB ?? false });
      ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
      destinosCalzan(e, 'u1');
      return mover(e, 'u1', B).estado.unidades['u1']!.movimientosRestantes;
    }
    it('sin río: queda 1', () => expect(rio({})).toBe(1));
    it('cruzar un río (entrar desde fuera): +extraRio → 2 × (1 + 1) = 4 medios = todo el turno', () => {
      expect(reglas.movimiento.extraRio).toBe(1);
      expect(rio({ rioB: true })).toBe(0);
    });
    it('seguir el río (A y B con río) no cuesta extra; salir del río tampoco', () => {
      expect(rio({ rioA: true, rioB: true })).toBe(1);
      expect(rio({ rioA: true })).toBe(1);
    });
    it('puente: con camino en B (aunque A no tenga) se anula el extra', () => expect(rio({ rioB: true, caminoB: true })).toBe(1));
    it('por camino a un puente: la mitad (1 medio) → queda floor(3/2) = 1', () => expect(rio({ rioB: true, caminoA: true, caminoB: true })).toBe(1));
    it('camino solo en A: sigue pagando el río', () => expect(rio({ rioB: true, caminoA: true })).toBe(0));
  });

  it('los caminos los usa cualquiera: por territorio de otro jugador también (y la ciudad ajena no se pisa)', () => {
    const e = tableroLimpio({ jugadores: 2, guerra: false });
    ponerCiudad(e, 'c1', 'j1', hexCF(e, 10, 8));
    for (let col = 5; col <= 9; col++) {
      const h = hexCF(e, col, 8);
      casilla(e, h).camino = true;
      adueñar(e, h, 'j1', 'c1');
    }
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 5, 8));
    destinosCalzan(e, 'u1');
    expect(mover(e, 'u1', hexCF(e, 9, 8)).estado.unidades['u1']!.movimientosRestantes).toBe(0);
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 10, 8) })).not.toBeNull();
  });

  it('la ciudad propia cuenta como camino: de la ciudad a un camino vecino cuesta la mitad', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const A = hexCF(e, 5, 8);
    ponerCiudad(e, 'c1', 'j0', A);
    casilla(e, hexCF(e, 6, 8)).camino = true;
    ponerUnidad(e, 'u1', 'explorador', 'j0', A); // 3 = 6 medios
    expect(mover(e, 'u1', hexCF(e, 6, 8)).estado.unidades['u1']!.movimientosRestantes).toBe(2); // 5 medios
  });
});

// =============================================================================
// Asentamientos libres: se toman entrando
// =============================================================================
describe('tomar un asentamiento libre al entrar', () => {
  /** Asentamiento en S = (7, 8); la unidad en la vecina oeste de S. */
  function caso(tipo = 'guerrero') {
    const e = tableroLimpio({ jugadores: 1 });
    const S = hexCF(e, 7, 8);
    casilla(e, S).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2 };
    ponerUnidad(e, 'u1', tipo, 'j0', hexCF(e, 6, 8));
    return { e, S };
  }

  it.each(['guerrero', 'explorador', 'colono', 'arquero'])('%s: queda en la ciudad nueva con 0 de movimiento; ciudad con los campos del contrato', (tipo) => {
    const { e, S } = caso(tipo);
    const id = `c${e.contadores.ciudad}`;
    const { estado, eventos } = mover(e, 'u1', S);
    expect(estado.unidades['u1']).toMatchObject({ posicion: S, movimientosRestantes: 0, haActuado: false });
    expect(estado.ciudades[id]).toEqual({
      id, nombre: 'Ormel', dueno: 'j0', fundador: null, esCapitalOriginal: true, mundo: 'origen', posicion: S,
      poblacion: 2, comida: 0, nivel: 1, radioTerritorio: 1, edificios: [], especializacion: null, etapasHorizonte: 0,
      vida: vidaMaxCiudad(datos, estado.ciudades[id]!), comprasEsteTurno: 0, conectada: false,
    });
    expect(estado.ciudades[id]!.vida).toBe(reglas.vidaCiudadBase); // completa (no la mitad de una captura)
    expect(estado.contadores.ciudad).toBe(e.contadores.ciudad + 1);
    expect(estado.jugadores['j0']!.capitalOriginal).toBe(id);
    expect(casilla(estado, S).asentamiento).toBeNull();
    for (const h of hexesEnRadio(S, 1)) expect(casilla(estado, h)).toMatchObject({ dueno: 'j0', ciudadDuena: id });
    expect(tipos(eventos).slice(0, 2)).toEqual(['unidad-movida', 'asentamiento-sumado']);
    expect(eventosDe(eventos, 'asentamiento-sumado')).toEqual([{ tipo: 'asentamiento-sumado', asentamiento: 'a1', ciudad: id, turno: 1, jugador: 'j0', lugar: lugar(S) }]);
    expect(estado.cronica.hitos.some((h) => h.tipo === 'asentamiento-sumado')).toBe(true);
    expect(problemasInvariantes(estado)).toEqual([]);
  });

  it('aunque le sobre movimiento queda en 0; los vestigios del camino se cobran antes de la toma', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const S = hexCF(e, 8, 8);
    casilla(e, S).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2 };
    casilla(e, hexCF(e, 7, 8)).vestigio = { tipo: 'oro' };
    ponerUnidad(e, 'u1', 'explorador', 'j0', hexCF(e, 6, 8)); // 3: le sobraría 1
    // Pasillo: solo la fila 8 es tierra, para que el camino pase por el vestigio.
    for (let col = 3; col <= 11; col++) for (const f of [7, 9]) pintar(e, hexCF(e, col, f), 'costa');
    const { estado, eventos } = mover(e, 'u1', S);
    expect(estado.unidades['u1']!.movimientosRestantes).toBe(0);
    expect(tipos(eventos).slice(0, 3)).toEqual(['unidad-movida', 'vestigio-encontrado', 'asentamiento-sumado']);
  });

  it('solo como destino: no se pasa por encima (pasillo con el asentamiento en medio)', () => {
    const e = tableroLimpio({ jugadores: 1 });
    for (let col = 3; col <= 11; col++) for (const f of [7, 9]) pintar(e, hexCF(e, col, f), 'costa');
    casilla(e, hexCF(e, 6, 8)).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2 };
    ponerUnidad(e, 'u1', 'explorador', 'j0', hexCF(e, 5, 8));
    const destinos = motor.accionesValidas(e, 'j0').flatMap((a) => (a.tipo === 'mover-unidad' ? [clave(a.destino)] : []));
    expect(destinos).toContain(clave(hexCF(e, 6, 8)));
    expect(destinos).not.toContain(clave(hexCF(e, 7, 8)));
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: hexCF(e, 7, 8) })).not.toBeNull();
  });

  it('un barco no lo toma (es tierra); con capital ya puesta, la ciudad nueva no es capital', () => {
    const e = tableroLimpio({ jugadores: 1 });
    for (let fila = 0; fila < 16; fila++) for (let col = 8; col < 16; col++) pintar(e, hexCF(e, col, fila), 'costa');
    const S = hexCF(e, 7, 8);
    casilla(e, S).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2 };
    ponerUnidad(e, 'u1', 'barca', 'j0', hexCF(e, 8, 8));
    expect(rechazo(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: S })).not.toBeNull();
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 2, 2), { esCapitalOriginal: true });
    e.jugadores['j0']!.capitalOriginal = 'c1';
    ponerUnidad(e, 'u2', 'guerrero', 'j0', hexCF(e, 6, 8));
    const { estado } = mover(e, 'u2', S);
    const nueva = Object.values(estado.ciudades).find((c) => c.id !== 'c1')!;
    expect(nueva.esCapitalOriginal).toBe(false);
    expect(estado.jugadores['j0']!.capitalOriginal).toBe('c1');
  });

  it('el territorio nuevo no quita casillas que ya tenían dueño', () => {
    const { e, S } = caso();
    const otra = vecinos(S)[1]!;
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 2, 2));
    adueñar(e, otra, 'j0', 'c1');
    const { estado } = mover(e, 'u1', S);
    expect(casilla(estado, otra).ciudadDuena).toBe('c1');
  });
});

// =============================================================================
// Conexión con la capital
// =============================================================================
describe('conexión con la capital (ciudadesConectadas y Ciudad.conectada)', () => {
  /**
   * j0: c1 (capital) en (3, 8) y c2 en (9, 8); las casillas (5..7, 8) son de j0 (c1) a mano; Caminos
   * de Piedra y 200 de oro. j1 con un guerrero lejos para no quedar eliminado.
   */
  function dos() {
    const e = tableroLimpio({ jugadores: 2 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 3, 8), { esCapitalOriginal: true });
    e.jugadores['j0']!.capitalOriginal = 'c1';
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 9, 8));
    for (const col of [5, 6, 7]) adueñar(e, hexCF(e, col, 8), 'j0', 'c1');
    ponerUnidad(e, 'u90', 'guerrero', 'j1', hexCF(e, 14, 1));
    saber(e, TEC);
    e.jugadores['j0']!.oro = 200;
    return e;
  }
  const tramo = [4, 5, 6, 7, 8];

  it('al cerrar el último tramo: ciudad-conectada (después de camino-construido), conectada = true; la capital, false', () => {
    let e: EstadoJuego = dos();
    for (const col of tramo.slice(0, -1)) {
      const r = aplicar(e, construir(hexCF(e, col, 8)));
      expect(tipos(r.eventos)).toEqual(['camino-construido']);
      e = r.estado;
    }
    expect(e.ciudades['c2']!.conectada).toBe(false);
    const r = aplicar(e, construir(hexCF(e, 8, 8)));
    expect(tipos(r.eventos)).toEqual(['camino-construido', 'ciudad-conectada']);
    expect(eventosDe(r.eventos, 'ciudad-conectada')[0]).toEqual({ tipo: 'ciudad-conectada', ciudad: 'c2', turno: 1, jugador: 'j0', lugar: lugar(hexCF(e, 9, 8)) });
    expect(r.estado.ciudades['c2']!.conectada).toBe(true);
    expect(r.estado.ciudades['c1']!.conectada).toBe(false);
    expect(api.ciudadesConectadas(datos, r.estado, 'j0')).toEqual(['c2']);
    // Otro camino después: sin eventos de conexión (solo cuando cambia).
    expect(tipos(aplicar(r.estado, construir(hexCF(e, 2, 8))).eventos)).toEqual(['camino-construido']);
  });

  it('+oroPorCiudadConectada en rendimientoCiudad, y el cierre cobra lo que muestra la tarjeta', () => {
    let e: EstadoJuego = dos();
    const antes = rendimientoCiudad(datos, e, 'c2').total.oro;
    for (const col of tramo) e = aplicar(e, construir(hexCF(e, col, 8))).estado;
    expect(rendimientoCiudad(datos, e, 'c2').total.oro).toBe(antes + reglas.caminos.oroPorCiudadConectada);
    expect(rendimientoCiudad(datos, e, 'c1').total.oro).toBe(rendimientoCiudad(datos, dos(), 'c1').total.oro);
    const tarjeta = ingresoJugador(datos, e, 'j0');
    const oro = e.jugadores['j0']!.oro;
    const { estado, eventos } = terminar(e);
    expect(eventosDe(eventos, 'ingresos')[0]!.ingreso).toEqual(tarjeta);
    expect(estado.jugadores['j0']!.oro).toBe(oro + tarjeta.oro);
  });

  it('el +1 va ANTES de los porcentajes (con +50 % de oro: redondear((x + 1) × 1,5))', () => {
    let e: EstadoJuego = dos();
    for (const col of tramo) e = aplicar(e, construir(hexCF(e, col, 8))).estado;
    const d: DatosJuego = structuredClone(datos);
    d.pueblos['plantilla']!.ventaja.efectos = [{ tipo: 'porcentaje-rendimiento', recurso: 'oro', porcentaje: 50 }];
    const suelta = copia(e);
    suelta.ciudades['c2']!.conectada = false;
    const x = rendimientoCiudad(datos, suelta, 'c2').total.oro; // sin porcentaje y sin conexión
    expect(rendimientoCiudad(d, suelta, 'c2').total.oro).toBe(redondear((x * 150) / 100));
    expect(rendimientoCiudad(d, e, 'c2').total.oro).toBe(redondear(((x + 1) * 150) / 100));
  });

  it('un camino en una casilla que no es de X no une (aunque el camino siga ahí)', () => {
    let e: EstadoJuego = dos();
    for (const col of tramo) e = aplicar(e, construir(hexCF(e, col, 8))).estado;
    const otra = copia(e);
    ponerCiudad(otra, 'c50', 'j1', hexCF(otra, 6, 12));
    adueñar(otra, hexCF(otra, 6, 8), 'j1', 'c50');
    const r = aplicar(otra, construir(hexCF(otra, 2, 8)));
    expect(tipos(r.eventos)).toEqual(['camino-construido', 'ciudad-desconectada']);
    expect(r.estado.ciudades['c2']!.conectada).toBe(false);
    expect(casilla(r.estado, hexCF(otra, 6, 8)).camino).toBe(true);
  });

  it('salto por mar: dos ciudades con puerto quedan unidas (sin compartir agua); lo unido por camino al puerto también', () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 3, 8), { esCapitalOriginal: true, edificios: ['puerto'] }); // puerto a mano, sin agua
    e.jugadores['j0']!.capitalOriginal = 'c1';
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 12, 8));
    ponerCiudad(e, 'c3', 'j0', hexCF(e, 9, 8));
    casilla(e, hexCF(e, 10, 8)).camino = true; // de c3
    casilla(e, hexCF(e, 11, 8)).camino = true; // de c2
    pintar(e, hexCF(e, 13, 8), 'costa'); // agua de c2
    saber(e, 'pesca');
    e.jugadores['j0']!.oro = 200;
    expect(api.ciudadesConectadas(datos, e, 'j0')).toEqual([]);
    const { estado, eventos } = aplicar(e, { tipo: 'comprar-edificio', jugador: 'j0', ciudad: 'c2', edificio: 'puerto' });
    // Orden del contrato: los de la acción → conexión → (niebla) → aparición (Pesca aparece al ver la costa pintada).
    expect(tipos(eventos)).toEqual(['compra', 'ciudad-conectada', 'ciudad-conectada', 'tecnologia-aparecida']);
    expect(eventosDe(eventos, 'ciudad-conectada').map((x) => x.ciudad)).toEqual(['c2', 'c3']); // por id
    expect(api.ciudadesConectadas(datos, estado, 'j0')).toEqual(['c2', 'c3']);
    expect(conectadasEsperadas(estado, 'j0')).toEqual(['c2', 'c3']);
  });

  it('capital perdida: pasa a la de menor id NUMÉRICO (c9, no c10) y se recalcula con eventos', () => {
    const e = tableroLimpio({ jugadores: 2 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 3, 3), { esCapitalOriginal: true, vida: 1 });
    e.jugadores['j0']!.capitalOriginal = 'c1';
    ponerCiudad(e, 'c10', 'j0', hexCF(e, 6, 10));
    ponerCiudad(e, 'c9', 'j0', hexCF(e, 10, 10));
    for (const col of [7, 8, 9]) casilla(e, hexCF(e, col, 10)).camino = true;
    adueñar(e, hexCF(e, 8, 10), 'j0', 'c9');
    ponerUnidad(e, 'u1', 'guerrero', 'j1', vecinos(hexCF(e, 3, 3))[0]!);
    const t = terminar(e).estado; // turno de j1 (y el motor ya recalculó: nada unido a c1)
    expect([t.ciudades['c9']!.conectada, t.ciudades['c10']!.conectada]).toEqual([false, false]);
    const { estado, eventos } = aplicar(t, { tipo: 'atacar', jugador: 'j1', unidad: 'u1', objetivo: hexCF(e, 3, 3) });
    expect(estado.ciudades['c1']!.dueno).toBe('j1');
    expect(api.capitalDe(estado, 'j0')).toBe('c9');
    expect(eventosDe(eventos, 'ciudad-conectada').map((x) => [x.jugador, x.ciudad])).toEqual([['j0', 'c10']]);
    expect(estado.ciudades['c10']!.conectada).toBe(true);
    expect(estado.ciudades['c9']!.conectada).toBe(false);
  });

  it('captura de una ciudad conectada: conectada = false SIN evento (cambió de dueño)', () => {
    let e: EstadoJuego = dos();
    for (const col of tramo) e = aplicar(e, construir(hexCF(e, col, 8))).estado;
    e = copia(e);
    e.ciudades['c2']!.vida = 1;
    ponerUnidad(e, 'u91', 'guerrero', 'j1', vecinos(hexCF(e, 9, 8))[0]!);
    const t = terminar(e).estado;
    expect(t.ciudades['c2']!.conectada).toBe(true);
    const { estado, eventos } = aplicar(t, { tipo: 'atacar', jugador: 'j1', unidad: 'u91', objetivo: hexCF(e, 9, 8) });
    expect(estado.ciudades['c2']).toMatchObject({ dueno: 'j1', conectada: false });
    expect(eventos.filter((x) => x.tipo === 'ciudad-conectada' || x.tipo === 'ciudad-desconectada')).toEqual([]);
  });
});

// =============================================================================
// Puertos y barcos
// =============================================================================
describe('puerto y barcos', () => {
  const AGUA = 'Para un puerto la ciudad necesita agua en su territorio.';
  const SIN_PUERTO = 'Hace falta un puerto en esta ciudad para comprar barcos.';
  /** Mar en las columnas 10..15; c1 costera en (9, 8) (de j0), c2 tierra adentro en (3, 8). Pesca, Cascos y Velas, 500 de oro. */
  function costa() {
    const e = tableroLimpio({ jugadores: 1 });
    for (let fila = 0; fila < 16; fila++) for (let col = 10; col < 16; col++) pintar(e, hexCF(e, col, fila), 'costa');
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 9, 8));
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 3, 8));
    saber(e, 'pesca', 'cascos-y-velas');
    e.jugadores['j0']!.oro = 500;
    return e;
  }
  const edificio = (ciudad: string): Accion => ({ tipo: 'comprar-edificio', jugador: 'j0', ciudad, edificio: 'puerto' });
  const barco = (ciudad: string, tipoUnidad = 'barca'): Accion => ({ tipo: 'comprar-unidad', jugador: 'j0', ciudad, tipoUnidad });
  const listada = (e: SoloLectura<EstadoJuego>, a: Accion) => motor.accionesValidas(e, 'j0').some((x) => clave(x) === clave(a));

  it('puerto: en ciudad con agua propia sí (35 de oro); tierra adentro no, con su motivo', () => {
    const e = costa();
    expect(listada(e, edificio('c1'))).toBe(true);
    const { estado } = aplicar(e, edificio('c1'));
    expect(estado.ciudades['c1']!.edificios).toEqual(['puerto']);
    expect(estado.jugadores['j0']!.oro).toBe(500 - 35);
    expect(rechazo(e, edificio('c2'))).toBe(AGUA);
    expect(listada(e, edificio('c2'))).toBe(false);
  });

  it('el agua debe ser de ESA ciudad (ciudadDuena), no de otra vecina', () => {
    const e = costa();
    for (const h of hexesEnRadio(hexCF(e, 9, 8), 1)) if (casilla(e, h).terreno === 'costa') adueñar(e, h, 'j0', 'c2');
    expect(rechazo(e, edificio('c1'))).toBe(AGUA);
  });

  it('el agua se revisa DESPUÉS de las reglas de siempre (tecnología, oro)', () => {
    const sinPesca = costa();
    sinPesca.jugadores['j0']!.tecnologiasConocidas = sinPesca.jugadores['j0']!.tecnologiasConocidas.filter((t) => t !== 'pesca');
    expect(rechazo(sinPesca, edificio('c2'))).not.toBe(AGUA);
    expect(rechazo(sinPesca, edificio('c2'))).not.toBeNull();
    const pobre = costa();
    pobre.jugadores['j0']!.oro = 0;
    expect(rechazo(pobre, edificio('c2'))).not.toBe(AGUA);
    expect(rechazo(pobre, edificio('c2'))).not.toBeNull();
  });

  it('barcos (barca, velero armado, canoa de Avelí): sin puerto no, con el motivo; no listados; con puerto sí', () => {
    const e = costa();
    for (const tipo of ['barca', 'velero-armado']) {
      expect(rechazo(e, barco('c1', tipo)), tipo).toBe(SIN_PUERTO);
      expect(listada(e, barco('c1', tipo)), tipo).toBe(false);
    }
    // La regla del puerto va antes que la del agua libre: tierra adentro también dice "puerto".
    expect(rechazo(e, barco('c2'))).toBe(SIN_PUERTO);
    const conPuerto = aplicar(e, edificio('c1')).estado;
    conPuerto.ciudades['c1']!.comprasEsteTurno = 0; // (el puerto gastó la compra del turno)
    for (const tipo of ['barca', 'velero-armado']) {
      expect(rechazo(conPuerto, barco('c1', tipo)), tipo).toBeNull();
      expect(listada(conPuerto, barco('c1', tipo)), tipo).toBe(true);
    }
    // La canoa de balancín (única de Avelí, naval) también pide puerto.
    const aveli = costa();
    aveli.jugadores['j0']!.pueblo = 'aveli';
    saber(aveli, 'canoas-de-balancin');
    expect(rechazo(aveli, barco('c1', 'canoa-de-balancin'))).toBe(SIN_PUERTO);
    const aveliPuerto = aplicar(aveli, edificio('c1')).estado;
    aveliPuerto.ciudades['c1']!.comprasEsteTurno = 0;
    expect(rechazo(aveliPuerto, barco('c1', 'canoa-de-balancin'))).toBeNull();
  });

  it('la canoa inicial de Avelí no pide puerto (empieza sin ciudades)', () => {
    for (const s of [0, 1, 2, 3, 4]) {
      const e = motor.crearPartida(configPueblos(s, 'pequeno', ['aveli', 'tarqa']));
      expect(Object.values(e.unidades).filter((u) => u.dueno === 'j0' && datos.unidades[u.tipo]!.clase === 'naval').map((u) => u.tipo)).toEqual(['canoa-de-balancin']);
    }
  });
});

// =============================================================================
// accionesValidas ⇔ aplicarAccion con construir-camino, y partidas al azar
// =============================================================================

/** Para todas las casillas del mapa: construir-camino listado ⇔ aceptado; y el orden por índice. */
function problemasConstruir(e: SoloLectura<EstadoJuego>): string[] {
  const p: string[] = [];
  const j = e.jugadorActivo;
  const m = e.mundos['origen']!;
  const listadas = motor.accionesValidas(e, j).flatMap((a) => (a.tipo === 'construir-camino' ? [indiceDeHex(m, a.lugar.hex)!] : []));
  for (let k = 1; k < listadas.length; k++) if (listadas[k - 1]! >= listadas[k]!) p.push(`construir-camino fuera de orden: ${listadas[k - 1]} antes de ${listadas[k]}`);
  const set = new Set(listadas);
  for (let i = 0; i < m.casillas.length; i++) {
    const r = motor.aplicarAccion(e, { tipo: 'construir-camino', jugador: j, lugar: lugar(hexDeIndice(m, i)) });
    if (r.ok !== set.has(i)) p.push(`casilla ${i}: listada=${set.has(i)}, aceptada=${r.ok}${r.ok ? '' : ` (${r.motivo})`}`);
  }
  return p;
}

describe('accionesValidas ⇔ aplicarAccion con construir-camino', () => {
  it('tablero armado: ciudades propias y ajenas, agua, caminos ya puestos, sin y con oro', () => {
    const e = tableroLimpio({ jugadores: 2, guerra: false });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 5, 8), { radioTerritorio: 2 });
    for (const h of hexesEnRadio(hexCF(e, 5, 8), 2)) adueñar(e, h, 'j0', 'c1');
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 10, 8));
    pintar(e, hexCF(e, 6, 8), 'costa');
    pintar(e, hexCF(e, 4, 8), 'montana', { camino: true });
    casilla(e, hexCF(e, 5, 7)).rio = true;
    saber(e, TEC);
    e.jugadores['j0']!.oro = 50;
    const listadas = motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'construir-camino');
    // Radio 2 = 19 casillas, menos el centro, el agua y la que ya tiene camino.
    expect(listadas).toHaveLength(16);
    expect(problemasConstruir(e)).toEqual([]);
    // Después de comprar-mejora y antes de investigar (orden de la unión Accion).
    const tiposEnOrden = motor.accionesValidas(e, 'j0').map((a) => a.tipo);
    const ultimaMejora = tiposEnOrden.lastIndexOf('comprar-mejora');
    expect(ultimaMejora).toBeLessThan(tiposEnOrden.indexOf('construir-camino'));
    expect(tiposEnOrden.lastIndexOf('construir-camino')).toBeLessThan(tiposEnOrden.indexOf('investigar') === -1 ? Infinity : tiposEnOrden.indexOf('investigar'));
    const pobre = copia(e);
    pobre.jugadores['j0']!.oro = COSTO - 1;
    expect(motor.accionesValidas(pobre, 'j0').filter((a) => a.tipo === 'construir-camino')).toEqual([]);
    expect(problemasConstruir(pobre)).toEqual([]);
  });

  /**
   * Partidas al azar con los pueblos reales, con Caminos de Piedra regalado y más oro, y una política
   * que construye caminos y puertos más seguido (para que la conexión cambie muchas veces).
   */
  // Las pruebas de un archivo corren en orden: la última revisa lo que juntaron las partidas.
  const TOTAL = { caminos: 0, conectadas: 0, desconectadas: 0, puertos: 0, tomados: 0, saltos: 0 };
  const PESOS_CAMINOS: Record<string, number> = { 'construir-camino': 0.4, 'comprar-edificio': 3, 'fundar-ciudad': 6, 'mover-unidad': 1 };
  const politicaCaminos: Politica = (_e, validas, azar, enEsteTurno) => {
    const otras = validas.filter((a) => a.tipo !== 'terminar-turno');
    if (otras.length === 0 || enEsteTurno >= 20 || azar() < 0.15) return validas[validas.length - 1]!;
    // Puerto primero si se puede (Avelí lo tiene desde el turno 1).
    const puerto = otras.find((a) => a.tipo === 'comprar-edificio' && a.edificio === 'puerto');
    if (puerto !== undefined && azar() < 0.5) return puerto;
    const total = otras.reduce((s, a) => s + (PESOS_CAMINOS[a.tipo] ?? 1), 0);
    let x = azar() * total;
    for (const a of otras) {
      x -= PESOS_CAMINOS[a.tipo] ?? 1;
      if (x < 0) return a;
    }
    return elegirPonderada(otras, azar);
  };

  it.each([
    [3, 'pequeno', ['aveli', 'tarqa', 'kauri']],
    [8, 'pequeno', ['kauri', 'aveli']],
  ] as const)('semilla %i (%s): conectada = BFS aparte en cada paso; camino ⇔ en cada 15 pasos; oro del camino', (semilla, tamano, pueblos) => {
    const inicio = copia(motor.crearPartida(configPueblos(semilla, tamano, pueblos)));
    for (const j of Object.values(inicio.jugadores)) {
      j.tecnologiasConocidas.push(TEC);
      j.oro = 150;
    }
    const cuenta = TOTAL;
    const { problemas, final } = jugar(inicio, {
      semilla: semilla * 31 + 7,
      politica: politicaCaminos,
      alPaso: ({ antes, accion, despues, eventos, numero }) => {
        const p = problemasInvariantes(despues); // incluye Ciudad.conectada = conectadasEsperadas
        for (const j of despues.ordenJugadores) {
          if (despues.jugadores[j]!.eliminado) continue;
          const motorDice = api.ciudadesConectadas(datos, despues, j);
          const oraculo = conectadasEsperadas(despues, j);
          if (clave(motorDice) !== clave(oraculo)) p.push(`${j}: ciudadesConectadas ${motorDice} ≠ BFS ${oraculo}`);
          // ¿Alguna unida solo por el salto? (para saber que el salto se probó)
          if (oraculo.some((id) => api.tienePuerto(datos, despues.ciudades[id]!))) cuenta.saltos++;
        }
        if (accion.tipo === 'construir-camino') {
          cuenta.caminos++;
          if (despues.jugadores[accion.jugador]!.oro !== antes.jugadores[accion.jugador]!.oro - COSTO) p.push('construir-camino no restó costoOro');
          const compras = (x: SoloLectura<EstadoJuego>) => Object.values(x.ciudades).map((c) => c.comprasEsteTurno).join(',');
          if (compras(antes) !== compras(despues)) p.push('construir-camino gastó una compra');
        }
        if (accion.tipo === 'comprar-edificio' && accion.edificio === 'puerto') cuenta.puertos++;
        if (accion.tipo === 'mover-unidad') {
          const u = antes.unidades[accion.unidad]!;
          const esp = alcanceEsperado(antes, u);
          const i = indiceDeHex(antes.mundos['origen']!, accion.destino)!;
          if (despues.unidades[u.id] !== undefined && despues.unidades[u.id]!.movimientosRestantes !== esp.movimientoFinal[i]) p.push(`${u.id}: movimiento ≠ oráculo`);
        }
        cuenta.conectadas += eventosDe(eventos, 'ciudad-conectada').length;
        cuenta.desconectadas += eventosDe(eventos, 'ciudad-desconectada').length;
        cuenta.tomados += eventosDe(eventos, 'asentamiento-sumado').length;
        if (numero % 15 === 0 && despues.final.estado !== 'terminada') p.push(...problemasConstruir(despues));
        return p;
      },
    });
    expect(problemas).toEqual([]);
    expect(final.final.estado).toBe('terminada');
  }, 120_000);

  it('en esas partidas de verdad hubo caminos, conexiones, puertos y tomas (si no, lo de arriba no probó nada)', () => {
    expect(TOTAL.caminos).toBeGreaterThan(10);
    expect(TOTAL.conectadas).toBeGreaterThan(0);
    expect(TOTAL.puertos).toBeGreaterThan(0);
    expect(TOTAL.tomados).toBeGreaterThan(0);
  });
});
