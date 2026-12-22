// Diplomacia del formato 6 (docs/contratos.md → "Rivales y victorias", "Diplomacia", P5-5…P5-7):
// las 4 acciones con sus rechazos en orden, aviso y ventana para declarar, tregua de 5 turnos,
// rechazo automático, solo con conocidos, atacar sin guerra, el humano declara sin aviso; además
// "conocer a otro" y eventoVisiblePara (reglas 1–4 de "Eventos públicos y avisos").
import { describe, expect, it } from 'vitest';
import * as diplomacia from '../src/engine/diplomacia.ts';
import * as eventos from '../src/engine/eventos.ts';
import { distancia, indiceDeHex } from '../src/engine/hex.ts';
import type { Accion, ApiDiplomacia, ApiEventos, EstadoJuego, Evento, IdJugador, SoloLectura } from '../src/engine/types.ts';
import { aplicar, clave, configPartida, copia, datos, eventosDe, hexCF, motor, ponerCiudad, ponerUnidad, rechazo, reglas } from './utiles/partidas.ts';
import { hastaTurnoDe, ponerCapitales, ponerRelacion, rel, tableroRivales } from './utiles/rivales.ts';

// Contratos comprobados por tsc: si a diplomacia.ts o eventos.ts les falta algo de la Api, no compila.
const apiD: ApiDiplomacia = diplomacia;
const apiE: ApiEventos = eventos;

const nombre = (e: SoloLectura<EstadoJuego>, id: IdJugador) => e.jugadores[id]!.nombre;
const { turnosTregua, turnosAviso, vigenciaAviso } = reglas.diplomacia;

/** 3 jugadores en pequeño (j0 humano, j1 y j2 IA), todos se conocen, en paz, una capital cada uno. Turno 1 de j0. */
function base3(): EstadoJuego {
  const e = tableroRivales({ jugadores: 3 });
  ponerCapitales(e);
  return e;
}

/** Las 4 acciones de diplomacia de `jugador` hacia `otro` (responder-paz con acepta true). */
function las4(jugador: IdJugador, otro: IdJugador): Accion[] {
  return [
    { tipo: 'avisar-guerra', jugador, contra: otro },
    { tipo: 'declarar-guerra', jugador, contra: otro },
    { tipo: 'proponer-paz', jugador, a: otro },
    { tipo: 'responder-paz', jugador, de: otro, acepta: true },
  ];
}

const diplomaticas = (l: readonly Accion[]) =>
  l.filter((a) => a.tipo === 'avisar-guerra' || a.tipo === 'declarar-guerra' || a.tipo === 'proponer-paz' || a.tipo === 'responder-paz');

describe('ApiDiplomacia: clave, relación, guerra', () => {
  it('claveDiplomacia ordena por ordenJugadores; null con uno mismo o con quien no existe', () => {
    const e = base3();
    expect(apiD.claveDiplomacia(e, 'j2', 'j0')).toBe('j0|j2');
    expect(apiD.claveDiplomacia(e, 'j0', 'j2')).toBe('j0|j2');
    expect(apiD.claveDiplomacia(e, 'j1', 'j1')).toBeNull();
    expect(apiD.claveDiplomacia(e, 'j1', 'j9')).toBeNull();
    expect(apiD.relacion(e, 'j1', 'j9')).toBeNull();
    expect(apiD.relacion(e, 'j2', 'j1')).toEqual({ estado: 'paz', desdeTurno: 1, pazPropuestaPor: null, avisoGuerraPor: null, avisoDesdeTurno: null });
  });

  it('enGuerra solo con estado guerra (paz y tregua no); turnosDeTregua 0 fuera de tregua', () => {
    const e = base3();
    ponerRelacion(e, 'j0', 'j1', 'guerra');
    ponerRelacion(e, 'j0', 'j2', 'tregua');
    expect([apiD.enGuerra(e, 'j1', 'j0'), apiD.enGuerra(e, 'j0', 'j2'), apiD.enGuerra(e, 'j1', 'j2')]).toEqual([true, false, false]);
    expect(apiD.turnosDeTregua(datos, e, 'j0', 'j1')).toBe(0);
    expect(apiD.turnosDeTregua(datos, e, 'j0', 'j2')).toBe(turnosTregua);
  });
});

