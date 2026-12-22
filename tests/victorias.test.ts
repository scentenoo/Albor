// Victorias del formato 6 (docs/contratos.md → "Rivales y victorias", "Victorias", P5-8, P5-9, P5-11):
// Dominio (2, 3 y 4 jugadores, rival sin capital, recaptura), Ciencia (etapas, perder la Academia y los 6
// rechazos de la etapa en orden), Puntuación al límite, "cerca de ganar" una vez por vía con el umbral
// exacto en enteros, medallas tras 'ganada', seguirTrasVictoria false y fin si caen todos los humanos.
import { describe, expect, it } from 'vitest';
import * as victorias from '../src/engine/victorias.ts';
import { hexesEnRadio, indiceDeHex } from '../src/engine/hex.ts';
import type { Accion, ApiVictorias, DatosJuego, EstadoJuego, Evento, IdJugador, ViaVictoriaMVP } from '../src/engine/types.ts';
import { aplicar, datos, eventosDe, hexCF, motor, ponerCiudad, ponerUnidad, rechazo, reglas } from './utiles/partidas.ts';
import { hastaTurnoDe, ponerCapitales, ponerRelacion, tableroRivales } from './utiles/rivales.ts';
import { crearMotor } from '../src/engine/motor.ts';

const api: ApiVictorias = victorias; // forma de la Api comprobada por tsc

const h = reglas.horizonte;
const TEC = h.tecnologiaRequerida;
const META = { pequeno: datos.reglasPorTamano.pequeno.etapasHorizonte, mediano: datos.reglasPorTamano.mediano.etapasHorizonte };
const tipos = (ev: readonly Evento[]) => ev.map((x) => x.tipo);
/** Costo de la etapa k en pequeño (lista propia del tamaño si la hay; si no, la general). */
const costoP = (k: number): number => victorias.costoEtapaHorizonte(datos, 'pequeno', k)!;

/**
 * Pone, al lado de la capital c{k+1} del jugador `de`, un guerrero de `atacante` listo para tomarla
 * (ciudad con vida 2: el cuerpo a cuerpo la deja en 0 y entra). Guerra entre los dos. Devuelve la acción.
 */
function prepararCaptura(e: EstadoJuego, atacante: IdJugador, ciudad: string, unidad: string): Accion {
  const c = e.ciudades[ciudad]!;
  c.vida = 2;
  const pos = { q: c.posicion.q - 1, r: c.posicion.r }; // vecino al oeste (axial)
  ponerUnidad(e, unidad, 'guerrero', atacante, pos);
  // La niebla se recalcula al aplicar cada acción; una unidad puesta a mano en un estado ya jugado aún no
  // "ve". Se marca lo que vería (radio = su visión) como lo dejaría el motor tras moverse ahí.
  const m = e.mundos['origen']!;
  for (const x of hexesEnRadio(pos, datos.unidades['guerrero']!.vision)) {
    const i = indiceDeHex(m, x);
    if (i !== null) m.niebla[atacante]![i] = 2;
  }
  ponerRelacion(e, atacante, c.dueno, 'guerra');
  return { tipo: 'atacar', jugador: atacante, unidad, objetivo: c.posicion };
}

/** Una unidad de cada jugador lejos de todo, para que nadie quede eliminado al perder la capital. */
function resguardos(e: EstadoJuego): void {
  e.ordenJugadores.forEach((id, k) => ponerUnidad(e, `u${50 + k}`, 'explorador', id, hexCF(e, 1 + 2 * k, 8)));
}

describe('ApiVictorias: capitalesControladas y etapasHorizonteDe', () => {
  it('cuenta las ciudades con esCapitalOriginal y las etapas de las ciudades que hoy son suyas', () => {
    const e = tableroRivales({ jugadores: 3 });
    ponerCapitales(e);
    ponerCiudad(e, 'c9', 'j0', hexCF(e, 8, 8), { etapasHorizonte: 1 });
    e.ciudades['c1']!.etapasHorizonte = 1;
    e.ciudades['c2']!.dueno = 'j0';
    expect(api.capitalesControladas(e, 'j0')).toEqual({ controla: 2, total: 3 });
    expect(api.capitalesControladas(e, 'j1')).toEqual({ controla: 0, total: 3 });
    expect(api.etapasHorizonteDe(e, 'j0')).toBe(2);
    expect(api.etapasHorizonteDe(e, 'j1')).toBe(0);
  });
});

