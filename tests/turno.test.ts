// Cierre del turno (docs/contratos.md → "Cierre del turno", orden exacto), crecimiento y niveles,
// especialización, curación, investigación, fin de la partida al límite, puntos y RegistroTurno.
import { describe, expect, it } from 'vitest';
import { distancia, hexesEnRadio } from '../src/engine/hex.ts';
import { rendimientoCiudad } from '../src/engine/rendimiento.ts';
import type { EstadoJuego } from '../src/engine/types.ts';
import {
  aplicar,
  casilla,
  configPartida,
  copia,
  datos,
  eventosDe,
  hexCF,
  motor,
  ponerCiudad,
  ponerUnidad,
  redondear,
  reglas,
  rechazo,
  tableroLimpio,
  terminar,
} from './utiles/partidas.ts';

const umbral = (poblacion: number): number => reglas.comidaParaCrecer.base + reglas.comidaParaCrecer.porPoblacion * poblacion;

/** 1 jugador con una ciudad c1 en el centro (población `pob`) y lo que pida `extra`. */
function conCiudad(pob = 1, extra: Parameters<typeof ponerCiudad>[4] = {}): EstadoJuego {
  const e = tableroLimpio({ jugadores: 1 });
  ponerCiudad(e, 'c1', 'j0', hexCF(e, 7, 8), { poblacion: pob, ...extra });
  return e;
}

describe('cierre del turno: orden y eventos', () => {
  it('orden exacto: crecer → subir nivel (por ciudad, por id) → ingresos → tecnología → turno-iniciado', () => {
    const e = tableroLimpio({ jugadores: 1 });
    // c2 antes que c10 (id numérico, no alfabético). Ambas crecen; c2 además sube a nivel 3.
    ponerCiudad(e, 'c10', 'j0', hexCF(e, 3, 3), { poblacion: 1, comida: 500 });
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 10, 10), { poblacion: 4, comida: 500 });
    e.jugadores['j0']!.investigacionActual = 'surcos-y-semillas';
    e.jugadores['j0']!.progresoInvestigacion = 1000;
    const { estado, eventos } = terminar(e);
    expect(eventos.map((x) => `${x.tipo}${'ciudad' in x ? ':' + String(x.ciudad) : ''}`)).toEqual([
      'ciudad-crecio:c2',
      'ciudad-subio-nivel:c2',
      'ciudad-crecio:c10',
      'ingresos',
      'tecnologia-completada',
      'turno-iniciado',
    ]);
    // Los del cierre llevan el turno que se cerró; turno-iniciado, el nuevo.
    expect(eventos.slice(0, -1).every((x) => x.turno === 1)).toBe(true);
    expect(eventos.at(-1)).toMatchObject({ tipo: 'turno-iniciado', turno: 2, jugador: 'j0' });
    expect(estado.turno).toBe(2);
    // tecnologia-completada es un hito.
    expect(estado.cronica.hitos.map((h) => h.tipo)).toContain('tecnologia-completada');
  });

  it('evento ingresos aunque no haya nada (sin ciudades): todo 0', () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 5, 5));
    const { estado, eventos } = terminar(e);
    expect(eventosDe(eventos, 'ingresos')).toEqual([expect.objectContaining({ ingreso: { comida: 0, oro: 0, ciencia: 0, cultura: 0 }, jugador: 'j0' })]);
    expect(estado.jugadores['j0']!.ultimoIngreso).toEqual({ comida: 0, oro: 0, ciencia: 0, cultura: 0 });
  });

  it('ingresos al CERRAR: oro y cultura al jugador, ciencia a la barra, comida a la ciudad (lo de rendimientoCiudad)', () => {
    const e = conCiudad(2);
    casilla(e, hexCF(e, 8, 8)).rio = true;
    const j = e.jugadores['j0']!;
    j.oro = 7;
    j.cultura = 3;
    j.progresoInvestigacion = 2;
    const r = rendimientoCiudad(datos, e, 'c1').total;
    const { estado, eventos } = terminar(e);
    const j1 = estado.jugadores['j0']!;
    expect(j1.oro).toBe(7 + r.oro);
    expect(j1.cultura).toBe(3 + r.cultura);
    expect(j1.progresoInvestigacion).toBe(2 + r.ciencia);
    expect(estado.ciudades['c1']!.comida).toBe(r.comida); // no creció: 0 + comida < umbral
    expect(j1.ultimoIngreso).toEqual(r);
    expect(eventosDe(eventos, 'ingresos')[0]!.ingreso).toEqual(r);
    // P-2 y P-14: sin consumo de comida ni mantenimiento de unidades.
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    expect(terminar(e).estado.jugadores['j0']!.oro).toBe(7 + r.oro);
  });

  it('ultimoIngreso suma todas las ciudades (comida incluida)', () => {
    const e = conCiudad(1);
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 2, 2), { poblacion: 3 });
    const a = rendimientoCiudad(datos, e, 'c1').total;
    const b = rendimientoCiudad(datos, e, 'c2').total;
    const { estado } = terminar(e);
    expect(estado.jugadores['j0']!.ultimoIngreso).toEqual({ comida: a.comida + b.comida, oro: a.oro + b.oro, ciencia: a.ciencia + b.ciencia, cultura: a.cultura + b.cultura });
  });
});