describe('rechazos comunes a las 4 acciones (en orden)', () => {
  it('1. el otro no existe o es uno mismo → "Ese pueblo no existe."', () => {
    const e = base3();
    for (const a of [...las4('j0', 'j9'), ...las4('j0', 'j0')]) expect(rechazo(e, a), a.tipo).toBe('Ese pueblo no existe.');
  });

  it('2. el otro está eliminado → "Ese pueblo ya no está en la partida." (antes que "no lo conoces")', () => {
    const e = base3();
    e.jugadores['j2']!.eliminado = true;
    for (const a of las4('j0', 'j2')) expect(rechazo(e, a), a.tipo).toBe('Ese pueblo ya no está en la partida.');
    e.jugadores['j0']!.conocidos = ['j1'];
    for (const a of las4('j0', 'j2')) expect(rechazo(e, a), a.tipo).toBe('Ese pueblo ya no está en la partida.');
  });

  it('3. no lo conoces → "Aún no conoces a ese pueblo." (antes que las reglas propias de cada acción)', () => {
    const e = base3();
    e.jugadores['j0']!.conocidos = ['j1'];
    e.jugadores['j2']!.conocidos = ['j1'];
    for (const a of las4('j0', 'j2')) expect(rechazo(e, a), a.tipo).toBe('Aún no conoces a ese pueblo.');
    // Ni siquiera en guerra (proponer-paz) se puede con un desconocido.
    ponerRelacion(e, 'j0', 'j2', 'guerra');
    expect(rechazo(e, { tipo: 'proponer-paz', jugador: 'j0', a: 'j2' })).toBe('Aún no conoces a ese pueblo.');
  });

  it('accionesValidas no lista diplomacia con desconocidos ni con eliminados', () => {
    const e = base3();
    e.jugadores['j0']!.conocidos = ['j1'];
    e.jugadores['j1']!.conocidos = ['j0'];
    e.jugadores['j2']!.conocidos = [];
    const l = diplomaticas(motor.accionesValidas(e, 'j0'));
    expect(l.map((a) => ('contra' in a ? a.contra : 'a' in a ? a.a : a.de))).toEqual(['j1', 'j1']); // avisar y declarar a j1
    const f = copia(e);
    f.jugadores['j1']!.eliminado = true;
    expect(diplomaticas(motor.accionesValidas(f, 'j0'))).toEqual([]);
  });
});