describe('Dominio', () => {
  it('2 jugadores: tomar la otra capital gana (ganada con seguir, evento victoria, progreso 1)', () => {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    resguardos(e);
    const r = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1'));
    expect(r.estado.final).toEqual({ estado: 'ganada', ganador: 'j0', via: 'dominio', turno: 1 });
    expect(r.estado.victorias).toEqual([{ jugador: 'j0', via: 'dominio', turno: 1 }]);
    expect(eventosDe(r.eventos, 'victoria')).toEqual([{ tipo: 'victoria', turno: 1, jugador: 'j0', lugar: null, victoria: { jugador: 'j0', via: 'dominio', turno: 1 } }]);
    expect(motor.progresoVictorias(r.estado)['j0']!.dominio).toEqual({ fraccion: 1, detalle: '2 de 2 capitales', cerca: true });
    // Orden: los de la acción (captura) antes que la victoria; con la partida ya ganada no sale cerca-de-ganar (I, etapa 6).
    const t = tipos(r.eventos);
    expect(t.indexOf('ciudad-capturada')).toBeLessThan(t.indexOf('victoria'));
    expect(t).not.toContain('cerca-de-ganar');
  });

  it('3 jugadores: con 2 de 3 no gana (ni está cerca: 200 < 225); con las 3, sí', () => {
    const e = tableroRivales({ jugadores: 3 });
    ponerCapitales(e);
    resguardos(e);
    const r1 = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1'));
    expect(r1.estado.final.estado).toBe('en-curso');
    expect(motor.progresoVictorias(r1.estado)['j0']!.dominio).toEqual({ fraccion: 2 / 3, detalle: '2 de 3 capitales', cerca: false });
    expect(eventosDe(r1.eventos, 'cerca-de-ganar')).toEqual([]);
    const e2 = structuredClone(r1.estado);
    const r2 = aplicar(e2, prepararCaptura(e2, 'j0', 'c3', 'u2'));
    expect(r2.estado.final).toEqual({ estado: 'ganada', ganador: 'j0', via: 'dominio', turno: 1 });
  });

  it('4 jugadores: 3 de 4 = 75 % exacto → cerca (300 ≥ 300) una sola vez; 2 de 4 no', () => {
    const e = tableroRivales({ jugadores: 4 });
    ponerCapitales(e);
    resguardos(e);
    let s = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1')).estado;
    expect(motor.progresoVictorias(s)['j0']!.dominio!.cerca).toBe(false);
    s = structuredClone(s);
    const r = aplicar(s, prepararCaptura(s, 'j0', 'c3', 'u2'));
    expect(r.estado.final.estado).toBe('en-curso');
    expect(eventosDe(r.eventos, 'cerca-de-ganar')).toEqual([
      { tipo: 'cerca-de-ganar', turno: 1, jugador: 'j0', lugar: null, quien: 'j0', via: 'dominio', progreso: { fraccion: 0.75, detalle: '3 de 4 capitales', cerca: true } },
    ]);
    expect(r.estado.jugadores['j0']!.cercaDeGanar).toEqual(['dominio']);
    // Otra acción con lo mismo: no se repite.
    const r2 = aplicar(r.estado, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(eventosDe(r2.eventos, 'cerca-de-ganar')).toEqual([]);
  });

  it('un rival vivo sin capital impide ganar; al quedar eliminado, gana', () => {
    const e = tableroRivales({ jugadores: 3 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 2, 3), { esCapitalOriginal: true, poblacion: 2 });
    e.jugadores['j0']!.capitalOriginal = 'c1';
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 8, 3), { esCapitalOriginal: true, poblacion: 2 });
    e.jugadores['j1']!.capitalOriginal = 'c2';
    ponerUnidad(e, 'u51', 'explorador', 'j1', hexCF(e, 13, 13));
    // j2 no fundó: solo un colono, con un guerrero de j0 al lado.
    const colono = hexCF(e, 8, 10);
    ponerUnidad(e, 'u60', 'colono', 'j2', colono, { vida: 1 });
    ponerUnidad(e, 'u61', 'guerrero', 'j0', { q: colono.q - 1, r: colono.r });
    ponerRelacion(e, 'j0', 'j2', 'guerra');
    const r1 = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1'));
    expect(api.capitalesControladas(r1.estado, 'j0')).toEqual({ controla: 2, total: 2 });
    expect(r1.estado.final.estado).toBe('en-curso');
    expect(eventosDe(r1.eventos, 'victoria')).toEqual([]);
    // Ganar Dominio exige que todos los vivos tengan capital: al eliminar a j2, gana.
    const s = hastaTurnoDe(r1.estado, 'j0', true);
    const r2 = aplicar(s, { tipo: 'atacar', jugador: 'j0', unidad: 'u61', objetivo: colono });
    expect(r2.estado.jugadores['j2']!.eliminado).toBe(true);
    expect(r2.estado.final).toMatchObject({ estado: 'ganada', ganador: 'j0', via: 'dominio' });
  });

  it('una capital capturada sigue siendo capital original; recapturarla la devuelve a la cuenta del dueño', () => {
    const e = tableroRivales({ jugadores: 3 });
    ponerCapitales(e);
    resguardos(e);
    const r1 = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1'));
    expect(r1.estado.ciudades['c2']).toMatchObject({ dueno: 'j0', esCapitalOriginal: true });
    // j1 la recupera en su turno. El guerrero de j0 que entró se saca (si no, el ataque le pega a él).
    const s = hastaTurnoDe(r1.estado, 'j1');
    delete s.unidades['u1'];
    const r2 = aplicar(s, prepararCaptura(s, 'j1', 'c2', 'u9'));
    expect(r2.estado.ciudades['c2']!.dueno).toBe('j1');
    expect(api.capitalesControladas(r2.estado, 'j1')).toEqual({ controla: 1, total: 3 });
    expect(api.capitalesControladas(r2.estado, 'j0')).toEqual({ controla: 1, total: 3 });
  });

  it('con menos de 2 capitales: progreso 0, "Aún sin rivales con capital", nunca gana', () => {
    const e = tableroRivales({ jugadores: 2 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 2, 3), { esCapitalOriginal: true });
    e.jugadores['j0']!.capitalOriginal = 'c1';
    ponerUnidad(e, 'u2', 'colono', 'j1', hexCF(e, 12, 12));
    const r = aplicar(e, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(motor.progresoVictorias(r.estado)['j0']!.dominio).toEqual({ fraccion: 0, detalle: 'Aún sin rivales con capital', cerca: false });
    expect(r.estado.final.estado).toBe('en-curso');
  });
});

