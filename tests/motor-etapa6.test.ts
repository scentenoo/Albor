// Pruebas rápidas del motor para la etapa 6 (docs/contratos.md → "Pulir y crónica"): hitos nuevos (M1),
// foto final a media ronda sin turnos repetidos (M2), guardado.ts (M3) y cronica.ts (M4).
// Las escribe motor; pruebas-balance suma las suyas aparte.
import { describe, expect, it } from 'vitest';
import * as cronica from '../src/engine/cronica.ts';
import * as guardado from '../src/engine/guardado.ts';
import { jugarTurno } from '../src/engine/ai/index.ts';
import { eventoVisiblePara } from '../src/engine/eventos.ts';
import { VERSION_FORMATO } from '../src/engine/motor.ts';
import type { Accion, ApiCronica, ApiGuardado, DatosJuego, EstadoJuego, Evento, SoloLectura } from '../src/engine/types.ts';
import { aplicar, copia, datos, eventosDe, motor, ponerUnidad, hexCF, reglas } from './utiles/partidas.ts';
import { hastaTurnoDe, ponerCapitales, ponerRelacion, tableroRivales } from './utiles/rivales.ts';
import { configIA, topeTurnos } from './utiles/ia.ts';

const apiC: ApiCronica = cronica; // forma de las Api comprobada por tsc
const apiG: ApiGuardado = guardado;

const TEC = reglas.horizonte.tecnologiaRequerida;
const META_P = datos.reglasPorTamano.pequeno.etapasHorizonte;
const DANADA = 'La partida guardada está dañada y no se puede abrir.';
const contenido = (id: string): string => `La partida guardada usa contenido que este juego ya no tiene (${id}) y no se puede abrir.`;

/** 2 jugadores con capitales y Academias a una etapa de ganar por Ciencia (pequeño). */
function cienciaListo(seguir: boolean): EstadoJuego {
  const e = tableroRivales({ jugadores: 2, seguirTrasVictoria: seguir });
  ponerCapitales(e);
  for (const [id, c] of [['j0', 'c1'], ['j1', 'c2']] as const) {
    e.ciudades[c]!.especializacion = 'academia';
    e.ciudades[c]!.etapasHorizonte = META_P - 1;
    e.jugadores[id]!.tecnologiasConocidas.push(TEC);
    e.jugadores[id]!.oro = 5000;
  }
  return e;
}
const comprarEtapa = (jugador: string, ciudad: string): Accion => ({ tipo: 'comprar-etapa-horizonte', jugador, ciudad });

/** Turnos de las fotos: en orden estrictamente creciente (nunca dos iguales). */
function turnosEnOrden(e: SoloLectura<EstadoJuego>): boolean {
  const t = e.cronica.turnos.map((f) => f.turno);
  return t.every((x, i) => i === 0 || x > t[i - 1]!);
}

/** Una partida pequeña de 2 IA hasta el final (determinista: misma semilla, misma partida). */
function partidaIA(semilla: number): SoloLectura<EstadoJuego> {
  let e: SoloLectura<EstadoJuego> = motor.crearPartida(configIA(semilla, 'pequeno', 2));
  const tope = topeTurnos(e);
  for (let k = 0; k < tope && e.final.estado !== 'terminada'; k++) e = jugarTurno(motor, e, e.jugadorActivo).estado;
  return e;
}

// -----------------------------------------------------------------------------
// M1: hitos nuevos
// -----------------------------------------------------------------------------