describe('crecimiento y niveles', () => {
  it('crece si comida ≥ base + porPoblacion × población; lo que sobra queda', () => {
    const e = conCiudad(1, { comida: umbral(1) - 1 });
    const r = rendimientoCiudad(datos, e, 'c1').total;
    const { estado, eventos } = terminar(e);
    expect(estado.ciudades['c1']!.poblacion).toBe(2);
    expect(estado.ciudades['c1']!.comida).toBe(umbral(1) - 1 + r.comida - umbral(1));
    expect(eventosDe(eventos, 'ciudad-crecio')).toEqual([expect.objectContaining({ ciudad: 'c1', poblacion: 2 })]);
  });

  it('no crece con un punto menos del umbral', () => {
    const e = conCiudad(1);
    const r = rendimientoCiudad(datos, e, 'c1').total;
    e.ciudades['c1']!.comida = umbral(1) - r.comida - 1;
    const { estado, eventos } = terminar(e);
    expect(estado.ciudades['c1']!.poblacion).toBe(1);
    expect(estado.ciudades['c1']!.comida).toBe(umbral(1) - 1);
    expect(eventosDe(eventos, 'ciudad-crecio')).toEqual([]);
  });

  it('una vez por turno como máximo, aunque sobre comida para dos', () => {
    const e = conCiudad(1, { comida: 10_000 });
    const r = rendimientoCiudad(datos, e, 'c1').total;
    const { estado } = terminar(e);
    expect(estado.ciudades['c1']!.poblacion).toBe(2);
    expect(estado.ciudades['c1']!.comida).toBe(10_000 + r.comida - umbral(1));
  });

  it('nivel = mayor n con poblacionPorNivel[n] ≤ población; al llegar a nivel 3 avisa puedeEspecializar', () => {
    const p3 = reglas.poblacionPorNivel[3]!; // población del nivel 3
    const e = conCiudad(p3 - 1, { comida: 10_000 });
    expect(e.ciudades['c1']!.nivel).toBe(2);
    const { estado, eventos } = terminar(e);
    expect(estado.ciudades['c1']).toMatchObject({ poblacion: p3, nivel: 3 });
    expect(eventosDe(eventos, 'ciudad-subio-nivel')).toEqual([expect.objectContaining({ ciudad: 'c1', nivel: 3, puedeEspecializar: true })]);
  });

  it('con especialización ya elegida, subir de nivel no ofrece especializar', () => {
    const p5 = reglas.poblacionPorNivel[5]!;
    const e = conCiudad(p5 - 1, { comida: 10_000, especializacion: 'forja' });
    const { eventos } = terminar(e);
    expect(eventosDe(eventos, 'ciudad-subio-nivel')).toEqual([expect.objectContaining({ nivel: 5, puedeEspecializar: false })]);
  });

  it('crecer sin cambiar de nivel no emite ciudad-subio-nivel', () => {
    const e = conCiudad(reglas.poblacionPorNivel[3]!, { comida: 10_000 }); // 5 → 6, sigue en nivel 3
    expect(eventosDe(terminar(e).eventos, 'ciudad-subio-nivel')).toEqual([]);
  });

  it('una ciudad real crece con el tiempo (partida de 1 jugador, solo terminando turnos)', () => {
    let e: EstadoJuego = motor.crearPartida(configPartida(3, 'pequeno', 1));
    e = aplicar(e, { tipo: 'fundar-ciudad', jugador: 'j0', unidad: 'u1' }).estado;
    for (let k = 0; k < 20; k++) e = terminar(e).estado;
    const c = Object.values(e.ciudades)[0]!;
    expect(c.poblacion).toBeGreaterThan(reglas.poblacionInicialCiudad);
  });
});

