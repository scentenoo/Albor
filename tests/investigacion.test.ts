// Investigación del formato 4 (docs/contratos.md → "Investigación y pueblos"): investigacion.ts
// (ApiInvestigacion), los 7 pasos de `investigar` con sus motivos, aparición de ramas de terreno,
// inspiración (−30 %, costo en enteros), requisito de recurso estratégico, y la equivalencia
// investigar ⇔ infoTecnologia ⇔ accionesValidas en TODAS las tecnologías durante partidas al azar.
import { describe, expect, it } from 'vitest';
import { indiceDeHex, vecinos } from '../src/engine/hex.ts';
import * as inv from '../src/engine/investigacion.ts';
import { crearMotor } from '../src/engine/motor.ts';
import { ingresoJugador } from '../src/engine/rendimiento.ts';
import type { ApiInvestigacion, DatosJuego, EstadoJuego, Evento, Hex, SoloLectura } from '../src/engine/types.ts';
import { jugar } from './utiles/azar.ts';
import {
  aplicar,
  casilla,
  configPueblos,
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

// tsc revisa que investigacion.ts exporte exactamente lo que pide el contrato.
const api: ApiInvestigacion = inv;
const { costoInvestigacion, infoTecnologia, tecnologiasDelArbol, ramasOcultas, casillasConRecurso, eraDeJugador } = api;

type Estado = SoloLectura<EstadoJuego>;
const PCT = redondear(reglas.descuentoInspiracion * 100); // 0.3 → 30
const nombreT = (id: string) => datos.tecnologias[id]!.nombre;
const idsInvestigar = (e: Estado) => motor.accionesValidas(e, e.jugadorActivo).flatMap((a) => (a.tipo === 'investigar' ? [a.tecnologia] : []));
const tiposDe = (ev: readonly Evento[]) => ev.map((x) => x.tipo);

/** 1 jugador (j0, plantilla) con una ciudad c1 en el centro de un tablero limpio (todo pradera y visible). */
function conCiudad(): { e: EstadoJuego; C: Hex } {
  const e = tableroLimpio({ jugadores: 1 });
  const C = hexCF(e, 7, 8);
  ponerCiudad(e, 'c1', 'j0', C);
  return { e, C };
}

/** Una acción cualquiera que se acepta y no cambia nada que importe aquí: mover u1 una casilla. */
function moverUnPaso(e: Estado, unidad = 'u1') {
  const u = e.unidades[unidad]!;
  const destino = vecinos(u.posicion).find((h) => rechazo(e, { tipo: 'mover-unidad', jugador: u.dueno, unidad, destino: h }) === null)!;
  return aplicar(e, { tipo: 'mover-unidad', jugador: u.dueno, unidad, destino });
}

// -----------------------------------------------------------------------------
// Funciones de solo lectura de investigacion.ts
// -----------------------------------------------------------------------------

describe('investigacion.ts: árbol, ramas ocultas, era y casillas con recurso', () => {
  const ORDEN_ERA = Object.fromEntries(datos.eras.map((x) => [x.id, x.orden]));
  const ORDEN_CAPA = { tronco: 0, propia: 1, terreno: 2 } as const;

  it.each(['tarqa', 'aveli', 'kauri', 'plantilla'])('%s: tecnologiasDelArbol = tronco + propias suyas + terreno aparecidas, por era, capa e id', (pueblo) => {
    const e = tableroLimpio({ jugadores: 1 });
    const j = e.jugadores['j0']!;
    j.pueblo = pueblo;
    j.tecnologiasAparecidas = ['pesca', 'doma'];
    const esperado = Object.values(datos.tecnologias)
      .filter((t) => t.capa === 'tronco' || (t.capa === 'propia' && t.pueblo === pueblo) || j.tecnologiasAparecidas.includes(t.id))
      .sort((a, b) => ORDEN_ERA[a.era]! - ORDEN_ERA[b.era]! || ORDEN_CAPA[a.capa] - ORDEN_CAPA[b.capa] || (a.id < b.id ? -1 : 1))
      .map((t) => t.id);
    expect(tecnologiasDelArbol(datos, j)).toEqual(esperado);
    expect(esperado).toHaveLength(16 + (pueblo === 'plantilla' ? 0 : 12) + 2);
    expect(ramasOcultas(datos, j)).toBe(9 - 2);
  });

  it('eraDeJugador = la de mayor orden entre las conocidas; aldeas si no conoce ninguna', () => {
    const e = tableroLimpio({ jugadores: 1 });
    const j = e.jugadores['j0']!;
    expect(eraDeJugador(datos, j)).toBe('aldeas');
    j.tecnologiasConocidas = [];
    expect(eraDeJugador(datos, j)).toBe('aldeas');
    j.tecnologiasConocidas = ['fogon-comun', 'cascos-y-velas', 'caminos-de-piedra'];
    expect(eraDeJugador(datos, j)).toBe('velas');
    j.tecnologiasConocidas = ['la-gran-forja'];
    expect(eraDeJugador(datos, j)).toBe('engranajes');
  });

  it('casillasConRecurso cuenta casillas con dueno === jugador y ese recurso, con o sin mejora', () => {
    const { e, C } = conCiudad();
    const [a, b] = vecinos(C) as [Hex, Hex];
    casilla(e, a).recurso = 'hierro';
    casilla(e, b).recurso = 'hierro';
    casilla(e, b).mejora = 'mina';
    casilla(e, hexCF(e, 1, 1)).recurso = 'hierro'; // sin dueño: no cuenta
    expect(casillasConRecurso(e, 'j0', 'hierro')).toBe(2);
    expect(casillasConRecurso(e, 'j0', 'caballos')).toBe(0);
    expect(casillasConRecurso(e, 'j9', 'hierro')).toBe(0);
  });

  it('infoTecnologia lanza Error si la tecnología o el jugador no existen', () => {
    const { e } = conCiudad();
    expect(() => infoTecnologia(datos, e, 'j0', 'no-existe')).toThrow(Error);
    expect(() => infoTecnologia(datos, e, 'j9', 'fogon-comun')).toThrow(Error);
    expect(() => costoInvestigacion(datos, e.jugadores['j0']!, 'no-existe')).toThrow(Error);
  });
});

// -----------------------------------------------------------------------------
// investigar: los 7 pasos, en orden, con el motivo literal del contrato
// -----------------------------------------------------------------------------

describe('investigar: 7 pasos y sus motivos (iguales en aplicarAccion e infoTecnologia)', () => {
  /** Motivo de aplicarAccion y el de infoTecnologia (deben coincidir); null si se acepta. */
  function motivo(e: Estado, t: string): string | null {
    const r = rechazo(e, { tipo: 'investigar', jugador: 'j0', tecnologia: t });
    if (Object.hasOwn(datos.tecnologias, t)) expect(infoTecnologia(datos, e, 'j0', t).motivo, t).toBe(r);
    return r;
  }

  it('1 no existe · 2 conocida · 3 en curso · 4 ajena · 5 oculta · 6 falta requisito · 7 falta recurso', () => {
    const { e } = conCiudad();
    const j = e.jugadores['j0']!;
    j.investigacionActual = 'surcos-y-semillas';
    j.tecnologiasAparecidas = ['agricultura', 'doma'];
    expect(motivo(e, 'nada')).toBe("La tecnología 'nada' no existe.");
    expect(motivo(e, 'fogon-comun')).toBe(`Ya conoces ${nombreT('fogon-comun')}.`);
    expect(motivo(e, 'surcos-y-semillas')).toBe(`Ya estás investigando ${nombreT('surcos-y-semillas')}.`);
    expect(motivo(e, 'terrazas')).toBe(`${nombreT('terrazas')} es del árbol de otro pueblo.`);
    expect(motivo(e, 'pesca')).toBe('Esa rama todavía no apareció: explora para encontrarla.');
    expect(motivo(e, 'caminos-de-piedra')).toBe(`Antes hace falta ${nombreT('surcos-y-semillas')}.`);
    expect(motivo(e, 'doma')).toBe(`Hace falta controlar ${datos.recursos['caballos']!.nombre}.`);
    expect(motivo(e, 'agricultura')).toBeNull();
  });

  it('el orden manda: oculta antes que requisitos; requisitos antes que recurso; el primer requisito que falta', () => {
    const { e } = conCiudad();
    const j = e.jugadores['j0']!;
    // Fundición pide Minería y no apareció: gana el paso 5.
    expect(motivo(e, 'fundicion')).toBe('Esa rama todavía no apareció: explora para encontrarla.');
    j.tecnologiasAparecidas.push('fundicion');
    expect(motivo(e, 'fundicion')).toBe(`Antes hace falta ${nombreT('mineria')}.`);
    // Doma sin Fogón y sin caballos: gana el paso 6.
    j.tecnologiasAparecidas.push('doma');
    j.tecnologiasConocidas = [];
    expect(motivo(e, 'doma')).toBe(`Antes hace falta ${nombreT('fogon-comun')}.`);
    // Varios requisitos: nombra el primero (en el orden del dato) que falta.
    const t = datos.tecnologias['letras-de-molde']!;
    j.tecnologiasConocidas = ['fogon-comun', t.requisitos[0]!];
    expect(motivo(e, t.id)).toBe(`Antes hace falta ${nombreT(t.requisitos[1]!)}.`);
    expect(infoTecnologia(datos, e, 'j0', t.id).faltanRequisitos).toEqual(t.requisitos.filter((r) => !j.tecnologiasConocidas.includes(r)));
  });

  it('estados de infoTecnologia: conocida, en-curso, investigable, bloqueada (6 y 7), oculta, ajena', () => {
    const { e } = conCiudad();
    const j = e.jugadores['j0']!;
    j.investigacionActual = 'surcos-y-semillas';
    j.tecnologiasAparecidas = ['agricultura', 'doma'];
    const est = (t: string) => infoTecnologia(datos, e, 'j0', t);
    expect(est('fogon-comun')).toMatchObject({ estado: 'conocida' });
    expect(est('surcos-y-semillas')).toMatchObject({ estado: 'en-curso' });
    expect(est('agricultura')).toMatchObject({ estado: 'investigable', motivo: null, faltanRequisitos: [], faltaRecurso: null });
    expect(est('caminos-de-piedra')).toMatchObject({ estado: 'bloqueada', faltanRequisitos: ['surcos-y-semillas'] });
    expect(est('doma')).toMatchObject({ estado: 'bloqueada', faltanRequisitos: [], faltaRecurso: 'caballos' });
    expect(est('pesca')).toMatchObject({ estado: 'oculta' });
    expect(est('terrazas')).toMatchObject({ estado: 'ajena' });
    // costoBase = DefTecnologia.costo; sin inspiración, costo = costoBase.
    expect(est('agricultura')).toMatchObject({ costoBase: datos.tecnologias['agricultura']!.costo, costo: datos.tecnologias['agricultura']!.costo, inspirada: false });
  });
});

// -----------------------------------------------------------------------------
// Requisito de recurso estratégico (P4-2): solo al elegir
// -----------------------------------------------------------------------------

describe('requisito de recurso estratégico (P4-2): se mira solo al elegir', () => {
  it('con caballos en el territorio (sin mejora) se elige Doma; si se pierde la casilla, sigue y se completa', () => {
    const { e, C } = conCiudad();
    const j = e.jugadores['j0']!;
    j.tecnologiasAparecidas = ['agricultura', 'doma'];
    expect(idsInvestigar(e)).not.toContain('doma');
    const X = vecinos(C)[0]!;
    casilla(e, X).recurso = 'caballos';
    expect(casilla(e, X).mejora).toBeNull();
    expect(idsInvestigar(e)).toContain('doma');
    let s = aplicar(e, { tipo: 'investigar', jugador: 'j0', tecnologia: 'doma' }).estado;
    // Se pierde la casilla (a mano: como si otra ciudad se la llevara).
    Object.assign(casilla(s, X), { dueno: null, ciudadDuena: null });
    expect(casillasConRecurso(s, 'j0', 'caballos')).toBe(0);
    expect(infoTecnologia(datos, s, 'j0', 'doma').estado).toBe('en-curso');
    s.jugadores['j0']!.progresoInvestigacion = datos.tecnologias['doma']!.costo;
    const { estado, eventos } = terminar(s);
    expect(estado.jugadores['j0']!.tecnologiasConocidas).toContain('doma');
    expect(eventosDe(eventos, 'tecnologia-completada').map((x) => x.tecnologia)).toEqual(['doma']);
  });

  it('el tronco y los árboles propios nunca piden recurso (toda partida puede llegar a su cumbre)', () => {
    const conRecurso = Object.values(datos.tecnologias).filter((t) => t.requiereRecurso !== undefined);
    expect(conRecurso.length).toBeGreaterThan(0);
    for (const t of conRecurso) expect(t.capa, t.id).toBe('terreno');
  });
});

// -----------------------------------------------------------------------------
// Aparición de ramas de terreno
// -----------------------------------------------------------------------------

describe('aparición de ramas de terreno', () => {
  it('cuenta lo visto (niebla ≥ 1, también 1), no lo nunca visto (0); eventos al final, por id, con la casilla de menor índice', () => {
    const e = tableroLimpio({ jugadores: 1, niebla: 0 });
    const m = e.mundos['origen']!;
    expect(e.jugadores['j0']!.tecnologiasAparecidas).toEqual([]);
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 7, 8));
    // Costa en dos casillas lejanas "vistas antes" (niebla 1); montaña nunca vista (niebla 0).
    const X1 = hexCF(e, 14, 14);
    const X2 = hexCF(e, 2, 13);
    for (const X of [X1, X2]) {
      pintar(e, X, 'costa');
      m.niebla['j0']![indiceDeHex(m, X)!] = 1;
    }
    pintar(e, hexCF(e, 0, 0), 'montana');
    const { estado, eventos } = moverUnPaso(e);
    expect(estado.jugadores['j0']!.tecnologiasAparecidas).toEqual(['agricultura', 'pesca']);
    expect(tiposDe(eventos)).toEqual(['unidad-movida', 'tecnologia-aparecida', 'tecnologia-aparecida']);
    const [ag, pe] = eventosDe(eventos, 'tecnologia-aparecida');
    expect(pe).toMatchObject({ tecnologia: 'pesca', jugador: 'j0', lugar: { mundo: 'origen', hex: indiceDeHex(m, X1)! < indiceDeHex(m, X2)! ? X1 : X2 } });
    // Agricultura: la casilla de pradera vista de menor índice.
    const nb = estado.mundos['origen']!.niebla['j0']!;
    const primera = estado.mundos['origen']!.casillas.findIndex((c, i) => nb[i]! >= 1 && c.terreno === 'pradera');
    expect(ag).toMatchObject({ tecnologia: 'agricultura', lugar: { hex: estado.mundos['origen']!.casillas[primera]!.hex } });
    expect(estado.jugadores['j0']!.tecnologiasAparecidas).not.toContain('mineria');
  });

  it('recurso-visto: ver hierro hace aparecer Fundición aunque falte Minería (la aparición no mira requisitos)', () => {
    const e = tableroLimpio({ jugadores: 1 });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 7, 8));
    casilla(e, hexCF(e, 12, 3)).recurso = 'hierro';
    const { estado, eventos } = moverUnPaso(e);
    expect(eventosDe(eventos, 'tecnologia-aparecida').map((x) => x.tecnologia)).toEqual(['fundicion']);
    expect(infoTecnologia(datos, estado, 'j0', 'fundicion')).toMatchObject({ estado: 'bloqueada', faltanRequisitos: ['mineria'] });
    expect(ramasOcultas(datos, estado.jugadores['j0']!)).toBe(9 - 2);
  });

  it('se revisan todos los jugadores en ordenJugadores; los de j0 antes que los de j1', () => {
    const e = tableroLimpio({ jugadores: 2, guerra: false });
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 3, 3));
    ponerUnidad(e, 'u2', 'guerrero', 'j1', hexCF(e, 12, 12));
    pintar(e, hexCF(e, 8, 0), 'costa'); // los dos lo ven (niebla 2 en todo el tablero)
    const { eventos } = moverUnPaso(e);
    expect(eventosDe(eventos, 'tecnologia-aparecida').map((x) => `${x.jugador}:${x.tecnologia}`)).toEqual(['j0:pesca', 'j1:pesca']);
  });

  it('en terminar-turno van después de todos los eventos del cierre (tras turno-iniciado)', () => {
    const { e } = conCiudad();
    pintar(e, hexCF(e, 0, 15), 'tundra'); // visible, pero Rituales no está en la lista (estado armado a mano)
    const { eventos } = terminar(e);
    expect(eventos.at(-1)).toMatchObject({ tipo: 'tecnologia-aparecida', tecnologia: 'rituales' });
    expect(tiposDe(eventos).indexOf('turno-iniciado')).toBeLessThan(tiposDe(eventos).indexOf('tecnologia-aparecida'));
  });

  it('una acción rechazada no hace aparecer nada (no hay estado nuevo)', () => {
    const { e } = conCiudad();
    pintar(e, hexCF(e, 0, 15), 'tundra');
    const r = motor.aplicarAccion(e, { tipo: 'investigar', jugador: 'j0', tecnologia: 'no-existe' });
    expect(r.ok).toBe(false);
    expect(e.jugadores['j0']!.tecnologiasAparecidas).toEqual(['agricultura']);
  });
});