describe('M1: hitos nuevos (guerra, paz, cerca de ganar, etapa del Horizonte)', () => {
  it('guerra-declarada y paz-firmada entran a cronica.hitos (copia igual al evento)', () => {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    const r1 = aplicar(e, { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' });
    const guerra = eventosDe(r1.eventos, 'guerra-declarada');
    expect(guerra).toHaveLength(1);
    expect(r1.estado.cronica.hitos.filter((h) => h.tipo === 'guerra-declarada')).toEqual(guerra);
    const r2 = aplicar(r1.estado, { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' });
    expect(r2.estado.cronica.hitos.some((h) => h.tipo === 'paz-propuesta')).toBe(false); // propuesta no es hito
    const s = hastaTurnoDe(r2.estado, 'j1');
    const r3 = aplicar(s, { tipo: 'responder-paz', jugador: 'j1', de: 'j0', acepta: true });
    const paz = eventosDe(r3.eventos, 'paz-firmada');
    expect(paz).toHaveLength(1);
    expect(r3.estado.cronica.hitos.filter((h) => h.tipo === 'paz-firmada')).toEqual(paz);
  });

  it('la compra de una etapa del Horizonte y el cerca-de-ganar entran; una compra de unidad no', () => {
    const e = cienciaListo(true);
    e.ciudades['c1']!.etapasHorizonte = 0;
    const r = aplicar(e, comprarEtapa('j0', 'c1'));
    const tipos = r.estado.cronica.hitos.map((h) => h.tipo);
    expect(tipos).toContain('compra');
    expect(tipos).toContain('cerca-de-ganar');
    const compra = r.estado.cronica.hitos.find((h) => h.tipo === 'compra');
    expect(compra).toMatchObject({ que: 'etapa-horizonte', id: 'c1' });
    // Compra de unidad en c2 (otra ciudad, j1): evento compra, pero no hito.
    const s = hastaTurnoDe(r.estado, 'j1');
    const antes = s.cronica.hitos.length;
    const r2 = aplicar(s, { tipo: 'comprar-unidad', jugador: 'j1', ciudad: 'c2', tipoUnidad: 'guerrero' });
    expect(eventosDe(r2.eventos, 'compra').map((x) => x.que)).toEqual(['unidad']);
    expect(r2.estado.cronica.hitos.slice(antes).some((h) => h.tipo === 'compra')).toBe(false);
  });
});

// -----------------------------------------------------------------------------
// M2: foto final a media ronda, nunca dos fotos con el mismo turno
// -----------------------------------------------------------------------------

describe('M2: foto del turno en curso al terminar a media ronda', () => {
  it('victoria por Ciencia con seguirTrasVictoria false en el turno 1: deja la foto del turno 1 (antes no había)', () => {
    const e = cienciaListo(false);
    expect(e.cronica.turnos).toEqual([]);
    const r = aplicar(e, comprarEtapa('j0', 'c1'));
    expect(r.estado.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'ciencia', turno: 1 });
    expect(r.estado.cronica.turnos.map((f) => f.turno)).toEqual([1]);
    // La foto ya incluye la etapa nueva y la victoria (puntos del estado al terminar).
    expect(r.estado.cronica.turnos[0]!.porJugador['j0']!.puntos).toBe(motor.puntos(r.estado, 'j0'));
    // Mismos eventos que antes: victoria y luego partida-terminada, uno de cada uno.
    const t = r.eventos.map((x) => x.tipo);
    expect(t.filter((x) => x === 'partida-terminada')).toHaveLength(1);
    expect(t.indexOf('victoria')).toBeLessThan(t.indexOf('partida-terminada'));
  });

  it('a media ronda de un turno posterior: una sola foto de ese turno, en orden', () => {
    let e: SoloLectura<EstadoJuego> = cienciaListo(false);
    e = hastaTurnoDe(e, 'j1'); // j1 juega en el turno 1 (aún sin foto)
    e = hastaTurnoDe(e, 'j1', true); // ronda 1 cerrada (foto 1); turno 2, j1
    expect(e.cronica.turnos.map((f) => f.turno)).toEqual([1]);
    const r = aplicar(e, comprarEtapa('j1', 'c2'));
    expect(r.estado.final).toMatchObject({ estado: 'terminada', ganador: 'j1', turno: 2 });
    expect(r.estado.cronica.turnos.map((f) => f.turno)).toEqual([1, 2]);
  });

  it('al límite (cierre de ronda) sigue habiendo una sola foto del último turno', () => {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    e.turno = e.limiteTurnos;
    const r1 = aplicar(e, { tipo: 'terminar-turno', jugador: 'j0' });
    const r2 = aplicar(r1.estado, { tipo: 'terminar-turno', jugador: 'j1' });
    expect(r2.estado.final.estado).toBe('terminada');
    expect(r2.estado.cronica.turnos.map((f) => f.turno)).toEqual([e.limiteTurnos]);
  });

  it('al caer el único humano a media ronda: una foto de ese turno', () => {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    delete e.ciudades['c1'];
    e.jugadores['j0']!.capitalOriginal = null;
    for (const c of e.mundos['origen']!.casillas) if (c.dueno === 'j0') Object.assign(c, { dueno: null, ciudadDuena: null });
    const pos = hexCF(e, 6, 8);
    ponerUnidad(e, 'u1', 'explorador', 'j0', pos, { vida: 1 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', { q: pos.q + 1, r: pos.r });
    ponerRelacion(e, 'j0', 'j1', 'guerra');
    const s = hastaTurnoDe(e, 'j1');
    const r = aplicar(s, { tipo: 'atacar', jugador: 'j1', unidad: 'u2', objetivo: pos });
    expect(r.estado.final.estado).toBe('terminada');
    expect(r.estado.cronica.turnos.map((f) => f.turno)).toEqual([1]);
  });

  it('partida de 2 IA hasta el final: fotos en orden, sin turnos repetidos, la última del turno final', () => {
    const e = partidaIA(11);
    expect(e.final.estado).toBe('terminada');
    expect(turnosEnOrden(e)).toBe(true);
    if (e.final.estado === 'terminada') expect(e.cronica.turnos.at(-1)!.turno).toBe(e.turno);
  });
});

// -----------------------------------------------------------------------------
// M3: guardado
// -----------------------------------------------------------------------------

describe('M3: serializar y cargarPartida', () => {
  const inicio = motor.crearPartida(configIA(3, 'pequeno', 2));

  it('ida y vuelta: ok, sin aviso, estado igual; seguir jugando da lo mismo', () => {
    // Unos turnos de IA para que haya de todo (unidades, ciudades, fotos, hitos).
    let e: SoloLectura<EstadoJuego> = inicio;
    for (let k = 0; k < 12; k++) e = jugarTurno(motor, e, e.jugadorActivo).estado;
    const texto = apiG.serializar(e);
    expect(texto).toBe(JSON.stringify(e));
    expect(apiG.serializar(e)).toBe(texto); // igual estado → igual texto
    const r = apiG.cargarPartida(datos, texto);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.aviso).toBeNull();
    expect(r.estado).toEqual(e);
    let a = e;
    let b = r.estado;
    for (let k = 0; k < 6; k++) {
      a = jugarTurno(motor, a, a.jugadorActivo).estado;
      b = jugarTurno(motor, b, b.jugadorActivo).estado;
    }
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('1–2: JSON roto, no objeto plano o versión no entera → dañada', () => {
    for (const t of ['', '{', 'null', '[]', '3', '"hola"', '{}', '{"versionFormato":"6"}', '{"versionFormato":6.5}']) {
      expect(apiG.cargarPartida(datos, t), t).toEqual({ ok: false, motivo: DANADA });
    }
  });

  it('3: otra versión del formato → mensaje con los dos números', () => {
    const e = copia(inicio);
    e.versionFormato = 5;
    expect(apiG.cargarPartida(datos, JSON.stringify(e))).toEqual({
      ok: false,
      motivo: `Esta partida es de otra versión del juego (formato 5; ahora es ${VERSION_FORMATO}) y no se puede abrir. Empieza una nueva.`,
    });
  });

  it('4: forma mínima (claves de más o de menos, orden vacío, activo ajeno, casillas o niebla de otro largo, crónica sin arreglos)', () => {
    const casos: ((e: EstadoJuego & Record<string, unknown>) => void)[] = [
      (e) => { e['extra'] = 1; },
      (e) => { delete (e as Partial<EstadoJuego>).diplomacia; },
      (e) => { e.ordenJugadores = []; },
      (e) => { e.ordenJugadores = [...e.ordenJugadores, 'j9']; },
      (e) => { e.jugadorActivo = 'j9'; },
      (e) => { e.mundos = {}; },
      (e) => { e.mundos['origen']!.casillas.pop(); },
      (e) => { e.mundos['origen']!.niebla['j1']!.push(0); },
      (e) => { delete e.mundos['origen']!.niebla['j1']; },
      (e) => { (e.cronica as unknown as Record<string, unknown>)['hitos'] = {}; },
      (e) => { (e.jugadores as unknown as Record<string, unknown>)['j0'] = null; },
    ];
    casos.forEach((cambiar, k) => {
      const e = copia(inicio) as EstadoJuego & Record<string, unknown>;
      cambiar(e);
      expect(apiG.cargarPartida(datos, JSON.stringify(e)), `caso ${k}`).toEqual({ ok: false, motivo: DANADA });
    });
  });

  it('5: el primer id de datos que falta, en el orden de campos del contrato', () => {
    const e = copia(inicio);
    const j0 = e.jugadores['j0']!;
    const uid = Object.keys(e.unidades)[0]!;
    // Todos mal a la vez: se arregla uno por uno y cambia el mensaje.
    j0.pueblo = 'pueblo-x';
    j0.personalidad = 'sabia' as never;
    e.unidades[uid]!.tipo = 'dragon';
    const cas = e.mundos['origen']!.casillas;
    cas[5]!.terreno = 'lava';
    cas[6]!.recurso = 'mitril';
    cas[7]!.mejora = 'torre-x';
    j0.tecnologiasConocidas.push('tec-x');
    j0.tecnologiasAparecidas.push('tec-y');
    j0.inspiraciones.push('tec-z');
    j0.investigacionActual = 'tec-w';
    const motivo = (): string => {
      const r = apiG.cargarPartida(datos, JSON.stringify(e));
      return r.ok ? 'ok' : r.motivo;
    };
    const vistos: string[] = [];
    const original = copia(inicio);
    vistos.push(motivo()); j0.pueblo = original.jugadores['j0']!.pueblo;
    vistos.push(motivo()); j0.personalidad = original.jugadores['j0']!.personalidad;
    vistos.push(motivo()); e.unidades[uid]!.tipo = original.unidades[uid]!.tipo;
    vistos.push(motivo()); cas[5]!.terreno = original.mundos['origen']!.casillas[5]!.terreno;
    vistos.push(motivo()); cas[6]!.recurso = null;
    vistos.push(motivo()); cas[7]!.mejora = null;
    vistos.push(motivo()); j0.tecnologiasConocidas.pop();
    vistos.push(motivo()); j0.tecnologiasAparecidas.pop();
    vistos.push(motivo()); j0.inspiraciones.pop();
    vistos.push(motivo()); j0.investigacionActual = null;
    expect(vistos).toEqual(['pueblo-x', 'sabia', 'dragon', 'lava', 'mitril', 'torre-x', 'tec-x', 'tec-y', 'tec-z', 'tec-w'].map(contenido));
    expect(motivo()).toBe('ok');
  });

  it('5: edificio de ciudad que ya no existe; "constructor" no cuenta como id', () => {
    let e: SoloLectura<EstadoJuego> = inicio;
    for (let k = 0; k < 8 && Object.keys(e.ciudades).length === 0; k++) e = jugarTurno(motor, e, e.jugadorActivo).estado;
    const f = copia(e);
    const cid = Object.keys(f.ciudades)[0]!;
    f.ciudades[cid]!.edificios.push('constructor');
    expect(apiG.cargarPartida(datos, JSON.stringify(f))).toEqual({ ok: false, motivo: contenido('constructor') });
  });

  it('6: con otra versionDatos carga con aviso', () => {
    const e = copia(inicio);
    e.versionDatos = 'viejo-1';
    const r = apiG.cargarPartida(datos, JSON.stringify(e));
    expect(r).toMatchObject({ ok: true, aviso: 'Esta partida se guardó con otros datos del juego (viejo-1); algunos números pueden haber cambiado.' });
    const otros = { ...datos, version: 'otra' } as DatosJuego;
    const r2 = apiG.cargarPartida(otros, JSON.stringify(inicio));
    expect(r2.ok && r2.aviso).toContain(`(${inicio.versionDatos})`);
  });

  it('nunca lanza con textos al azar ni con estados recortados', () => {
    const base = JSON.stringify(inicio);
    let x = 12345;
    const azar = (): number => {
      // Generador propio de la prueba (congruencial), determinista.
      x = (x * 1103515245 + 12345) % 2147483648;
      return x / 2147483648;
    };
    for (let k = 0; k < 300; k++) {
      const corte = Math.floor(azar() * base.length);
      const t = k % 3 === 0 ? base.slice(0, corte) : k % 3 === 1 ? base.slice(0, corte) + base.slice(corte + 1 + Math.floor(azar() * 20)) : String.fromCharCode(...Array.from({ length: 30 }, () => 32 + Math.floor(azar() * 90)));
      expect(() => apiG.cargarPartida(datos, t)).not.toThrow();
    }
    // Campos con tipos raros (no texto donde va un id, null donde va un objeto).
    const raros: ((e: EstadoJuego) => void)[] = [
      (e) => { (e.jugadores['j0'] as unknown as Record<string, unknown>)['pueblo'] = 7; },
      (e) => { (e.jugadores['j0'] as unknown as Record<string, unknown>)['tecnologiasConocidas'] = 'x'; },
      (e) => { (e as unknown as Record<string, unknown>)['unidades'] = null; },
      (e) => { (e.mundos['origen']!.casillas as unknown[])[0] = null; },
    ];
    for (const cambiar of raros) {
      const e = copia(inicio);
      cambiar(e);
      expect(apiG.cargarPartida(datos, JSON.stringify(e))).toEqual({ ok: false, motivo: DANADA });
    }
  });
});

// -----------------------------------------------------------------------------
// M4: cronica.ts
// -----------------------------------------------------------------------------

/** Evento de prueba con lo mínimo (turno, jugador, lugar null). */
function ev(turno: number, jugador: string | null, resto: Record<string, unknown>): Evento {
  return { turno, jugador, lugar: null, ...resto } as Evento;
}

describe('M4: momentosClave', () => {
  const cumbre = Object.values(datos.tecnologias).find((t) => t.esCumbre === true)!.id;
  const comun = Object.values(datos.tecnologias).find((t) => t.esCumbre !== true)!.id;

  /** Estado terminado con los hitos dados (la partida terminada ve todo). */
  function conHitos(hitos: Evento[], terminada = true): EstadoJuego {
    const e = tableroRivales({ jugadores: 3, conocidos: false });
    ponerCapitales(e);
    e.cronica.hitos = hitos;
    e.final = terminada ? { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 9 } : { estado: 'en-curso' };
    return e;
  }

  it('descarta lo del contrato y deja solo la primera ciudad de cada jugador y las cumbres', () => {
    const hitos = [
      ev(1, 'j0', { tipo: 'ciudad-fundada', ciudad: 'c1' }),
      ev(2, 'j0', { tipo: 'ciudad-fundada', ciudad: 'c4' }),
      ev(2, 'j1', { tipo: 'ciudad-fundada', ciudad: 'c2' }),
      ev(3, 'j0', { tipo: 'ciudad-especializada', ciudad: 'c1', especializacion: 'forja' }),
      ev(3, 'j1', { tipo: 'asentamiento-sumado', asentamiento: 'a1', ciudad: 'c5' }),
      ev(4, 'j0', { tipo: 'tecnologia-completada', tecnologia: comun }),
      ev(5, 'j0', { tipo: 'tecnologia-completada', tecnologia: cumbre }),
      ev(6, 'j0', { tipo: 'compra', que: 'etapa-horizonte', id: 'c1', costo: 9 }),
      ev(6, 'j0', { tipo: 'compra', que: 'unidad', id: 'u9', costo: 9 }),
      ev(9, null, { tipo: 'partida-terminada', final: { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 9 } }),
    ];
    const e = conHitos(hitos);
    const m = apiC.momentosClave(datos, e, 'j0');
    expect(m).toEqual([hitos[0], hitos[2], hitos[6], hitos[7]]);
    expect(m[0]).toBe(e.cronica.hitos[0]); // los mismos objetos
  });

  it('prioridad: con max 3 quedan victoria, captura y la más reciente de prioridad 3, en el orden original', () => {
    const hitos = [
      ev(1, 'j0', { tipo: 'ciudad-fundada', ciudad: 'c1' }),
      ev(2, 'j0', { tipo: 'guerra-declarada', por: 'j0', contra: 'j1' }),
      ev(3, 'j0', { tipo: 'ciudad-capturada', ciudad: 'c2', deJugador: 'j1' }),
      ev(4, 'j1', { tipo: 'paz-firmada', entre: ['j0', 'j1'] }),
      ev(5, 'j0', { tipo: 'victoria', victoria: { jugador: 'j0', via: 'dominio', turno: 5 } }),
    ];
    const e = conHitos(hitos);
    expect(apiC.momentosClave(datos, e, 'j0', 3)).toEqual([hitos[2], hitos[3], hitos[4]]);
    expect(apiC.momentosClave(datos, e, 'j0', 0)).toEqual([]);
    expect(apiC.momentosClave(datos, e, 'j0').length).toBe(5);
  });

  it('nunca más de 12 por defecto', () => {
    const hitos = Array.from({ length: 30 }, (_, k) => ev(k + 1, 'j0', { tipo: 'guerra-declarada', por: 'j0', contra: 'j1' }));
    const m = apiC.momentosClave(datos, conHitos(hitos), 'j0');
    expect(m).toEqual(hitos.slice(18)); // los 12 más recientes (empate de prioridad)
  });

  it('en curso: solo lo que el jugador puede saber (eventoVisiblePara); terminada: todo', () => {
    // La primera ciudad de j1, sin lugar: no es pública ni de j0, así que j0 no la ve en curso.
    const hitos = [ev(2, 'j1', { tipo: 'ciudad-fundada', ciudad: 'c2' })];
    const enCurso = conHitos(hitos, false);
    expect(eventoVisiblePara(datos, enCurso, hitos[0]!, 'j0')).toBe(false);
    expect(apiC.momentosClave(datos, enCurso, 'j0')).toEqual([]);
    // j1 sí la ve (es suya).
    expect(apiC.momentosClave(datos, enCurso, 'j1')).toEqual(hitos);
    expect(apiC.momentosClave(datos, conHitos(hitos, true), 'j0')).toEqual(hitos);
  });
});

describe('M4: turnoDecisivo', () => {
  function base(): EstadoJuego {
    const e = tableroRivales({ jugadores: 2 });
    ponerCapitales(e);
    return e;
  }
  const foto = (turno: number, p0: number, p1: number) => ({
    turno,
    porJugador: {
      j0: { poblacion: 0, ciencia: 0, oro: 0, cultura: 0, tesoro: 0, territorio: 0, fuerzaMilitar: 0, ciudades: 0, tecnologias: 0, puntos: p0 },
      j1: { poblacion: 0, ciencia: 0, oro: 0, cultura: 0, tesoro: 0, territorio: 0, fuerzaMilitar: 0, ciudades: 0, tecnologias: 0, puntos: p1 },
    },
  });

  it('en curso → null', () => {
    expect(apiC.turnoDecisivo(base())).toBeNull();
  });

  it('puntuación: desde la primera foto tras la que el ganador nunca soltó el primer lugar (estricto)', () => {
    const e = base();
    e.cronica.turnos = [foto(1, 5, 5), foto(2, 6, 7), foto(3, 8, 7), foto(4, 9, 8), foto(5, 12, 8)];
    e.final = { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 5 };
    expect(apiC.turnoDecisivo(e)).toEqual({ turno: 3, razon: 'lider-desde' });
    // Empate en la última foto (desempatado por orden): la victoria misma.
    e.cronica.turnos = [foto(1, 5, 4), foto(2, 7, 7)];
    e.final = { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 2 };
    expect(apiC.turnoDecisivo(e)).toEqual({ turno: 2, razon: 'victoria' });
  });

  it('dominio/ciencia: el primer cerca-de-ganar del ganador por esa vía; si no hay, la victoria', () => {
    const e = base();
    e.cronica.hitos = [
      ev(3, 'j1', { tipo: 'cerca-de-ganar', quien: 'j1', via: 'ciencia', progreso: { fraccion: 0.5, detalle: '', cerca: true } }),
      ev(4, 'j0', { tipo: 'cerca-de-ganar', quien: 'j0', via: 'dominio', progreso: { fraccion: 0.8, detalle: '', cerca: true } }),
      ev(6, 'j0', { tipo: 'cerca-de-ganar', quien: 'j0', via: 'ciencia', progreso: { fraccion: 0.5, detalle: '', cerca: true } }),
    ];
    e.final = { estado: 'ganada', ganador: 'j0', via: 'ciencia', turno: 8 };
    expect(apiC.turnoDecisivo(e)).toEqual({ turno: 6, razon: 'cerca-de-ganar' });
    e.final = { estado: 'terminada', ganador: 'j0', via: 'dominio', turno: 9 };
    expect(apiC.turnoDecisivo(e)).toEqual({ turno: 4, razon: 'cerca-de-ganar' });
    e.cronica.hitos = [];
    expect(apiC.turnoDecisivo(e)).toEqual({ turno: 9, razon: 'victoria' });
  });

  it('partida de 2 IA: hay turno decisivo y a lo sumo 12 momentos clave', () => {
    const e = partidaIA(11);
    const d = apiC.turnoDecisivo(e);
    expect(d).not.toBeNull();
    expect(d!.turno).toBeGreaterThanOrEqual(1);
    expect(d!.turno).toBeLessThanOrEqual(e.turno);
    const m = apiC.momentosClave(datos, e, e.ordenJugadores[0]!);
    expect(m.length).toBeLessThanOrEqual(12);
    expect(m.every((h) => e.cronica.hitos.includes(h as Evento))).toBe(true);
  });
});

// -----------------------------------------------------------------------------
// Decisión I (etapa 6): sin 'cerca-de-ganar' con ganador; 'partida-terminada' es el último hito
// -----------------------------------------------------------------------------

/** Pequeño de 3 IA hasta el final (como la partida donde pruebas-balance vio la falla). */
function partida3IA(semilla: number): SoloLectura<EstadoJuego> {
  let e: SoloLectura<EstadoJuego> = motor.crearPartida(configIA(semilla, 'pequeno', 3));
  const tope = topeTurnos(e);
  for (let k = 0; k < tope && e.final.estado !== 'terminada'; k++) e = jugarTurno(motor, e, e.jugadorActivo).estado;
  return e;
}

/** ¿'partida-terminada' aparece una sola vez y es el último hito? */
function terminadaAlFinal(e: SoloLectura<EstadoJuego>): boolean {
  const tipos = e.cronica.hitos.map((h) => h.tipo);
  return tipos.filter((t) => t === 'partida-terminada').length === 1 && tipos[tipos.length - 1] === 'partida-terminada';
}

describe('I: tras la victoria no hay cerca-de-ganar y partida-terminada cierra la crónica', () => {
  it('pequeño 3 IA semilla 3: ningún cerca-de-ganar después de partida-terminada', () => {
    const e = partida3IA(3);
    expect(e.final.estado).toBe('terminada');
    expect(terminadaAlFinal(e)).toBe(true);
    // Ni siquiera en el mismo turno de la victoria (antes salía uno por Puntuación en el turno 40).
    const iVictoria = e.cronica.hitos.findIndex((h) => h.tipo === 'victoria');
    expect(e.cronica.hitos.slice(iVictoria).some((h) => h.tipo === 'cerca-de-ganar')).toBe(false);
    const m = cronica.momentosClave(datos, e, e.ordenJugadores[0]!);
    const iV = m.findIndex((h) => h.tipo === 'victoria');
    expect(m.slice(iV).some((h) => h.tipo === 'cerca-de-ganar')).toBe(false);
  }, 60_000);

  it('en general: partida-terminada es el último hito (pequeño 3 IA y 2 IA, varias semillas)', () => {
    for (const s of [1, 2, 4]) expect(terminadaAlFinal(partida3IA(s)), `3 IA semilla ${s}`).toBe(true);
    for (const s of [5, 11]) expect(terminadaAlFinal(partidaIA(s)), `2 IA semilla ${s}`).toBe(true);
  }, 120_000);

  it("con seguirTrasVictoria true ('ganada') tampoco sale cerca-de-ganar tras la victoria", () => {
    const e = cienciaListo(true);
    const r = aplicar(e, comprarEtapa('j0', 'c1'));
    expect(r.estado.final.estado).toBe('ganada');
    expect(r.eventos.some((x) => x.tipo === 'cerca-de-ganar')).toBe(false);
    // j1 sigue a una etapa de la meta: al pasar turnos tampoco se le marca "cerca".
    const s = hastaTurnoDe(r.estado, 'j1');
    expect(s.cronica.hitos.some((h) => h.tipo === 'cerca-de-ganar')).toBe(false);
  });

  it('con victoria a media ronda (seguirTrasVictoria false) el último hito es partida-terminada', () => {
    const r = aplicar(cienciaListo(false), comprarEtapa('j0', 'c1'));
    expect(terminadaAlFinal(r.estado)).toBe(true);
    expect(r.eventos.some((x) => x.tipo === 'cerca-de-ganar')).toBe(false);
  });
});