describe('Ciencia: comprar-etapa-horizonte', () => {
  /** j0 con una Academia (c1) que puede comprar: conoce la tecnología y tiene oro de sobra. Pequeño (meta 2). */
  function academia(tamano: 'pequeno' | 'mediano' = 'pequeno'): EstadoJuego {
    const e = tableroRivales({ jugadores: 2, tamano });
    ponerCapitales(e);
    e.ciudades['c1']!.especializacion = 'academia';
    e.jugadores['j0']!.tecnologiasConocidas.push(TEC);
    e.jugadores['j0']!.oro = 5000;
    return e;
  }
  const comprar = (ciudad = 'c1', jugador = 'j0'): Accion => ({ tipo: 'comprar-etapa-horizonte', jugador, ciudad });

  it('los 6 rechazos en el orden del contrato (se arregla uno a la vez), y "Esa ciudad no existe." antes', () => {
    const e = academia();
    const c = e.ciudades['c1']!;
    const j = e.jugadores['j0']!;
    // Todo mal a la vez.
    j.tecnologiasConocidas = j.tecnologiasConocidas.filter((t) => t !== TEC);
    c.especializacion = null;
    c.etapasHorizonte = META.pequeno;
    c.comprasEsteTurno = 1;
    j.oro = 0;
    expect(rechazo(e, comprar('c77'))).toBe('Esa ciudad no existe.');
    const motivos: string[] = [];
    motivos.push(rechazo(e, comprar('c2'))!); // 1. ciudad ajena
    motivos.push(rechazo(e, comprar())!); // 2. sin la tecnología
    j.tecnologiasConocidas.push(TEC);
    motivos.push(rechazo(e, comprar())!); // 3. no es Academia
    c.especializacion = 'forja';
    motivos.push(rechazo(e, comprar())!); // 3 también con Forja
    c.especializacion = 'academia';
    motivos.push(rechazo(e, comprar())!); // 4. ya completo
    c.etapasHorizonte = 0;
    motivos.push(rechazo(e, comprar())!); // 5. ya compró
    c.comprasEsteTurno = 0;
    motivos.push(rechazo(e, comprar())!); // 6. falta oro
    j.oro = costoP(0);
    expect(motivos).toEqual([
      'Esa ciudad no es tuya.',
      `Hace falta ${datos.tecnologias[TEC]!.nombre}.`,
      'Solo en una Academia.',
      'Solo en una Academia.',
      'El Proyecto Horizonte ya está completo.',
      'Esta ciudad ya compró este turno.',
      `Te falta oro: la etapa cuesta ${costoP(0)}.`,
    ]);
    expect(rechazo(e, comprar())).toBeNull(); // con el oro justo, sí
  });

  it('efecto: etapa +1, oro − costo de la etapa siguiente del jugador, compra +1, evento compra; accionesValidas la lista', () => {
    const e = academia();
    expect(motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'comprar-etapa-horizonte')).toEqual([comprar()]);
    const r = aplicar(e, comprar());
    expect(r.estado.ciudades['c1']).toMatchObject({ etapasHorizonte: 1, comprasEsteTurno: 1 });
    expect(r.estado.jugadores['j0']!.oro).toBe(5000 - costoP(0));
    expect(eventosDe(r.eventos, 'compra')).toEqual([
      { tipo: 'compra', turno: 1, jugador: 'j0', lugar: { mundo: 'origen', hex: e.ciudades['c1']!.posicion }, que: 'etapa-horizonte', id: 'c1', costo: costoP(0) },
    ]);
    // Contrato (I): cerca = le falta a lo sumo una etapa → 1 de 2 en pequeño ya está cerca.
    expect(motor.progresoVictorias(r.estado)['j0']!.ciencia).toEqual({ fraccion: 1 / META.pequeno, detalle: `1 de ${META.pequeno} etapas`, cerca: true });
  });

  it('el costo sigue las etapas del jugador sumando todas sus ciudades (otra Academia paga la 2.ª)', () => {
    const e = academia();
    e.ciudades['c1']!.etapasHorizonte = 1;
    ponerCiudad(e, 'c5', 'j0', hexCF(e, 5, 10), { especializacion: 'academia' });
    const r = aplicar(e, comprar('c5'));
    expect(eventosDe(r.eventos, 'compra')[0]!.costo).toBe(costoP(1));
  });

  it(`pequeño: cerca-de-ganar con 1 de ${META.pequeno} (una vez); completar la meta gana por Ciencia`, () => {
    const r1 = aplicar(academia(), comprar());
    expect(eventosDe(r1.eventos, 'cerca-de-ganar').map((x) => [x.quien, x.via])).toEqual([['j0', 'ciencia']]);
    expect(tipos(r1.eventos).indexOf('compra')).toBeLessThan(tipos(r1.eventos).indexOf('cerca-de-ganar'));
    const e = hastaTurnoDe(r1.estado, 'j0', true);
    const r = aplicar(e, comprar());
    expect(r.estado.final).toEqual({ estado: 'ganada', ganador: 'j0', via: 'ciencia', turno: 2 });
    expect(eventosDe(r.eventos, 'victoria').map((x) => x.victoria)).toEqual([{ jugador: 'j0', via: 'ciencia', turno: 2 }]);
    // Ya avisado en la compra anterior: no se repite.
    expect(eventosDe(r.eventos, 'cerca-de-ganar')).toEqual([]);
    const t = tipos(r.eventos);
    expect(t.indexOf('compra')).toBeLessThan(t.indexOf('victoria'));
  });

  it(`mediano (meta ${META.mediano}): con 1 etapa no está cerca; con 2 sí (cerca-de-ganar); con 3 gana`, () => {
    const e = academia('mediano');
    e.ciudades['c1']!.etapasHorizonte = 1;
    expect(motor.progresoVictorias(e)['j0']!.ciencia!.cerca).toBe(false);
    const r = aplicar(e, comprar());
    expect(motor.progresoVictorias(r.estado)['j0']!.ciencia!.cerca).toBe(true);
    expect(eventosDe(r.eventos, 'cerca-de-ganar').map((x) => [x.quien, x.via])).toEqual([['j0', 'ciencia']]);
    const r2 = aplicar(hastaTurnoDe(r.estado, 'j0', true), comprar());
    expect(r2.estado.final).toMatchObject({ estado: 'ganada', via: 'ciencia', ganador: 'j0' });
  });

  it('perder la Academia es perder sus etapas: quien la captura las suma (y puede ganar con ellas)', () => {
    const e = academia();
    resguardos(e);
    e.ciudades['c1']!.etapasHorizonte = 1;
    // j1 tiene otra Academia con 1 etapa: al tomar c1 llega a 2 = meta.
    ponerCiudad(e, 'c5', 'j1', hexCF(e, 12, 12), { especializacion: 'academia', etapasHorizonte: 1 });
    const s = hastaTurnoDe(e, 'j1');
    const r = aplicar(s, prepararCaptura(s, 'j1', 'c1', 'u9'));
    expect(api.etapasHorizonteDe(r.estado, 'j0')).toBe(0);
    expect(api.etapasHorizonteDe(r.estado, 'j1')).toBe(2);
    // Tomó también la capital de j0 (c1) → Dominio en la misma revisión: dominio va antes que ciencia.
    expect(r.estado.victorias.map((v) => [v.jugador, v.via])).toEqual([['j1', 'dominio'], ['j1', 'ciencia']]);
    expect(r.estado.final).toMatchObject({ estado: 'ganada', ganador: 'j1', via: 'dominio' });
  });
});