describe('especialización (nivel 3, permanente, efectos acumulados)', () => {
  it('no se puede antes del nivel 3; en nivel 3 sí; luego es permanente', () => {
    const e2 = conCiudad(reglas.poblacionPorNivel[3]! - 1);
    expect(rechazo(e2, { tipo: 'especializar', jugador: 'j0', ciudad: 'c1', especializacion: 'forja' })).not.toBeNull();
    const e3 = conCiudad(reglas.poblacionPorNivel[3]!);
    const { estado, eventos } = aplicar(e3, { tipo: 'especializar', jugador: 'j0', ciudad: 'c1', especializacion: 'forja' });
    expect(estado.ciudades['c1']!.especializacion).toBe('forja');
    expect(eventosDe(eventos, 'ciudad-especializada')).toEqual([expect.objectContaining({ ciudad: 'c1', especializacion: 'forja' })]);
    expect(estado.cronica.hitos.some((h) => h.tipo === 'ciudad-especializada')).toBe(true);
    expect(rechazo(estado, { tipo: 'especializar', jugador: 'j0', ciudad: 'c1', especializacion: 'academia' })).not.toBeNull();
    // No elegir no bloquea terminar el turno.
    expect(motor.aplicarAccion(e3, { tipo: 'terminar-turno', jugador: 'j0' }).ok).toBe(true);
  });

  it('forja en nivel 3: +2 de oro en la ciudad y −15 % al comprar unidades ahí', () => {
    const e = conCiudad(reglas.poblacionPorNivel[3]!);
    const antes = rendimientoCiudad(datos, e, 'c1').total.oro;
    const { estado } = aplicar(e, { tipo: 'especializar', jugador: 'j0', ciudad: 'c1', especializacion: 'forja' });
    expect(rendimientoCiudad(datos, estado, 'c1').total.oro).toBe(antes + 2);
    estado.jugadores['j0']!.oro = 100;
    const { estado: e2, eventos } = aplicar(estado, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' });
    const costo = redondear((datos.unidades['guerrero']!.costoOro * 85) / 100);
    expect(eventosDe(eventos, 'compra')[0]!.costo).toBe(costo);
    expect(e2.jugadores['j0']!.oro).toBe(100 - costo);
  });

  it('forja en nivel 5: valen el nivel 3 y el 5 (experiencia inicial +10 → rango 1)', () => {
    const e = conCiudad(reglas.poblacionPorNivel[5]!, { especializacion: 'forja' });
    e.jugadores['j0']!.oro = 100;
    const { estado } = aplicar(e, { tipo: 'comprar-unidad', jugador: 'j0', ciudad: 'c1', tipoUnidad: 'guerrero' });
    const nueva = Object.values(estado.unidades)[0]!;
    expect(nueva.experiencia).toBe(10);
    expect(nueva.rango).toBe(1);
  });

  it('academia en nivel 5: +25 % de ciencia sobre el total, redondeado', () => {
    const p = reglas.poblacionPorNivel[5]!;
    const sin = conCiudad(p);
    const con = conCiudad(p, { especializacion: 'academia' });
    const base = rendimientoCiudad(datos, sin, 'c1').total.ciencia;
    expect(rendimientoCiudad(datos, con, 'c1').total.ciencia).toBe(redondear(((base + 2) * 125) / 100));
  });
});

describe('curación (P-7) y movimiento al cerrar', () => {
  it('unidad quieta fuera de su territorio +10; dentro +20; movida no se cura; tope vidaUnidad', () => {
    const e = conCiudad(1);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2), { vida: 50 }); // fuera
    ponerUnidad(e, 'u2', 'guerrero', 'j0', hexCF(e, 8, 8), { vida: 50 }); // en territorio de c1
    ponerUnidad(e, 'u3', 'guerrero', 'j0', hexCF(e, 2, 12), { vida: 50, movimientosRestantes: 1 }); // se movió
    ponerUnidad(e, 'u4', 'guerrero', 'j0', hexCF(e, 12, 2), { vida: 95 }); // tope
    ponerUnidad(e, 'u5', 'guerrero', 'j0', hexCF(e, 12, 12), { vida: 50, haActuado: true, movimientosRestantes: 0 }); // atacó
    const { estado } = terminar(e);
    const vida = (id: string) => estado.unidades[id]!.vida;
    expect([vida('u1'), vida('u2'), vida('u3'), vida('u4'), vida('u5')]).toEqual([
      50 + reglas.curacion.unidad,
      50 + reglas.curacion.unidadEnTerritorio,
      50,
      reglas.vidaUnidad,
      50,
    ]);
    // Todas vuelven a movimiento completo y haActuado false.
    for (const u of Object.values(estado.unidades)) {
      expect(u.movimientosRestantes).toBe(datos.unidades[u.tipo]!.movimiento);
      expect(u.haActuado).toBe(false);
    }
  });

  it('ciudad: +curacion.ciudad con tope vidaMax; comprasEsteTurno vuelve a 0', () => {
    const e = conCiudad(1, { vida: 100, comprasEsteTurno: 1 });
    const { estado } = terminar(e);
    expect(estado.ciudades['c1']!.vida).toBe(100 + reglas.curacion.ciudad);
    expect(estado.ciudades['c1']!.comprasEsteTurno).toBe(0);
    const llena = conCiudad(1, { vida: reglas.vidaCiudadBase - 1 });
    expect(terminar(llena).estado.ciudades['c1']!.vida).toBe(reglas.vidaCiudadBase);
  });

  it('asentamientos curan +curacion.asentamiento al cerrar la RONDA (tras el último jugador)', () => {
    const e = tableroLimpio({ jugadores: 2 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 12, 12));
    const A = hexCF(e, 7, 8);
    casilla(e, A).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 50 };
    const tras0 = terminar(e).estado;
    expect(casilla(tras0, A).asentamiento!.vida).toBe(50); // j0 cerró, falta j1
    const tras1 = terminar(tras0).estado;
    expect(casilla(tras1, A).asentamiento!.vida).toBe(50 + reglas.curacion.asentamiento);
    casilla(tras1, A).asentamiento!.vida = reglas.vidaAsentamiento - 1;
    expect(casilla(terminar(terminar(tras1).estado).estado, A).asentamiento!.vida).toBe(reglas.vidaAsentamiento);
  });

  it('solo se cierran las unidades y ciudades del jugador que termina', () => {
    const e = tableroLimpio({ jugadores: 2 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2), { movimientosRestantes: 0 });
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 12, 12), { movimientosRestantes: 0, vida: 50 });
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 12, 8), { comprasEsteTurno: 1, vida: 100 });
    const { estado } = terminar(e);
    expect(estado.unidades['u1']!.movimientosRestantes).toBe(2);
    expect(estado.unidades['u2']).toMatchObject({ movimientosRestantes: 0, vida: 50 });
    expect(estado.ciudades['c2']).toMatchObject({ comprasEsteTurno: 1, vida: 100 });
  });
});