// -----------------------------------------------------------------------------
// Inspiración (P4-1): se gana al controlar el recurso y no se pierde
// -----------------------------------------------------------------------------

describe('inspiración (P4-1)', () => {
  /** Ciudad de j0 con dos casillas de hierro en su territorio y Fundición ya aparecida. */
  function conHierro() {
    const { e, C } = conCiudad();
    const [a, b] = [vecinos(C)[3]!, vecinos(C)[0]!];
    casilla(e, a).recurso = 'hierro';
    casilla(e, b).recurso = 'hierro';
    e.jugadores['j0']!.tecnologiasAparecidas = ['agricultura', 'fundicion'];
    ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 2, 2));
    const m = e.mundos['origen']!;
    const menor = indiceDeHex(m, a)! < indiceDeHex(m, b)! ? a : b;
    return { e, C, menor, a, b };
  }

  it('se gana al controlar el recurso: evento inspiracion al final, con la casilla de menor índice', () => {
    const { e, menor } = conHierro();
    const { estado, eventos } = moverUnPaso(e);
    expect(estado.jugadores['j0']!.inspiraciones).toEqual(['fundicion']);
    expect(eventos.at(-1)).toMatchObject({ tipo: 'inspiracion', tecnologia: 'fundicion', recurso: 'hierro', jugador: 'j0', lugar: { mundo: 'origen', hex: menor } });
    expect(infoTecnologia(datos, estado, 'j0', 'fundicion')).toMatchObject({ inspirada: true, costo: redondear((datos.tecnologias['fundicion']!.costo * (100 - PCT)) / 100) });
  });

  it('por jugador: primero la aparición y después la inspiración (en la misma acción)', () => {
    const { e } = conHierro();
    e.jugadores['j0']!.tecnologiasAparecidas = ['agricultura'];
    const { eventos } = moverUnPaso(e);
    expect(tiposDe(eventos).slice(-2)).toEqual(['tecnologia-aparecida', 'inspiracion']);
  });

  it('es permanente: perder la casilla no la quita y el costo sigue rebajado', () => {
    const { e, a, b } = conHierro();
    let s = moverUnPaso(e).estado;
    for (const h of [a, b]) Object.assign(casilla(s, h), { dueno: null, ciudadDuena: null });
    s = terminar(s).estado;
    expect(s.jugadores['j0']!.inspiraciones).toEqual(['fundicion']);
    expect(infoTecnologia(datos, s, 'j0', 'fundicion').inspirada).toBe(true);
  });

  it('no se gana por una tecnología que ya conoce, ni por una fuera de su árbol (ajena u oculta)', () => {
    const { e } = conHierro();
    e.jugadores['j0']!.tecnologiasConocidas.push('fundicion');
    expect(moverUnPaso(e).estado.jugadores['j0']!.inspiraciones).toEqual([]);
    // Datos de prueba: una propia de Tarqa con inspiración hierro; j0 es la plantilla.
    const otros: DatosJuego = structuredClone(datos);
    otros.tecnologias['terrazas']!.inspiracion = 'hierro';
    const m2 = crearMotor(otros);
    const { e: e2 } = conHierro();
    e2.jugadores['j0']!.tecnologiasAparecidas = ['agricultura']; // Fundición aparecerá: esa sí
    const r = m2.aplicarAccion(e2, { tipo: 'mover-unidad', jugador: 'j0', unidad: 'u1', destino: vecinos(e2.unidades['u1']!.posicion)[0]! });
    expect(r.ok && r.estado.jugadores['j0']!.inspiraciones).toEqual(['fundicion']);
  });

  it('costo real con enteros en todas las tecnologías: redondear(costo × (100 − pct) / 100)', () => {
    const { e } = conCiudad();
    const j = e.jugadores['j0']!;
    j.inspiraciones = Object.keys(datos.tecnologias);
    for (const t of Object.values(datos.tecnologias)) {
      const esperado = Math.floor((t.costo * (100 - PCT)) / 100 + 0.5);
      expect(costoInvestigacion(datos, j, t.id), t.id).toBe(esperado);
      expect(Number.isInteger(costoInvestigacion(datos, j, t.id))).toBe(true);
      expect(infoTecnologia(datos, e, 'j0', t.id)).toMatchObject({ costoBase: t.costo, costo: esperado, inspirada: true });
    }
    j.inspiraciones = [];
    for (const t of Object.values(datos.tecnologias)) expect(costoInvestigacion(datos, j, t.id)).toBe(t.costo);
  });

  it('5 con 30 % da 4 (5 × 70 / 100 = 3,5 → 4); 45 da 32 y 85 da 60 (con decimales darían 31 y 59); el cierre cobra ese costo', () => {
    // Por qué se cuenta con enteros: con decimales, 45 × (1 − 0.3) da 31,4999… y redondea a 31.
    // (Ojo: 5 × 0.7 sí da 3,5 exacto en JavaScript; el ejemplo de contratos.md no muestra el problema.)
    expect(45 * (1 - 0.3)).toBeLessThan(31.5);
    const j0 = tableroLimpio({ jugadores: 1 }).jugadores['j0']!;
    for (const [costo, esperado] of [[5, 4], [45, 32], [85, 60]] as const) {
      const d: DatosJuego = structuredClone(datos);
      d.tecnologias['agricultura']!.costo = costo;
      expect(inv.costoInvestigacion(d, { ...j0, inspiraciones: ['agricultura'] }, 'agricultura'), String(costo)).toBe(esperado);
    }
    const barato: DatosJuego = structuredClone(datos);
    barato.tecnologias['agricultura']!.costo = 5;
    const m2 = crearMotor(barato);
    const { e } = conCiudad();
    const j = e.jugadores['j0']!;
    j.inspiraciones = ['agricultura'];
    expect(inv.costoInvestigacion(barato, j, 'agricultura')).toBe(4);
    j.investigacionActual = 'agricultura';
    // El cierre suma la ciencia del turno y luego compara con el costo real (4).
    const ciencia = ingresoJugador(barato, e, 'j0').ciencia;
    j.progresoInvestigacion = Math.max(0, 4 - ciencia);
    const r = m2.aplicarAccion(e, { tipo: 'terminar-turno', jugador: 'j0' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.jugadores['j0']!.tecnologiasConocidas).toContain('agricultura');
    expect(r.estado.jugadores['j0']!.progresoInvestigacion).toBe(Math.max(0, 4 - ciencia) + ciencia - 4);
  });

  it('se puede ganar mientras se investiga: el costo baja ahí mismo y el cierre la completa', () => {
    const costo = datos.tecnologias['fundicion']!.costo;
    const rebajado = redondear((costo * (100 - PCT)) / 100);
    for (const conRecurso of [true, false]) {
      const { e, a, b } = conHierro();
      e.jugadores['j0']!.tecnologiasConocidas.push('mineria');
      if (!conRecurso) for (const h of [a, b]) casilla(e, h).recurso = null;
      let s = aplicar(e, { tipo: 'investigar', jugador: 'j0', tecnologia: 'fundicion' }).estado;
      expect(s.jugadores['j0']!.inspiraciones).toEqual(conRecurso ? ['fundicion'] : []);
      const ciencia = ingresoJugador(datos, s, 'j0').ciencia;
      s.jugadores['j0']!.progresoInvestigacion = rebajado - ciencia;
      s = terminar(s).estado;
      expect(s.jugadores['j0']!.tecnologiasConocidas.includes('fundicion'), `con recurso: ${conRecurso}`).toBe(conRecurso);
      expect(s.jugadores['j0']!.progresoInvestigacion).toBe(conRecurso ? 0 : rebajado);
    }
  });
});