describe('Puntuación al límite y "cerca" por Puntuación', () => {
  /** 2 jugadores con capitales iguales (empate en puntos). */
  function parejo(): EstadoJuego {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    return e;
  }

  it('al cerrar el turno límite: terminada, gana el de más puntos por puntuación, con victoria y partida-terminada', () => {
    const e = parejo();
    e.ciudades['c2']!.poblacion = 5; // j1 con más puntos
    e.turno = e.limiteTurnos;
    const r1 = aplicar(e, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(r1.estado.final.estado).toBe('en-curso');
    const r2 = aplicar(r1.estado, { tipo: 'terminar-turno', jugador: 'j1' });
    expect(motor.puntos(r2.estado, 'j1')).toBeGreaterThan(motor.puntos(r2.estado, 'j0'));
    expect(r2.estado.final).toEqual({ estado: 'terminada', ganador: 'j1', via: 'puntuacion', turno: e.limiteTurnos });
    expect(r2.estado.victorias).toEqual([{ jugador: 'j1', via: 'puntuacion', turno: e.limiteTurnos }]);
    expect(eventosDe(r2.eventos, 'partida-terminada')).toHaveLength(1);
    expect(motor.accionesValidas(r2.estado, r2.estado.jugadorActivo)).toEqual([]);
    expect(rechazo(r2.estado, { tipo: 'terminar-turno', jugador: r2.estado.jugadorActivo })).toBe('La partida terminó.');
  });

  it('cerca por Puntuación: el líder (empate → el primero) desde turno × 100 ≥ 75 × límite; una vez', () => {
    const e = parejo();
    const umbral = Math.ceil((75 * e.limiteTurnos) / 100); // 30 con límite 40
    e.turno = umbral - 1;
    expect(motor.progresoVictorias(e)['j0']!.puntuacion!.cerca).toBe(false);
    const r1 = aplicar(e, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(eventosDe(r1.eventos, 'cerca-de-ganar')).toEqual([]);
    const r2 = aplicar(r1.estado, { tipo: 'terminar-turno', jugador: 'j1' }); // da la vuelta: turno 30
    expect(r2.estado.turno).toBe(umbral);
    expect(motor.puntos(r2.estado, 'j0')).toBe(motor.puntos(r2.estado, 'j1'));
    const p = motor.progresoVictorias(r2.estado);
    expect([p['j0']!.puntuacion!.cerca, p['j1']!.puntuacion!.cerca]).toEqual([true, false]);
    expect(eventosDe(r2.eventos, 'cerca-de-ganar').map((x) => [x.quien, x.via])).toEqual([['j0', 'puntuacion']]);
    const r3 = aplicar(r2.estado, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(eventosDe(r3.eventos, 'cerca-de-ganar')).toEqual([]);
  });

  it('progreso de Puntuación: puntos / puntos del líder, "{p} puntos (líder: {q})"', () => {
    const e = parejo();
    e.ciudades['c2']!.poblacion = 6;
    const p = motor.progresoVictorias(e);
    const [p0, p1] = [motor.puntos(e, 'j0'), motor.puntos(e, 'j1')];
    expect(p['j0']!.puntuacion).toEqual({ fraccion: p0 / p1, detalle: `${p0} puntos (líder: ${p1})`, cerca: false });
    expect(p['j1']!.puntuacion!.fraccion).toBe(1);
  });

  it('progresoVictorias solo trae las vías activas', () => {
    const e = tableroRivales({ jugadores: 2, victorias: ['ciencia'] });
    ponerCapitales(e);
    expect(Object.keys(motor.progresoVictorias(e)['j0']!)).toEqual(['ciencia']);
  });
});

describe('después de ganar: medallas, seguir jugando, seguirTrasVictoria false', () => {
  function cienciaListo(seguir: boolean): EstadoJuego {
    const e = tableroRivales({ jugadores: 2, seguirTrasVictoria: seguir });
    ponerCapitales(e);
    for (const [id, c] of [['j0', 'c1'], ['j1', 'c2']] as const) {
      e.ciudades[c]!.especializacion = 'academia';
      e.ciudades[c]!.etapasHorizonte = META.pequeno - 1;
      e.jugadores[id]!.tecnologiasConocidas.push(TEC);
      e.jugadores[id]!.oro = 5000;
    }
    return e;
  }

  it('medalla: otra victoria tras "ganada" queda en victorias y suma porVictoria, pero el ganador no cambia; al límite, terminada con el mismo ganador', () => {
    const r0 = aplicar(cienciaListo(true), { tipo: 'comprar-etapa-horizonte', jugador: 'j0', ciudad: 'c1' });
    expect(r0.estado.final).toEqual({ estado: 'ganada', ganador: 'j0', via: 'ciencia', turno: 1 });
    const s = hastaTurnoDe(r0.estado, 'j1');
    const antes = motor.puntos(s, 'j1');
    const r1 = aplicar(s, { tipo: 'comprar-etapa-horizonte', jugador: 'j1', ciudad: 'c2' });
    expect(r1.estado.victorias).toEqual([
      { jugador: 'j0', via: 'ciencia', turno: 1 },
      { jugador: 'j1', via: 'ciencia', turno: 1 },
    ]);
    expect(eventosDe(r1.eventos, 'victoria')).toHaveLength(1);
    expect(r1.estado.final).toEqual({ estado: 'ganada', ganador: 'j0', via: 'ciencia', turno: 1 });
    // La etapa suma porEtapaHorizonte y la medalla porVictoria.
    expect(motor.puntos(r1.estado, 'j1') - antes).toBe(reglas.puntos.porEtapaHorizonte + reglas.puntos.porVictoria);
    // Seguir jugando hasta el límite: terminada con el ganador de antes y sin victoria de puntuación.
    const t = structuredClone(r1.estado);
    t.turno = t.limiteTurnos;
    const fin = aplicar(t, { tipo: 'terminar-turno', jugador: 'j1' });
    expect(fin.estado.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'ciencia', turno: 1 });
    expect(fin.estado.victorias.filter((v) => v.via === 'puntuacion')).toEqual([]);
    expect(eventosDe(fin.eventos, 'partida-terminada')).toHaveLength(1);
  });

  it('seguirTrasVictoria false: la primera victoria termina la partida (partida-terminada) y no se acepta nada más', () => {
    const r = aplicar(cienciaListo(false), { tipo: 'comprar-etapa-horizonte', jugador: 'j0', ciudad: 'c1' });
    expect(r.estado.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'ciencia', turno: 1 });
    expect(eventosDe(r.eventos, 'partida-terminada').map((x) => x.final)).toEqual([r.estado.final]);
    expect(motor.accionesValidas(r.estado, 'j0')).toEqual([]);
    expect(rechazo(r.estado, { tipo: 'terminar-turno', jugador: 'j0' })).toBe('La partida terminó.');
  });
});

describe('fin si caen todos los humanos (A)', () => {
  /** j0 humano con solo un explorador al lado de un guerrero de j1 (IA), en guerra; j1 con capital. */
  function humanoSolo(): EstadoJuego {
    const e = tableroRivales({ jugadores: 3 });
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 12, 3), { esCapitalOriginal: true });
    e.jugadores['j1']!.capitalOriginal = 'c2';
    ponerCiudad(e, 'c3', 'j2', hexCF(e, 12, 12), { esCapitalOriginal: true });
    e.jugadores['j2']!.capitalOriginal = 'c3';
    const pos = hexCF(e, 6, 8);
    ponerUnidad(e, 'u1', 'explorador', 'j0', pos, { vida: 1 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', { q: pos.q + 1, r: pos.r });
    ponerRelacion(e, 'j0', 'j1', 'guerra');
    return e;
  }

  it('al eliminar al único humano termina como al límite: gana el de más puntos, por puntuación', () => {
    const s = hastaTurnoDe(humanoSolo(), 'j1');
    const r = aplicar(s, { tipo: 'atacar', jugador: 'j1', unidad: 'u2', objetivo: s.unidades['u1']!.posicion });
    expect(r.estado.jugadores['j0']!.eliminado).toBe(true);
    const ganador = (['j1', 'j2'] as const).reduce((a, b) => (motor.puntos(r.estado, b) > motor.puntos(r.estado, a) ? b : a));
    expect(r.estado.final).toEqual({ estado: 'terminada', ganador, via: 'puntuacion', turno: 1 });
    const t = tipos(r.eventos);
    expect(t.indexOf('jugador-eliminado')).toBeLessThan(t.indexOf('partida-terminada'));
    expect(t.filter((x) => x === 'partida-terminada')).toHaveLength(1);
  });

  it('si la misma captura da Dominio, la victoria se anota antes del fin (ganada → terminada con ese ganador)', () => {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    // j0 humano solo tiene su capital; j1 la toma.
    ponerUnidad(e, 'u51', 'explorador', 'j1', hexCF(e, 13, 13));
    const s = hastaTurnoDe(e, 'j1');
    const r = aplicar(s, prepararCaptura(s, 'j1', 'c1', 'u9'));
    expect(r.estado.jugadores['j0']!.eliminado).toBe(true);
    expect(r.estado.final).toEqual({ estado: 'terminada', ganador: 'j1', via: 'dominio', turno: 1 });
    expect(r.estado.victorias).toEqual([{ jugador: 'j1', via: 'dominio', turno: 1 }]);
  });

  it('sin humanos (simulador), eliminar a uno no termina la partida', () => {
    const e = humanoSolo();
    e.jugadores['j0']!.esHumano = false;
    e.config.jugadores[0]!.esHumano = false;
    const s = hastaTurnoDe(e, 'j1');
    const r = aplicar(s, { tipo: 'atacar', jugador: 'j1', unidad: 'u2', objetivo: s.unidades['u1']!.posicion });
    expect(r.estado.jugadores['j0']!.eliminado).toBe(true);
    expect(r.estado.final.estado).toBe('en-curso');
  });
});

describe('cerca de ganar: una vez por vía y jugador', () => {
  it('cercaDeGanar no se repite y guarda cada vía una vez (Dominio y Ciencia del mismo jugador)', () => {
    const e = tableroRivales({ jugadores: 4 });
    ponerCapitales(e);
    resguardos(e);
    e.ciudades['c1']!.especializacion = 'academia';
    e.jugadores['j0']!.tecnologiasConocidas.push(TEC);
    e.jugadores['j0']!.oro = 5000;
    // Una etapa menos de las que ya cuentan como cerca (contrato (I): cerca = meta − 1).
    e.ciudades['c1']!.etapasHorizonte = META.mediano - 2;
    // 3 de 4 capitales.
    let s = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1')).estado;
    s = structuredClone(s);
    const r = aplicar(s, prepararCaptura(s, 'j0', 'c3', 'u2'));
    const vias: ViaVictoriaMVP[] = [...r.estado.jugadores['j0']!.cercaDeGanar];
    expect(vias).toEqual(['dominio']);
    const r2 = aplicar(r.estado, { tipo: 'comprar-etapa-horizonte', jugador: 'j0', ciudad: 'c1' });
    expect(r2.estado.jugadores['j0']!.cercaDeGanar).toEqual(['dominio', 'ciencia']);
    expect(eventosDe(r2.eventos, 'cerca-de-ganar').map((x) => x.via)).toEqual(['ciencia']);
  });
});

describe('Costos del Horizonte por tamaño (contrato I): costoEtapaHorizonte', () => {
  // Datos de prueba: pequeño con lista propia (números raros para que no coincidan con la general),
  // mediano sin lista (usa reglas.horizonte.costoOroPorEtapa). structuredClone = copia profunda.
  const propia = [7, 11];
  const d: DatosJuego = structuredClone(datos) as DatosJuego;
  d.reglasPorTamano.pequeno.costoOroPorEtapaHorizonte = propia;
  delete d.reglasPorTamano.mediano.costoOroPorEtapaHorizonte;
  const m = crearMotor(d);
  const general = d.reglas.horizonte.costoOroPorEtapa;

  function academia(tamano: 'pequeno' | 'mediano'): EstadoJuego {
    const e = tableroRivales({ jugadores: 2, tamano });
    ponerCapitales(e);
    e.ciudades['c1']!.especializacion = 'academia';
    e.jugadores['j0']!.tecnologiasConocidas.push(TEC);
    e.jugadores['j0']!.oro = 5000;
    return e;
  }
  const comprar: Accion = { tipo: 'comprar-etapa-horizonte', jugador: 'j0', ciudad: 'c1' };
  function aplicarCon(e: EstadoJuego) {
    const r = m.aplicarAccion(e, comprar);
    if (!r.ok) throw new Error(r.motivo);
    return r;
  }

  it('la lista del tamaño reemplaza entera a la general; sin lista propia, la general', () => {
    expect([0, 1, 2].map((k) => victorias.costoEtapaHorizonte(d, 'pequeno', k))).toEqual([7, 11, undefined]);
    expect(general.map((_, k) => victorias.costoEtapaHorizonte(d, 'mediano', k))).toEqual(general);
  });

  it('pequeño cobra su lista: 1.ª etapa 7, 2.ª 11 (oro y evento compra); con 6 de oro no alcanza', () => {
    const e = academia('pequeno');
    const r = aplicarCon(e);
    expect(r.estado.jugadores['j0']!.oro).toBe(5000 - 7);
    expect(eventosDe(r.eventos, 'compra')[0]!.costo).toBe(7);
    const s = hastaTurnoDe(r.estado, 'j0', true);
    const oroAntes = s.jugadores['j0']!.oro;
    const r2 = aplicarCon(s);
    expect(eventosDe(r2.eventos, 'compra')[0]!.costo).toBe(11);
    expect(r2.estado.jugadores['j0']!.oro).toBe(oroAntes - 11);
    const pobre = academia('pequeno');
    pobre.jugadores['j0']!.oro = 6;
    const rechazo6 = m.aplicarAccion(pobre, comprar);
    expect(rechazo6.ok ? null : rechazo6.motivo).toBe('Te falta oro: la etapa cuesta 7.');
    pobre.jugadores['j0']!.oro = 7;
    expect(m.aplicarAccion(pobre, comprar).ok).toBe(true);
  });

  it('mediano sin lista propia cobra la general (1.ª y 2.ª etapa)', () => {
    const r = aplicarCon(academia('mediano'));
    expect(eventosDe(r.eventos, 'compra')[0]!.costo).toBe(general[0]);
    expect(r.estado.jugadores['j0']!.oro).toBe(5000 - general[0]!);
    const r2 = aplicarCon(hastaTurnoDe(r.estado, 'j0', true));
    expect(eventosDe(r2.eventos, 'compra')[0]!.costo).toBe(general[1]);
  });
});

describe('Costos del Horizonte por tamaño con los datos reales (contrato I)', () => {
  // Oráculo escrito aquí desde el contrato, sin pasar por costoEtapaHorizonte:
  // costos = reglasPorTamano[t].costoOroPorEtapaHorizonte ?? reglas.horizonte.costoOroPorEtapa.
  const costosDe = (t: 'pequeno' | 'mediano'): readonly number[] => datos.reglasPorTamano[t].costoOroPorEtapaHorizonte ?? h.costoOroPorEtapa;

  for (const tam of ['pequeno', 'mediano'] as const) {
    it(`${tam}: cada etapa (de la 1.ª a la meta) cobra lo de su lista`, () => {
      const lista = costosDe(tam);
      const meta = datos.reglasPorTamano[tam].etapasHorizonte;
      expect(lista.length).toBeGreaterThanOrEqual(meta);
      const cobrados: number[] = [];
      for (let k = 0; k < meta; k++) {
        const e = tableroRivales({ jugadores: 2, tamano: tam });
        ponerCapitales(e);
        e.ciudades['c1']!.especializacion = 'academia';
        e.ciudades['c1']!.etapasHorizonte = k; // ya tiene k etapas: la que compra es la k-ésima (desde 0)
        e.jugadores['j0']!.tecnologiasConocidas.push(TEC);
        e.jugadores['j0']!.oro = lista[k]!; // justo lo que cuesta
        const comprar: Accion = { tipo: 'comprar-etapa-horizonte', jugador: 'j0', ciudad: 'c1' };
        const r = aplicar(e, comprar);
        expect(r.estado.jugadores['j0']!.oro).toBe(0);
        cobrados.push(eventosDe(r.eventos, 'compra')[0]!.costo);
        // Con uno menos no alcanza, y el motivo dice el costo de ESTE tamaño.
        e.jugadores['j0']!.oro = lista[k]! - 1;
        expect(rechazo(e, comprar)).toBe(`Te falta oro: la etapa cuesta ${lista[k]}.`);
        expect(victorias.costoEtapaHorizonte(datos, tam, k)).toBe(lista[k]);
      }
      expect(cobrados).toEqual(lista.slice(0, meta));
    });
  }

  it('los dos tamaños no cobran lo mismo en todas las etapas (si no, la lista por tamaño no haría nada)', () => {
    const p = costosDe('pequeno');
    const m = costosDe('mediano');
    expect(JSON.stringify(m.slice(0, p.length)) === JSON.stringify(p) && m.length === p.length).toBe(false);
  });
});