describe('investigación', () => {
  it('con progreso ≥ costo se aprende: progreso −= costo, investigacionActual = null; una por turno', () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    const t = datos.tecnologias['surcos-y-semillas']!;
    let s = aplicar(e, { tipo: 'investigar', jugador: 'j0', tecnologia: t.id }).estado;
    s.jugadores['j0']!.progresoInvestigacion = t.costo * 3;
    const { estado, eventos } = terminar(s);
    const j = estado.jugadores['j0']!;
    expect(j.tecnologiasConocidas).toContain(t.id);
    expect(j.progresoInvestigacion).toBe(t.costo * 2);
    expect(j.investigacionActual).toBeNull();
    expect(eventosDe(eventos, 'tecnologia-completada')).toEqual([expect.objectContaining({ tecnologia: t.id })]);
    // Sin investigación elegida la ciencia se guarda en la barra y no se aprende nada.
    s = terminar(estado).estado;
    expect(s.jugadores['j0']!.tecnologiasConocidas).toEqual(j.tecnologiasConocidas);
    expect(s.jugadores['j0']!.progresoInvestigacion).toBe(t.costo * 2);
  });

  it('cambiar de investigación no pierde progreso (P-13)', () => {
    let e: EstadoJuego = conCiudad(3);
    e = aplicar(e, { tipo: 'investigar', jugador: 'j0', tecnologia: 'marcas-en-el-barro' }).estado;
    e = terminar(e).estado;
    const progreso = e.jugadores['j0']!.progresoInvestigacion;
    expect(progreso).toBeGreaterThan(0);
    expect(progreso).toBeLessThan(datos.tecnologias['marcas-en-el-barro']!.costo);
    e = aplicar(e, { tipo: 'investigar', jugador: 'j0', tecnologia: 'vigias-y-cercos' }).estado;
    expect(e.jugadores['j0']!.progresoInvestigacion).toBe(progreso);
    expect(e.jugadores['j0']!.investigacionActual).toBe('vigias-y-cercos');
  });

  it('rechazos: conocida, la misma que ya investiga, inexistente o con requisitos sin conocer', () => {
    const e = conCiudad(1);
    const inv = (tecnologia: string) => rechazo(e, { tipo: 'investigar', jugador: 'j0', tecnologia });
    expect(inv('fogon-comun')).not.toBeNull(); // ya la conoce (tecnologiaInicial)
    expect(inv('no-existe')).not.toBeNull();
    const yaInvestiga = aplicar(e, { tipo: 'investigar', jugador: 'j0', tecnologia: 'surcos-y-semillas' }).estado;
    expect(rechazo(yaInvestiga, { tipo: 'investigar', jugador: 'j0', tecnologia: 'surcos-y-semillas' })).not.toBeNull();
    const sinFogon = structuredClone(e);
    sinFogon.jugadores['j0']!.tecnologiasConocidas = [];
    expect(rechazo(sinFogon, { tipo: 'investigar', jugador: 'j0', tecnologia: 'surcos-y-semillas' })).not.toBeNull();
    expect(rechazo(sinFogon, { tipo: 'investigar', jugador: 'j0', tecnologia: 'fogon-comun' })).toBeNull();
  });

  it('investigar lo que se puede: las 3 del tronco que dependen del Fogón + las ramas de terreno aparecidas', () => {
    // Tablero todo pradera y visible: apareció Agricultura (rama de terreno que pide solo el Fogón).
    const e = conCiudad(1);
    const ids = motor.accionesValidas(e, 'j0').flatMap((a) => (a.tipo === 'investigar' ? [a.tecnologia] : []));
    expect(e.jugadores['j0']!.tecnologiasAparecidas).toEqual(['agricultura']);
    expect(ids).toEqual(['agricultura', 'marcas-en-el-barro', 'surcos-y-semillas', 'vigias-y-cercos']);
    // Sin ramas aparecidas (copia editada a mano), solo quedan las 3 del tronco.
    const sinRamas = copia(e);
    sinRamas.jugadores['j0']!.tecnologiasAparecidas = [];
    const ids2 = motor.accionesValidas(sinRamas, 'j0').flatMap((a) => (a.tipo === 'investigar' ? [a.tecnologia] : []));
    expect(ids2).toEqual(['marcas-en-el-barro', 'surcos-y-semillas', 'vigias-y-cercos']);
  });
});