// -----------------------------------------------------------------------------
// En partidas al azar: investigar ⇔ infoTecnologia ⇔ accionesValidas, aparición e inspiración
// -----------------------------------------------------------------------------

/** Lo que el contrato dice de aparición e inspiración, revisado sobre un estado (escrito aparte del motor). */
function problemasAparicion(e: Estado): string[] {
  const p: string[] = [];
  const m = e.mundos['origen']!;
  for (const id of e.ordenJugadores) {
    const j = e.jugadores[id]!;
    if (j.eliminado) continue;
    const origen = datos.pueblos[j.pueblo]!.tecnologiaOrigen;
    for (const t of Object.values(datos.tecnologias)) {
      if (t.capa !== 'terreno') {
        if (j.tecnologiasAparecidas.includes(t.id)) p.push(`${id}: aparecida ${t.id} de capa ${t.capa}`);
        continue;
      }
      const c = t.apareceCon!;
      const vista = m.casillas.some((cas, i) => m.niebla[id]![i]! >= 1 && (c.tipo === 'terreno-visto' ? c.terrenos.includes(cas.terreno) : cas.recurso !== null && c.recursos.includes(cas.recurso)));
      if ((vista || t.id === origen) !== j.tecnologiasAparecidas.includes(t.id)) p.push(`${id}: ${t.id} vista=${vista} pero aparecida=${j.tecnologiasAparecidas.includes(t.id)}`);
    }
    for (const t of tecnologiasDelArbol(datos, j)) {
      const ins = datos.tecnologias[t]!.inspiracion;
      if (ins !== undefined && !j.tecnologiasConocidas.includes(t) && casillasConRecurso(e, id, ins) > 0 && !j.inspiraciones.includes(t)) p.push(`${id}: falta la inspiración de ${t}`);
    }
    if (new Set(j.inspiraciones).size !== j.inspiraciones.length || new Set(j.tecnologiasAparecidas).size !== j.tecnologiasAparecidas.length) p.push(`${id}: repetidas`);
  }
  return p;
}