describe('avisar-guerra', () => {
  it('efecto y evento: avisoGuerraPor = X, avisoDesdeTurno = turno; guerra-avisada con jugador = contra', () => {
    const { estado, eventos: ev } = aplicar(base3(), { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' });
    expect(rel(estado, 'j0', 'j1')).toMatchObject({ estado: 'paz', avisoGuerraPor: 'j0', avisoDesdeTurno: 1, pazPropuestaPor: null });
    expect(eventosDe(ev, 'guerra-avisada')).toEqual([{ tipo: 'guerra-avisada', turno: 1, jugador: 'j1', lugar: null, por: 'j0', contra: 'j1' }]);
  });

  it('"Ya avisaste a {nombre}." con un aviso propio vigente; "Solo se avisa estando en paz." en guerra y en tregua', () => {
    const e = aplicar(base3(), { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' }).estado;
    expect(rechazo(e, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' })).toBe(`Ya avisaste a ${nombre(e, 'j1')}.`);
    const g = base3();
    ponerRelacion(g, 'j0', 'j1', 'guerra');
    ponerRelacion(g, 'j0', 'j2', 'tregua');
    expect(rechazo(g, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' })).toBe('Solo se avisa estando en paz.');
    expect(rechazo(g, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j2' })).toBe('Solo se avisa estando en paz.');
  });

  it('se lista también para el humano (la UI no lo ofrece) y deja de listarse tras avisar', () => {
    const e = base3();
    expect(motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'avisar-guerra')).toEqual([
      { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' },
      { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j2' },
    ]);
    const f = aplicar(e, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' }).estado;
    expect(motor.accionesValidas(f, 'j0').filter((a) => a.tipo === 'avisar-guerra').map((a) => clave(a))).toEqual([
      clave({ tipo: 'avisar-guerra', jugador: 'j0', contra: 'j2' }),
    ]);
  });
});

describe('avisar-guerra a quien ya te avisó (contrato I)', () => {
  it('"{nombre} ya te avisó." (IA y humano), no se lista, y el aviso del otro queda intacto', () => {
    // j1 (IA) avisa a j0 en su turno 1; luego en el turno 2 de j0 (humano) y de j1 no se puede devolver el aviso.
    const s = hastaTurnoDe(base3(), 'j1');
    const avisado = aplicar(s, { tipo: 'avisar-guerra', jugador: 'j1', contra: 'j0' }).estado;
    const e = hastaTurnoDe(avisado, 'j0');
    expect(e.turno).toBe(2);
    const devolver: Accion = { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' };
    expect(rechazo(e, devolver)).toBe(`${nombre(e, 'j1')} ya te avisó.`);
    expect(motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'avisar-guerra').map(clave)).toEqual([
      clave({ tipo: 'avisar-guerra', jugador: 'j0', contra: 'j2' }),
    ]);
    // El rechazo no tocó el aviso de j1: puede declarar en su turno 2.
    expect(rel(e, 'j0', 'j1')).toMatchObject({ avisoGuerraPor: 'j1', avisoDesdeTurno: 1 });
    const f = hastaTurnoDe(e, 'j1');
    expect(rechazo(f, { tipo: 'declarar-guerra', jugador: 'j1', contra: 'j0' })).toBeNull();
    // Una IA avisada tampoco puede devolver el aviso.
    const g = aplicar(hastaTurnoDe(base3(), 'j1'), { tipo: 'avisar-guerra', jugador: 'j1', contra: 'j2' }).estado;
    const h2 = hastaTurnoDe(g, 'j2');
    expect(rechazo(h2, { tipo: 'avisar-guerra', jugador: 'j2', contra: 'j1' })).toBe(`${nombre(h2, 'j1')} ya te avisó.`);
  });

  it('orden: "Solo se avisa estando en paz." va antes; el humano avisado sí puede declarar sin aviso', () => {
    const s = hastaTurnoDe(base3(), 'j1');
    const e = hastaTurnoDe(aplicar(s, { tipo: 'avisar-guerra', jugador: 'j1', contra: 'j0' }).estado, 'j0');
    const r = aplicar(e, { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' });
    expect(rel(r.estado, 'j0', 'j1')).toMatchObject({ estado: 'guerra', avisoGuerraPor: null, avisoDesdeTurno: null });
    expect(rechazo(r.estado, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' })).toBe('Solo se avisa estando en paz.');
  });

  it('cuando el aviso del otro vence, ya se puede avisar de vuelta', () => {
    let e = aplicar(hastaTurnoDe(base3(), 'j1'), { tipo: 'avisar-guerra', jugador: 'j1', contra: 'j0' }).estado;
    // Avisó en el turno 1; con vigenciaAviso se borra al cerrar la ronda del turno 1 + vigenciaAviso.
    while (rel(e, 'j0', 'j1').avisoGuerraPor !== null) e = hastaTurnoDe(e, 'j0', true);
    expect(e.turno).toBe(1 + vigenciaAviso + 1);
    expect(rechazo(e, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' })).toBeNull();
  });
});

describe('declarar-guerra', () => {
  it('el humano declara sin aviso: guerra desde el turno, evento guerra-declarada (jugador = contra)', () => {
    const { estado, eventos: ev } = aplicar(base3(), { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j2' });
    expect(rel(estado, 'j0', 'j2')).toEqual({ estado: 'guerra', desdeTurno: 1, pazPropuestaPor: null, avisoGuerraPor: null, avisoDesdeTurno: null });
    expect(eventosDe(ev, 'guerra-declarada')).toEqual([{ tipo: 'guerra-declarada', turno: 1, jugador: 'j2', lugar: null, por: 'j0', contra: 'j2' }]);
    expect(apiD.enGuerra(estado, 'j2', 'j0')).toBe(true);
  });

  it('declarar con aviso propio borra el aviso', () => {
    let e = aplicar(base3(), { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' }).estado;
    e = aplicar(e, { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' }).estado;
    expect(rel(e, 'j0', 'j1')).toMatchObject({ estado: 'guerra', avisoGuerraPor: null, avisoDesdeTurno: null });
  });

  it('"Ya están en guerra." y "Hay tregua con {nombre} {n} turnos más."', () => {
    const e = base3();
    ponerRelacion(e, 'j0', 'j1', 'guerra');
    ponerRelacion(e, 'j0', 'j2', 'tregua');
    expect(rechazo(e, { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' })).toBe('Ya están en guerra.');
    const n = apiD.turnosDeTregua(datos, e, 'j0', 'j2');
    expect(rechazo(e, { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j2' })).toBe(`Hay tregua con ${nombre(e, 'j2')} ${n} turnos más.`);
  });

  it('la IA necesita un aviso SUYO de un turno anterior: sin aviso, con aviso del mismo turno o con aviso del otro → "Primero hay que avisar."', () => {
    let e = hastaTurnoDe(base3(), 'j1');
    const declarar: Accion = { tipo: 'declarar-guerra', jugador: 'j1', contra: 'j0' };
    expect(rechazo(e, declarar)).toBe('Primero hay que avisar.');
    expect(motor.accionesValidas(e, 'j1').some((a) => a.tipo === 'declarar-guerra')).toBe(false);
    e = aplicar(e, { tipo: 'avisar-guerra', jugador: 'j1', contra: 'j0' }).estado;
    expect(rechazo(e, declarar)).toBe('Primero hay que avisar.'); // mismo turno (turnosAviso = 1)
    // El aviso de j0 a j2 no le sirve a j2.
    const f = aplicar(base3(), { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j2' }).estado;
    const g = hastaTurnoDe(hastaTurnoDe(f, 'j2'), 'j2', true);
    expect(g.turno).toBe(2);
    expect(rechazo(g, { tipo: 'declarar-guerra', jugador: 'j2', contra: 'j0' })).toBe('Primero hay que avisar.');
  });

  it(`ventana: la IA avisa en el turno 1 → declara en 2, 3 o 4 (turnosAviso ${turnosAviso}, vigenciaAviso ${vigenciaAviso}); en el 5 ya no`, () => {
    let e = hastaTurnoDe(base3(), 'j1');
    e = aplicar(e, { tipo: 'avisar-guerra', jugador: 'j1', contra: 'j0' }).estado;
    const declarar: Accion = { tipo: 'declarar-guerra', jugador: 'j1', contra: 'j0' };
    const vistos: [number, string | null][] = [];
    for (let k = 0; k < vigenciaAviso + 1; k++) {
      e = hastaTurnoDe(e, 'j1', true);
      vistos.push([e.turno, rechazo(e, declarar)]);
      expect(motor.accionesValidas(e, 'j1').some((a) => clave(a) === clave(declarar))).toBe(rechazo(e, declarar) === null);
    }
    // Con 1 y 3: avisa en el 1, puede en 2, 3 y 4; en el 5 ya no (contrato: "avisa en el 10 → 11, 12 o 13").
    expect(vistos).toEqual([[2, null], [3, null], [4, null], [5, 'Primero hay que avisar.']]);
    expect(rel(e, 'j0', 'j1')).toMatchObject({ estado: 'paz', avisoGuerraPor: null, avisoDesdeTurno: null });
  });

  it('el aviso se borra al cerrar la ronda del turno avisoDesdeTurno + vigenciaAviso, sin evento', () => {
    let e = aplicar(base3(), { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' }).estado;
    const sinEventoDeAviso: string[] = [];
    while (e.turno < 1 + vigenciaAviso || e.jugadorActivo !== 'j2') {
      const r = aplicar(e, { tipo: 'terminar-turno', jugador: e.jugadorActivo });
      sinEventoDeAviso.push(...r.eventos.filter((x) => x.tipo === 'guerra-avisada').map((x) => x.tipo));
      e = r.estado;
    }
    expect(e.turno).toBe(1 + vigenciaAviso);
    expect(rel(e, 'j0', 'j1').avisoGuerraPor).toBe('j0'); // aún vale durante el turno 4
    const r = aplicar(e, { tipo: 'terminar-turno', jugador: 'j2' }); // cierra la ronda del turno 4
    expect(rel(r.estado, 'j0', 'j1')).toMatchObject({ avisoGuerraPor: null, avisoDesdeTurno: null });
    expect(sinEventoDeAviso).toEqual([]);
  });
});

describe('proponer-paz y responder-paz', () => {
  function enGuerra01(): EstadoJuego {
    const e = base3();
    ponerRelacion(e, 'j0', 'j1', 'guerra');
    return e;
  }

  it('proponer: "No están en guerra." en paz; efecto pazPropuestaPor = X; evento paz-propuesta (jugador = a)', () => {
    expect(rechazo(base3(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' })).toBe('No están en guerra.');
    const { estado, eventos: ev } = aplicar(enGuerra01(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' });
    expect(rel(estado, 'j0', 'j1')).toMatchObject({ estado: 'guerra', pazPropuestaPor: 'j0' });
    expect(eventosDe(ev, 'paz-propuesta')).toEqual([{ tipo: 'paz-propuesta', turno: 1, jugador: 'j1', lugar: null, por: 'j0', a: 'j1' }]);
  });

  it('"Ya hay una propuesta de paz esperando." (la propia y la del otro)', () => {
    const e = aplicar(enGuerra01(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado;
    expect(rechazo(e, { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' })).toBe('Ya hay una propuesta de paz esperando.');
    const f = hastaTurnoDe(e, 'j1');
    expect(rel(f, 'j0', 'j1').pazPropuestaPor).toBe('j0'); // terminar el turno de quien propuso no la borra
    expect(rechazo(f, { tipo: 'proponer-paz', jugador: 'j1', a: 'j0' })).toBe('Ya hay una propuesta de paz esperando.');
  });

  it('responder: "{nombre} no te propuso la paz." sin propuesta, o si la propuesta es tuya', () => {
    const e = enGuerra01();
    expect(rechazo(e, { tipo: 'responder-paz', jugador: 'j0', de: 'j1', acepta: true })).toBe(`${nombre(e, 'j1')} no te propuso la paz.`);
    const f = aplicar(e, { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado;
    expect(rechazo(f, { tipo: 'responder-paz', jugador: 'j0', de: 'j1', acepta: false })).toBe(`${nombre(f, 'j1')} no te propuso la paz.`);
  });

  it('accionesValidas de quien recibe: responder-paz con acepta true antes que false', () => {
    const e = hastaTurnoDe(aplicar(enGuerra01(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado, 'j1');
    expect(motor.accionesValidas(e, 'j1').filter((a) => a.tipo === 'responder-paz')).toEqual([
      { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: true },
      { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: false },
    ]);
  });

  it('aceptar: tregua desde el turno, sin propuesta; evento paz-firmada (entre en ordenJugadores, jugador = quien propuso)', () => {
    const e = hastaTurnoDe(aplicar(enGuerra01(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado, 'j1');
    const { estado, eventos: ev } = aplicar(e, { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: true });
    expect(rel(estado, 'j0', 'j1')).toMatchObject({ estado: 'tregua', desdeTurno: 1, pazPropuestaPor: null });
    expect(eventosDe(ev, 'paz-firmada')).toEqual([{ tipo: 'paz-firmada', turno: 1, jugador: 'j0', lugar: null, entre: ['j0', 'j1'] }]);
  });

  it('rechazar: sigue la guerra, sin propuesta; evento paz-rechazada con automatica false (jugador = quien propuso)', () => {
    const e = hastaTurnoDe(aplicar(enGuerra01(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado, 'j1');
    const { estado, eventos: ev } = aplicar(e, { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: false });
    expect(rel(estado, 'j0', 'j1')).toMatchObject({ estado: 'guerra', pazPropuestaPor: null });
    expect(eventosDe(ev, 'paz-rechazada')).toEqual([{ tipo: 'paz-rechazada', turno: 1, jugador: 'j0', lugar: null, por: 'j1', a: 'j0', automatica: false }]);
  });

  it('rechazo automático: quien la recibió termina su turno sin responder (paso 0 del cierre)', () => {
    const e = hastaTurnoDe(aplicar(enGuerra01(), { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado, 'j1');
    const { estado, eventos: ev } = aplicar(e, { tipo: 'terminar-turno', jugador: 'j1' });
    expect(rel(estado, 'j0', 'j1')).toMatchObject({ estado: 'guerra', pazPropuestaPor: null });
    expect(eventosDe(ev, 'paz-rechazada')).toEqual([{ tipo: 'paz-rechazada', turno: 1, jugador: 'j0', lugar: null, por: 'j1', a: 'j0', automatica: true }]);
    // Paso 0: va antes que los eventos del resto del cierre.
    expect(ev[0]!.tipo).toBe('paz-rechazada');
  });

  it('el fin del turno de un tercero no toca la propuesta', () => {
    // j1 propone a j0 en su turno; j2 termina el suyo: la propuesta sigue hasta que j0 cierre.
    const e = hastaTurnoDe(enGuerra01(), 'j1');
    const f = hastaTurnoDe(aplicar(e, { tipo: 'proponer-paz', jugador: 'j1', a: 'j0' }).estado, 'j0');
    expect(rel(f, 'j0', 'j1').pazPropuestaPor).toBe('j1');
    expect(rechazo(f, { tipo: 'responder-paz', jugador: 'j0', de: 'j1', acepta: true })).toBeNull();
  });
});

describe(`tregua de ${turnosTregua} turnos`, () => {
  it('firmada en el turno 1: tregua 1–5 (turnosDeTregua 5…1), tregua-terminada al cerrar la ronda 5, paz desde el 6', () => {
    const e0 = base3();
    ponerRelacion(e0, 'j0', 'j1', 'guerra');
    let e = hastaTurnoDe(aplicar(e0, { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado, 'j1');
    e = aplicar(e, { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: true }).estado;
    const restantes: number[] = [];
    const motivos: (string | null)[] = [];
    let terminadas: Evento[] = [];
    while (e.turno <= turnosTregua + 1) {
      if (e.jugadorActivo === 'j0') {
        restantes.push(apiD.turnosDeTregua(datos, e, 'j0', 'j1'));
        motivos.push(rechazo(e, { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' }));
        if (e.turno === turnosTregua + 1) break;
      }
      const r = aplicar(e, { tipo: 'terminar-turno', jugador: e.jugadorActivo });
      const t = r.eventos.filter((x) => x.tipo === 'tregua-terminada');
      if (t.length > 0) {
        expect(e.turno).toBe(turnosTregua); // se emite al cerrar la ronda del turno 5
        expect(e.jugadorActivo).toBe('j2');
      }
      terminadas = [...terminadas, ...t];
      e = r.estado;
    }
    expect(restantes).toEqual([4, 3, 2, 1, 0]); // turnos 2…6 de j0 (en el 1 ya había jugado)
    const n = (k: number) => `Hay tregua con ${nombre(e, 'j1')} ${k} turnos más.`;
    expect(motivos).toEqual([n(4), n(3), n(2), n(1), null]);
    expect(terminadas).toEqual([{ tipo: 'tregua-terminada', turno: turnosTregua, jugador: null, lugar: null, entre: ['j0', 'j1'] }]);
    expect(rel(e, 'j0', 'j1')).toMatchObject({ estado: 'paz', desdeTurno: turnosTregua + 1 });
  });

  it('en el turno de la firma quedan turnosTregua turnos', () => {
    const e0 = base3();
    ponerRelacion(e0, 'j0', 'j1', 'guerra');
    let e = hastaTurnoDe(aplicar(e0, { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' }).estado, 'j1');
    e = aplicar(e, { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: true }).estado;
    expect(apiD.turnosDeTregua(datos, e, 'j1', 'j0')).toBe(turnosTregua);
  });
});

describe('atacar sin guerra (paz y tregua) se rechaza con el nombre', () => {
  function frente(estado: 'paz' | 'tregua' | 'guerra') {
    const e = tableroRivales({ jugadores: 2 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 3, 8));
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 8, 8), { vida: 2 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 6, 8));
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 6, 7));
    ponerUnidad(e, 'u3', 'guerrero', 'j0', hexCF(e, 7, 8));
    ponerRelacion(e, 'j0', 'j1', estado);
    return e;
  }

  it.each(['paz', 'tregua'] as const)('%s: preverCombate y atacar dan "No estás en guerra con {nombre}."; accionesValidas no lo lista', (estado) => {
    const e = frente(estado);
    const motivo = `No estás en guerra con ${nombre(e, 'j1')}.`;
    const objetivos = [e.unidades['u2']!.posicion, e.ciudades['c2']!.posicion];
    const atacantes = ['u1', 'u3'];
    for (const u of atacantes) {
      for (const h of objetivos) {
        if (distancia(e.unidades[u]!.posicion, h) !== 1) continue;
        expect(motor.preverCombate(e, u, h)).toEqual({ posible: false, motivo });
        expect(rechazo(e, { tipo: 'atacar', jugador: 'j0', unidad: u, objetivo: h })).toBe(motivo);
      }
    }
    expect(motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'atacar')).toEqual([]);
  });

  it('en guerra sí se puede (control)', () => {
    const e = frente('guerra');
    expect(motor.preverCombate(e, 'u1', e.unidades['u2']!.posicion).posible).toBe(true);
    expect(motor.accionesValidas(e, 'j0').filter((a) => a.tipo === 'atacar').length).toBeGreaterThan(0);
  });
});

describe('accionesValidas con diplomacia: orden del contrato', () => {
  it('avisar, declarar, proponer y responder: por tipo y, dentro, por ordenJugadores', () => {
    // 4 jugadores (mediano): j0 en guerra con j3 y j2, j2 le propuso la paz a j0; paz con j1.
    const e = tableroRivales({ jugadores: 4 });
    ponerCapitales(e);
    ponerRelacion(e, 'j0', 'j3', 'guerra');
    ponerRelacion(e, 'j0', 'j2', 'guerra');
    e.diplomacia['j0|j2']!.pazPropuestaPor = 'j2';
    const l = diplomaticas(motor.accionesValidas(e, 'j0'));
    expect(l).toEqual([
      { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' },
      { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' },
      { tipo: 'proponer-paz', jugador: 'j0', a: 'j3' },
      { tipo: 'responder-paz', jugador: 'j0', de: 'j2', acepta: true },
      { tipo: 'responder-paz', jugador: 'j0', de: 'j2', acepta: false },
    ]);
  });
});

// -----------------------------------------------------------------------------
// Conocer a otro
// -----------------------------------------------------------------------------

/** Oráculo: X y Y se conocen si alguno ve (niebla 2) una unidad o ciudad del otro. */
function seVen(e: SoloLectura<EstadoJuego>, x: IdJugador, y: IdJugador): boolean {
  const m = e.mundos['origen']!;
  const ve = (a: IdJugador, b: IdJugador) =>
    [...Object.values(e.unidades), ...Object.values(e.ciudades)].some((o) => o.dueno === b && m.niebla[a]![indiceDeHex(m, o.posicion)!] === 2);
  return ve(x, y) || ve(y, x);
}

describe('conocidos', () => {
  it('crearPartida: conocidos iniciales = los que se ven con niebla 2, simétricos (60 partidas)', () => {
    const problemas: string[] = [];
    for (let s = 0; s < 30; s++) {
      for (const [tam, n] of [['pequeno', 3], ['mediano', 5]] as const) {
        const e = motor.crearPartida(configPartida(s, tam, n));
        for (const x of e.ordenJugadores) {
          for (const y of e.ordenJugadores) {
            if (x === y) continue;
            if (e.jugadores[x]!.conocidos.includes(y) !== seVen(e, x, y)) problemas.push(`${tam} ${s}: ${x}→${y}`);
          }
          if (e.jugadores[x]!.conocidos.includes(x)) problemas.push(`${tam} ${s}: ${x} se conoce a sí mismo`);
        }
      }
    }
    expect(problemas).toEqual([]);
  });

  it('al entrar en vista: jugador-conocido a los dos (jugador = X, otro = Y), tras los eventos de la acción; una sola vez', () => {
    const e = tableroRivales({ jugadores: 2, conocidos: false });
    const vision = datos.unidades['guerrero']!.vision;
    const a = hexCF(e, 3, 8);
    const b = hexCF(e, 3 + vision + 2, 8);
    expect(distancia(a, b)).toBe(vision + 2);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', a);
    ponerUnidad(e, 'u2', 'guerrero', 'j1', b);
    // Primer paso: queda a vision + 1 (aún no se ven).
    const paso1 = hexCF(e, 4, 8);
    const r1 = aplicar(e, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: paso1 });
    expect(eventosDe(r1.eventos, 'jugador-conocido')).toEqual([]);
    expect(r1.estado.jugadores['j0']!.conocidos).toEqual([]);
    // Segundo paso: a distancia vision → se conocen.
    const paso2 = hexCF(r1.estado, 5, 8);
    const r2 = aplicar(r1.estado, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: paso2 });
    expect(eventosDe(r2.eventos, 'jugador-conocido')).toEqual([
      { tipo: 'jugador-conocido', turno: 1, jugador: 'j0', lugar: null, otro: 'j1' },
      { tipo: 'jugador-conocido', turno: 1, jugador: 'j1', lugar: null, otro: 'j0' },
    ]);
    const tipos = r2.eventos.map((x) => x.tipo);
    expect(tipos.indexOf('unidad-movida')).toBeLessThan(tipos.indexOf('jugador-conocido'));
    expect(r2.estado.jugadores['j0']!.conocidos).toEqual(['j1']);
    expect(r2.estado.jugadores['j1']!.conocidos).toEqual(['j0']);
    // Ya conocidos: otra acción no repite el evento.
    const r3 = aplicar(r2.estado, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(eventosDe(r3.eventos, 'jugador-conocido')).toEqual([]);
  });
});

// -----------------------------------------------------------------------------
// eventoVisiblePara (reglas 1–4)
// -----------------------------------------------------------------------------

describe('eventoVisiblePara', () => {
  const e = tableroRivales({ jugadores: 3 });
  // j2 no conoce a nadie: los públicos le llegan igual.
  e.jugadores['j2']!.conocidos = [];
  const m = e.mundos['origen']!;
  const H2 = hexCF(e, 5, 5); // niebla 2 para j0
  const H1 = hexCF(e, 6, 5); // niebla 1 para j0
  const H0 = hexCF(e, 7, 5); // niebla 0 para j0
  for (const id of e.ordenJugadores) m.niebla[id] = m.casillas.map(() => 0);
  m.niebla['j0']![indiceDeHex(m, H2)!] = 2;
  m.niebla['j0']![indiceDeHex(m, H1)!] = 1;
  const lugar = (hex: typeof H2) => ({ mundo: 'origen', hex });
  const ve = (ev: Evento, yo: IdJugador) => apiE.eventoVisiblePara(datos, e, ev, yo);
  const cumbre = Object.values(datos.tecnologias).find((t) => t.esCumbre === true)!.id;
  const comun = Object.values(datos.tecnologias).find((t) => t.esCumbre !== true)!.id;
  const prog = { fraccion: 1, detalle: '', cerca: true };
  const fin = { estado: 'terminada', ganador: 'j1', via: 'puntuacion', turno: 40 } as const;

  it('1. públicos: los ven todos, también quien no conoce a nadie y sin lugar a la vista', () => {
    const publicos: Evento[] = [
      { tipo: 'guerra-declarada', turno: 1, jugador: 'j1', lugar: null, por: 'j0', contra: 'j1' },
      { tipo: 'paz-firmada', turno: 1, jugador: 'j0', lugar: null, entre: ['j0', 'j1'] },
      { tipo: 'tregua-terminada', turno: 1, jugador: null, lugar: null, entre: ['j0', 'j1'] },
      { tipo: 'victoria', turno: 1, jugador: 'j1', lugar: null, victoria: { jugador: 'j1', via: 'dominio', turno: 1 } },
      { tipo: 'partida-terminada', turno: 1, jugador: null, lugar: null, final: fin },
      { tipo: 'cerca-de-ganar', turno: 1, jugador: 'j1', lugar: null, quien: 'j1', via: 'ciencia', progreso: prog },
      { tipo: 'jugador-eliminado', turno: 1, jugador: 'j0', lugar: lugar(H0), eliminado: 'j0' },
      { tipo: 'tecnologia-completada', turno: 1, jugador: 'j1', lugar: null, tecnologia: cumbre },
    ];
    for (const ev of publicos) expect(ve(ev, 'j2'), ev.tipo).toBe(true);
    // Una tecnología que no es cumbre no es pública.
    expect(ve({ tipo: 'tecnologia-completada', turno: 1, jugador: 'j1', lugar: null, tecnologia: comun }, 'j2')).toBe(false);
  });

  it('2. personales, sin mirar niebla: jugador = yo; aviso/propuesta/rechazo hacia mí; ciudad mía capturada', () => {
    expect(ve({ tipo: 'unidad-destruida', turno: 1, jugador: 'j2', lugar: lugar(H0), unidad: 'u1', tipoUnidad: 'guerrero', dueno: 'j2' }, 'j2')).toBe(true);
    // jugador null para probar cada regla aparte de "jugador = yo".
    const avisada: Evento = { tipo: 'guerra-avisada', turno: 1, jugador: null, lugar: null, por: 'j1', contra: 'j2' };
    const propuesta: Evento = { tipo: 'paz-propuesta', turno: 1, jugador: null, lugar: null, por: 'j1', a: 'j2' };
    const rechazada: Evento = { tipo: 'paz-rechazada', turno: 1, jugador: null, lugar: null, por: 'j1', a: 'j2', automatica: true };
    const capturada: Evento = { tipo: 'ciudad-capturada', turno: 1, jugador: 'j1', lugar: lugar(H0), ciudad: 'c9', deJugador: 'j2' };
    for (const ev of [avisada, propuesta, rechazada, capturada]) {
      expect(ve(ev, 'j2'), ev.tipo).toBe(true);
      expect(ve(ev, 'j0'), `${ev.tipo} para un tercero`).toBe(false);
    }
  });

  it('3. a la vista: lugar con niebla 2 (no 1 ni 0); unidad-movida si alguna casilla del camino está en niebla 2', () => {
    const compra = (h: typeof H2): Evento => ({ tipo: 'compra', turno: 1, jugador: 'j1', lugar: lugar(h), que: 'unidad', id: 'guerrero', costo: 10 });
    expect([ve(compra(H2), 'j0'), ve(compra(H1), 'j0'), ve(compra(H0), 'j0')]).toEqual([true, false, false]);
    const movida = (camino: (typeof H2)[]): Evento => ({ tipo: 'unidad-movida', turno: 1, jugador: 'j1', lugar: lugar(H0), unidad: 'u5', camino });
    expect(ve(movida([H0, H2, H1]), 'j0')).toBe(true);
    expect(ve(movida([H0, H1]), 'j0')).toBe(false);
  });

  it('4. si no, false (sin lugar, de otro, no público)', () => {
    expect(ve({ tipo: 'ingresos', turno: 1, jugador: 'j1', lugar: null, ingreso: { comida: 1, oro: 1, ciencia: 1, cultura: 1 } }, 'j0')).toBe(false);
    expect(ve({ tipo: 'guerra-avisada', turno: 1, jugador: 'j1', lugar: null, por: 'j2', contra: 'j1' }, 'j0')).toBe(false);
  });

  // Contrato (I, 22 dic), regla 2: quien avisa o propone también ve su propio evento (por === yo).
  it('2b. el que avisa o propone ve su propio guerra-avisada / paz-propuesta (por === yo); un tercero no', () => {
    const avisada: Evento = { tipo: 'guerra-avisada', turno: 1, jugador: 'j2', lugar: null, por: 'j1', contra: 'j2' };
    const propuesta: Evento = { tipo: 'paz-propuesta', turno: 1, jugador: 'j2', lugar: null, por: 'j1', a: 'j2' };
    for (const ev of [avisada, propuesta]) {
      expect(ve(ev, 'j1'), `${ev.tipo} para quien lo hizo`).toBe(true);
      expect(ve(ev, 'j2'), `${ev.tipo} para quien lo recibe`).toBe(true);
      expect(ve(ev, 'j0'), `${ev.tipo} para un tercero`).toBe(false);
    }
    // Y con los eventos reales que da el motor (jugador = contra / a, no el que avisa).
    const g = base3();
    const r = aplicar(g, { tipo: 'avisar-guerra', jugador: 'j0', contra: 'j1' });
    const ev = eventosDe(r.eventos, 'guerra-avisada')[0]!;
    expect(ev.jugador).toBe('j1');
    expect([apiE.eventoVisiblePara(datos, r.estado, ev, 'j0'), apiE.eventoVisiblePara(datos, r.estado, ev, 'j2')]).toEqual([true, false]);
    const w = base3();
    ponerRelacion(w, 'j0', 'j1', 'guerra');
    const r2 = aplicar(w, { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' });
    const ev2 = eventosDe(r2.eventos, 'paz-propuesta')[0]!;
    expect([apiE.eventoVisiblePara(datos, r2.estado, ev2, 'j0'), apiE.eventoVisiblePara(datos, r2.estado, ev2, 'j1'), apiE.eventoVisiblePara(datos, r2.estado, ev2, 'j2')]).toEqual([true, true, false]);
  });
});