describe('orden de jugadores y fin de la partida', () => {
  it('2 jugadores: j0 termina → j1 (mismo turno); j1 termina → turno + 1, RegistroTurno y vuelve j0', () => {
    let e: EstadoJuego = motor.crearPartida(configPartida(4, 'pequeno', 2));
    let r = terminar(e);
    expect(r.estado).toMatchObject({ jugadorActivo: 'j1', turno: 1 });
    expect(r.estado.cronica.turnos).toEqual([]);
    expect(r.eventos.at(-1)).toMatchObject({ tipo: 'turno-iniciado', jugador: 'j1', turno: 1 });
    expect(motor.accionesValidas(r.estado, 'j0')).toEqual([]);
    expect(rechazo(r.estado, { tipo: 'terminar-turno', jugador: 'j0' })).not.toBeNull();
    e = r.estado;
    r = terminar(e);
    expect(r.estado).toMatchObject({ jugadorActivo: 'j0', turno: 2 });
    expect(r.estado.cronica.turnos.map((t) => t.turno)).toEqual([1]);
    expect(Object.keys(r.estado.cronica.turnos[0]!.porJugador)).toEqual(['j0', 'j1']);
    expect(r.eventos.at(-1)).toMatchObject({ tipo: 'turno-iniciado', jugador: 'j0', turno: 2 });
  });

  it('un jugador que pierde su última unidad queda eliminado y se salta en el orden', () => {
    const e = tableroLimpio({ jugadores: 2 });
    const A = hexCF(e, 7, 8);
    const B = hexCF(e, 8, 8);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', A);
    ponerUnidad(e, 'u2', 'colono', 'j1', B, { vida: 5 });
    const golpe = aplicar(e, { tipo: 'atacar', jugador: 'j0', unidad: 'u1', objetivo: B });
    expect(golpe.estado.jugadores['j1']!.eliminado).toBe(true);
    expect(eventosDe(golpe.eventos, 'jugador-eliminado').map((x) => x.eliminado)).toEqual(['j1']);
    expect(golpe.estado.cronica.hitos.some((h) => h.tipo === 'jugador-eliminado')).toBe(true);
    const { estado } = terminar(golpe.estado);
    expect(estado.jugadorActivo).toBe('j0');
    expect(estado.turno).toBe(2);
  });

  it('al cerrar la ronda limiteTurnos termina: gana por puntuación quien tenga más puntos', () => {
    const e = tableroLimpio({ jugadores: 2 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    ponerCiudad(e, 'c1', 'j1', hexCF(e, 12, 12), { poblacion: 5 }); // j1 con más puntos
    e.turno = e.limiteTurnos;
    const tras0 = terminar(e).estado;
    expect(tras0.final.estado).toBe('en-curso'); // falta j1 en la ronda
    const { estado, eventos } = terminar(tras0);
    expect(estado.final).toEqual({ estado: 'terminada', ganador: 'j1', via: 'puntuacion', turno: e.limiteTurnos });
    expect(estado.victorias).toEqual([{ jugador: 'j1', via: 'puntuacion', turno: e.limiteTurnos }]);
    expect(estado.turno).toBe(e.limiteTurnos); // no sube
    expect(estado.cronica.turnos.at(-1)!.turno).toBe(e.limiteTurnos);
    expect(eventos.map((x) => x.tipo).slice(-2)).toEqual(['victoria', 'partida-terminada']);
    expect(eventosDe(eventos, 'turno-iniciado')).toEqual([]); // sin paso 6
    expect(estado.cronica.hitos.map((h) => h.tipo)).toEqual(expect.arrayContaining(['victoria', 'partida-terminada']));
    expect(motor.aplicarAccion(estado, { tipo: 'terminar-turno', jugador: 'j0' })).toEqual({ ok: false, motivo: 'La partida terminó.' });
    expect(motor.accionesValidas(estado, 'j0')).toEqual([]);
    expect(motor.accionesValidas(estado, 'j1')).toEqual([]);
  });

  it('empate de puntos al límite: gana el primero en ordenJugadores', () => {
    const e = tableroLimpio({ jugadores: 2 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 12, 12));
    e.turno = e.limiteTurnos;
    expect(motor.puntos(e, 'j0')).toBe(motor.puntos(e, 'j1'));
    const { estado } = terminar(terminar(e).estado);
    // Tras ganar, la victoria suma porVictoria a sus puntos.
    expect(motor.puntos(estado, 'j0')).toBe(motor.puntos(e, 'j0') + reglas.puntos.porVictoria);
    expect(estado.final).toMatchObject({ estado: 'terminada', ganador: 'j0' });
  });

  it("con final 'ganada', al límite pasa a 'terminada' con el mismo ganador, vía y turno", () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    e.turno = e.limiteTurnos;
    e.final = { estado: 'ganada', ganador: 'j0', via: 'dominio', turno: 12 };
    e.victorias = [{ jugador: 'j0', via: 'dominio', turno: 12 }];
    const { estado } = terminar(e);
    expect(estado.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'dominio', turno: 12 });
    expect(estado.victorias).toHaveLength(1);
  });

  it('una partida de 1 jugador solo terminando turnos llega al turno 40 y termina', () => {
    let e: EstadoJuego = motor.crearPartida(configPartida(8, 'pequeno', 1));
    let vueltas = 0;
    while (e.final.estado !== 'terminada' && vueltas++ < 100) e = terminar(e).estado;
    expect(vueltas).toBe(40);
    expect(e.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 40 });
  });

  it('acciones de la etapa 5 dan ok: false y no se listan', () => {
    const e = motor.crearPartida(configPartida(4, 'pequeno', 2));
    for (const a of [
      { tipo: 'declarar-guerra', jugador: 'j0', contra: 'j1' },
      { tipo: 'proponer-paz', jugador: 'j0', a: 'j1' },
      { tipo: 'responder-paz', jugador: 'j0', de: 'j1', acepta: true },
      { tipo: 'comprar-etapa-horizonte', jugador: 'j0', ciudad: 'c1' },
    ] as const) {
      expect(motor.aplicarAccion(e, a)).toMatchObject({ ok: false });
    }
  });
});