describe.each([
  { pueblos: ['tarqa', 'aveli'], semilla: 1 },
  { pueblos: ['kauri', 'tarqa'], semilla: 2 },
  { pueblos: ['aveli', 'kauri'], semilla: 3 },
])('partida al azar en pequeño: $pueblos (semilla $semilla)', ({ pueblos, semilla }) => {
  it('en cada paso: aparición e inspiración al día y que no se pierden; sus eventos al final y con lugar válido; cada 10 pasos, todas las tecnologías: investigar ⇔ infoTecnologia ⇔ accionesValidas (mismo motivo)', () => {
    const inicio = motor.crearPartida({ ...configPueblos(semilla, 'pequeno', pueblos), victoriasActivas: ['puntuacion'] });
    const { final, problemas } = jugar(inicio, {
      semilla: 100 + semilla,
      alPaso: ({ antes, validas, despues, eventos, numero }) => {
        const p: string[] = [...problemasAparicion(despues)];
        // Lo ganado no se pierde nunca (P4-1) ni las ramas desaparecen.
        for (const id of antes.ordenJugadores) {
          const [a, d] = [antes.jugadores[id]!, despues.jugadores[id]!];
          if (!a.inspiraciones.every((t, k) => d.inspiraciones[k] === t)) p.push(`${id}: inspiraciones ${a.inspiraciones} → ${d.inspiraciones}`);
          if (!a.tecnologiasAparecidas.every((t, k) => d.tecnologiasAparecidas[k] === t)) p.push(`${id}: aparecidas cambiaron de orden o se perdieron`);
        }
        // Eventos de aparición/inspiración: al final, y su lugar cumple lo que dice el contrato.
        const tipos = tiposDe(eventos);
        const k = tipos.findIndex((t) => t === 'tecnologia-aparecida' || t === 'inspiracion');
        if (k >= 0 && tipos.slice(k).some((t) => t !== 'tecnologia-aparecida' && t !== 'inspiracion')) p.push(`eventos fuera de orden: ${tipos}`);
        const m = despues.mundos['origen']!;
        for (const ev of eventos) {
          if (ev.tipo !== 'tecnologia-aparecida' && ev.tipo !== 'inspiracion') continue;
          const i = ev.lugar === null ? null : indiceDeHex(m, ev.lugar.hex);
          if (i === null) { p.push(`${ev.tipo} sin lugar`); continue; }
          if (ev.tipo === 'tecnologia-aparecida' && m.niebla[ev.jugador!]![i]! < 1) p.push(`aparición en una casilla no vista`);
          if (ev.tipo === 'inspiracion' && (m.casillas[i]!.dueno !== ev.jugador || m.casillas[i]!.recurso !== ev.recurso)) p.push('inspiración con lugar ajeno');
        }
        if (numero % 10 !== 1) return p;
        // Todas las tecnologías: lo que dice infoTecnologia es lo que hace investigar.
        const x = antes.jugadorActivo;
        const listadas = new Set(validas.flatMap((a) => (a.tipo === 'investigar' ? [a.tecnologia] : [])));
        for (const t of Object.keys(datos.tecnologias)) {
          const info = infoTecnologia(datos, antes, x, t);
          const r = motor.aplicarAccion(antes, { tipo: 'investigar', jugador: x, tecnologia: t });
          if ((info.estado === 'investigable') !== listadas.has(t)) p.push(`${t}: ${info.estado} pero listada=${listadas.has(t)}`);
          if (r.ok !== (info.estado === 'investigable')) p.push(`${t}: investigar ok=${r.ok} con estado ${info.estado}`);
          if (!r.ok && r.motivo !== info.motivo) p.push(`${t}: motivo '${r.motivo}' ≠ '${String(info.motivo)}'`);
          if (info.costo !== costoInvestigacion(datos, antes.jugadores[x]!, t)) p.push(`${t}: costo distinto`);
        }
        return p;
      },
    });
    expect(problemas).toEqual([]);
    expect(final.final.estado).toBe('terminada');
  });
});