describe('puntos y RegistroTurno', () => {
  /** Fórmula del contrato, escrita aparte. */
  function puntosEsperados(e: EstadoJuego, j: string): number {
    const p = reglas.puntos;
    const ciudades = Object.values(e.ciudades).filter((c) => c.dueno === j);
    const pob = ciudades.reduce((s, c) => s + c.poblacion, 0);
    const etapas = ciudades.reduce((s, c) => s + c.etapasHorizonte, 0);
    const casillas = Object.values(e.mundos).reduce((s, m) => s + m.casillas.filter((c) => c.dueno === j).length, 0);
    const vict = e.victorias.filter((v) => v.jugador === j).length;
    return Math.floor(pob * p.porPoblacion + e.jugadores[j]!.tecnologiasConocidas.length * p.porTecnologia + casillas * p.porCasilla + etapas * p.porEtapaHorizonte + vict * p.porVictoria);
  }

  it('puntos = fórmula del contrato', () => {
    const e = conCiudad(4, { etapasHorizonte: 1 });
    ponerCiudad(e, 'c2', 'j0', hexCF(e, 2, 2), { poblacion: 3 });
    e.victorias = [{ jugador: 'j0', via: 'dominio', turno: 3 }];
    expect(motor.puntos(e, 'j0')).toBe(puntosEsperados(e, 'j0'));
    expect(motor.puntos(e, 'j9')).toBe(0);
  });

  it('RegistroTurno.porJugador: campos del contrato; fuerzaMilitar a 1 decimal sin civiles ni exploradores', () => {
    const e = conCiudad(2);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2), { vida: 33, movimientosRestantes: 0 }); // no se cura
    ponerUnidad(e, 'u2', 'arquero', 'j0', hexCF(e, 2, 12), { vida: 71, movimientosRestantes: 0 });
    ponerUnidad(e, 'u3', 'explorador', 'j0', hexCF(e, 12, 2));
    ponerUnidad(e, 'u4', 'colono', 'j0', hexCF(e, 12, 12));
    const { estado } = terminar(e);
    const reg = estado.cronica.turnos.at(-1)!;
    expect(reg.turno).toBe(1);
    const x = reg.porJugador['j0']!;
    const j = estado.jugadores['j0']!;
    const S = (12 * 33) / 100 + (7 * 71) / 100; // 3,96 + 4,97 = 8,93
    expect(x).toEqual({
      poblacion: estado.ciudades['c1']!.poblacion,
      ciencia: j.ultimoIngreso.ciencia,
      oro: j.ultimoIngreso.oro,
      cultura: j.ultimoIngreso.cultura,
      tesoro: j.oro,
      territorio: estado.mundos['origen']!.casillas.filter((c) => c.dueno === 'j0').length,
      fuerzaMilitar: redondear(S * 10) / 10,
      ciudades: 1,
      tecnologias: j.tecnologiasConocidas.length,
      puntos: puntosEsperados(estado, 'j0'),
    });
  });
});

describe('frontera (expandir-frontera)', () => {
  it('cuesta costoCulturaRadio[radio + 1], sube el radio y toma solo casillas sin dueño', () => {
    const e = conCiudad(1);
    const centro = hexCF(e, 7, 8);
    const ajena = hexesEnRadio(centro, 2).find((h) => distancia(h, centro) === 2)!;
    ponerCiudad(e, 'c9', 'j0', hexCF(e, 1, 1)); // dueña de la casilla "ajena" (aunque sea del mismo jugador)
    Object.assign(casilla(e, ajena), { dueno: 'j0', ciudadDuena: 'c9' });
    const costo = reglas.costoCulturaRadio[2]!;
    e.jugadores['j0']!.cultura = costo - 1;
    expect(rechazo(e, { tipo: 'expandir-frontera', jugador: 'j0', ciudad: 'c1' })).not.toBeNull();
    e.jugadores['j0']!.cultura = costo + 5;
    const { estado, eventos } = aplicar(e, { tipo: 'expandir-frontera', jugador: 'j0', ciudad: 'c1' });
    expect(estado.jugadores['j0']!.cultura).toBe(5);
    expect(estado.ciudades['c1']!.radioTerritorio).toBe(2);
    expect(eventosDe(eventos, 'frontera-expandida')).toEqual([expect.objectContaining({ ciudad: 'c1', radio: 2 })]);
    for (const h of hexesEnRadio(centro, 2)) {
      const c = casilla(estado, h);
      if (h.q === ajena.q && h.r === ajena.r) expect(c.ciudadDuena).toBe('c9');
      else expect(c.ciudadDuena).toBe('c1');
    }
    // Radio 3 es el máximo.
    const r3 = structuredClone(estado);
    r3.ciudades['c1']!.radioTerritorio = 3;
    r3.jugadores['j0']!.cultura = 10_000;
    expect(rechazo(r3, { tipo: 'expandir-frontera', jugador: 'j0', ciudad: 'c1' })).not.toBeNull();
  });

  it('no toma casillas con asentamiento libre', () => {
    const e = conCiudad(1);
    const h = hexCF(e, 9, 8);
    casilla(e, h).asentamiento = { id: 'a1', nombre: 'Ormel', poblacion: 2, vida: 100 };
    e.jugadores['j0']!.cultura = 100;
    const { estado } = aplicar(e, { tipo: 'expandir-frontera', jugador: 'j0', ciudad: 'c1' });
    expect(casilla(estado, h).dueno).toBeNull();
  });
});

describe('el cierre no muta y se puede repetir', () => {
  it('terminar-turno sobre un estado congelado da lo mismo dos veces', () => {
    const e = conCiudad(2, { comida: 30 });
    const a = terminar(Object.freeze(copia(e))).estado;
    const b = terminar(copia(e)).estado;
    expect(a).toEqual(b);
  });
});
