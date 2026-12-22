// Diplomacia del formato 6 (docs/contratos.md → "Rivales y victorias", "Diplomacia").
// Cumple `ApiDiplomacia` de types.ts (claveDiplomacia, relacion, enGuerra, turnosDeTregua: solo leen) y
// además trae lo que usa el motor por dentro: validar/ejecutar las 4 acciones, el paso 0 y el 5(a) del
// cierre del turno y "conocer a otro" después de la niebla.
//
// Convención (como en comun.ts): las funciones que reciben `EstadoJuego` (sin SoloLectura) MODIFICAN
// ese objeto; solo se llaman sobre la copia que hizo aplicarAccion.
import { evento } from './comun.ts';
import { indiceDeHex } from './hex.ts';
import { clavesAlfabeticas, idsOrdenados, tiene, type Datos, type Estado } from './util.ts';
import type {
  AccionAvisarGuerra,
  AccionDeclararGuerra,
  AccionProponerPaz,
  AccionResponderPaz,
  EstadoJuego,
  Evento,
  IdJugador,
  RelacionDiplomatica,
  SoloLectura,
} from './types.ts';

// ---------------------------------------------------------------------------
// ApiDiplomacia (solo lectura)
// ---------------------------------------------------------------------------

/** "jA|jB" con A antes que B en ordenJugadores; null si son el mismo o alguno no existe. */
export function claveDiplomacia(estado: Estado, a: IdJugador, b: IdJugador): string | null {
  const ia = estado.ordenJugadores.indexOf(a);
  const ib = estado.ordenJugadores.indexOf(b);
  if (ia < 0 || ib < 0 || ia === ib) return null;
  return ia < ib ? `${a}|${b}` : `${b}|${a}`;
}

export function relacion(estado: Estado, a: IdJugador, b: IdJugador): SoloLectura<RelacionDiplomatica> | null {
  const clave = claveDiplomacia(estado, a, b);
  if (clave === null || !tiene(estado.diplomacia, clave)) return null;
  return estado.diplomacia[clave]!;
}

/** Solo 'guerra' permite atacar (paz y tregua no). */
export function enGuerra(estado: Estado, a: IdJugador, b: IdJugador): boolean {
  return relacion(estado, a, b)?.estado === 'guerra';
}

/** max(0, desdeTurno + turnosTregua − turno) en tregua; 0 si no. (Firmada en 10 con 5: 5 en el 10, 1 en el 14.) */
export function turnosDeTregua(datos: Datos, estado: Estado, a: IdJugador, b: IdJugador): number {
  const r = relacion(estado, a, b);
  if (r === null || r.estado !== 'tregua') return 0;
  return Math.max(0, r.desdeTurno + datos.reglas.diplomacia.turnosTregua - estado.turno);
}

// ---------------------------------------------------------------------------
// Las 4 acciones: validar (motivo o null) y ejecutar (sobre la copia)
// ---------------------------------------------------------------------------

function nombreDe(estado: Estado, id: IdJugador): string {
  return estado.jugadores[id]?.nombre ?? id;
}

/** Comunes a las cuatro, en el orden del contrato: existe y no es uno mismo, no eliminado, conocido. */
function revisarOtro(estado: Estado, yo: IdJugador, otro: unknown): string | null {
  if (!tiene(estado.jugadores, otro) || otro === yo) return 'Ese pueblo no existe.';
  if (estado.jugadores[otro]!.eliminado) return 'Ese pueblo ya no está en la partida.';
  if (!estado.jugadores[yo]!.conocidos.includes(otro)) return 'Aún no conoces a ese pueblo.';
  // Resguardo: con dos jugadores válidos siempre hay registro (crearPartida los crea todos).
  if (relacion(estado, yo, otro) === null) return 'Ese pueblo no existe.';
  return null;
}

/** La relación modificable de la copia (ya validada: existe). */
function relacionMut(estado: EstadoJuego, a: IdJugador, b: IdJugador): RelacionDiplomatica {
  return estado.diplomacia[claveDiplomacia(estado, a, b)!]!;
}

/** Los dos del par en el orden de la clave (ordenJugadores). `as` = tupla de 2, que es lo que pide el evento. */
function parOrdenado(estado: Estado, a: IdJugador, b: IdJugador): [IdJugador, IdJugador] {
  return estado.ordenJugadores.indexOf(a) < estado.ordenJugadores.indexOf(b) ? [a, b] : [b, a];
}

export function validarAvisarGuerra(estado: Estado, a: AccionAvisarGuerra): string | null {
  const comun = revisarOtro(estado, a.jugador, a.contra);
  if (comun !== null) return comun;
  const r = relacion(estado, a.jugador, a.contra)!;
  if (r.estado !== 'paz') return 'Solo se avisa estando en paz.';
  if (r.avisoGuerraPor === a.jugador) return `Ya avisaste a ${nombreDe(estado, a.contra)}.`;
  // Hay un solo campo de aviso por relación: aceptar este borraría el aviso del otro (contratos, (I)).
  if (r.avisoGuerraPor === a.contra) return `${nombreDe(estado, a.contra)} ya te avisó.`;
  return null;
}

export function ejecutarAvisarGuerra(estado: EstadoJuego, a: AccionAvisarGuerra, eventos: Evento[]): void {
  const r = relacionMut(estado, a.jugador, a.contra);
  r.avisoGuerraPor = a.jugador;
  r.avisoDesdeTurno = estado.turno;
  eventos.push(evento(estado, a.contra, null, { tipo: 'guerra-avisada', por: a.jugador, contra: a.contra }));
}

export function validarDeclararGuerra(datos: Datos, estado: Estado, a: AccionDeclararGuerra): string | null {
  const comun = revisarOtro(estado, a.jugador, a.contra);
  if (comun !== null) return comun;
  const r = relacion(estado, a.jugador, a.contra)!;
  if (r.estado === 'guerra') return 'Ya están en guerra.';
  if (r.estado === 'tregua') {
    return `Hay tregua con ${nombreDe(estado, a.contra)} ${turnosDeTregua(datos, estado, a.jugador, a.contra)} turnos más.`;
  }
  // P5-6: la IA (todo jugador con esHumano false) necesita un aviso suyo de turnosAviso turnos antes.
  if (!estado.jugadores[a.jugador]!.esHumano) {
    const avisoListo =
      r.avisoGuerraPor === a.jugador &&
      r.avisoDesdeTurno !== null &&
      estado.turno >= r.avisoDesdeTurno + datos.reglas.diplomacia.turnosAviso;
    if (!avisoListo) return 'Primero hay que avisar.';
  }
  return null;
}

export function ejecutarDeclararGuerra(estado: EstadoJuego, a: AccionDeclararGuerra, eventos: Evento[]): void {
  const r = relacionMut(estado, a.jugador, a.contra);
  r.estado = 'guerra';
  r.desdeTurno = estado.turno;
  r.avisoGuerraPor = null;
  r.avisoDesdeTurno = null;
  r.pazPropuestaPor = null;
  eventos.push(evento(estado, a.contra, null, { tipo: 'guerra-declarada', por: a.jugador, contra: a.contra }));
}

export function validarProponerPaz(estado: Estado, a: AccionProponerPaz): string | null {
  const comun = revisarOtro(estado, a.jugador, a.a);
  if (comun !== null) return comun;
  const r = relacion(estado, a.jugador, a.a)!;
  if (r.estado !== 'guerra') return 'No están en guerra.';
  if (r.pazPropuestaPor !== null) return 'Ya hay una propuesta de paz esperando.';
  return null;
}

export function ejecutarProponerPaz(estado: EstadoJuego, a: AccionProponerPaz, eventos: Evento[]): void {
  relacionMut(estado, a.jugador, a.a).pazPropuestaPor = a.jugador;
  eventos.push(evento(estado, a.a, null, { tipo: 'paz-propuesta', por: a.jugador, a: a.a }));
}

export function validarResponderPaz(estado: Estado, a: AccionResponderPaz): string | null {
  const comun = revisarOtro(estado, a.jugador, a.de);
  if (comun !== null) return comun;
  if (typeof a.acepta !== 'boolean') return 'Hay que decir si se acepta o no.';
  const r = relacion(estado, a.jugador, a.de)!;
  if (r.pazPropuestaPor !== a.de) return `${nombreDe(estado, a.de)} no te propuso la paz.`;
  return null;
}

export function ejecutarResponderPaz(estado: EstadoJuego, a: AccionResponderPaz, eventos: Evento[]): void {
  const r = relacionMut(estado, a.jugador, a.de);
  r.pazPropuestaPor = null;
  if (a.acepta) {
    r.estado = 'tregua';
    r.desdeTurno = estado.turno;
    eventos.push(evento(estado, a.de, null, { tipo: 'paz-firmada', entre: parOrdenado(estado, a.jugador, a.de) }));
  } else {
    eventos.push(evento(estado, a.de, null, { tipo: 'paz-rechazada', por: a.jugador, a: a.de, automatica: false }));
  }
}

// ---------------------------------------------------------------------------
// Cierre del turno
// ---------------------------------------------------------------------------

/** Los dos ids de una clave "jA|jB". */
function idsDeClave(clave: string): [IdJugador, IdJugador] {
  const [a, b] = clave.split('|');
  return [a ?? '', b ?? ''];
}

/**
 * Paso 0 del cierre de X: cada propuesta de paz que X recibió y no respondió cuenta como rechazo
 * (evento 'paz-rechazada' con automatica: true). Por clave en orden alfabético.
 */
export function rechazarPropuestasSinResponder(estado: EstadoJuego, x: IdJugador, eventos: Evento[]): void {
  for (const clave of clavesAlfabeticas(estado.diplomacia)) {
    const [a, b] = idsDeClave(clave);
    if (a !== x && b !== x) continue;
    const r = estado.diplomacia[clave]!;
    const propuso = r.pazPropuestaPor;
    if (propuso === null || propuso === x) continue;
    r.pazPropuestaPor = null;
    eventos.push(evento(estado, propuso, null, { tipo: 'paz-rechazada', por: x, a: propuso, automatica: true }));
  }
}

/**
 * Paso 5(a) del cierre (al dar la vuelta la ronda), por clave en orden alfabético: termina la tregua
 * que ya cumplió turnosTregua (vuelve a 'paz' desde el turno siguiente, evento 'tregua-terminada') y
 * borra sin evento los avisos que ya no valen (turno ≥ avisoDesdeTurno + vigenciaAviso).
 */
export function cerrarRondaDiplomacia(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  const { turnosTregua, vigenciaAviso } = datos.reglas.diplomacia;
  for (const clave of clavesAlfabeticas(estado.diplomacia)) {
    const r = estado.diplomacia[clave]!;
    if (r.estado === 'tregua' && estado.turno - r.desdeTurno + 1 >= turnosTregua) {
      r.estado = 'paz';
      r.desdeTurno = estado.turno + 1;
      eventos.push(evento(estado, null, null, { tipo: 'tregua-terminada', entre: idsDeClave(clave) }));
    }
    if (r.avisoDesdeTurno !== null && estado.turno >= r.avisoDesdeTurno + vigenciaAviso) {
      r.avisoGuerraPor = null;
      r.avisoDesdeTurno = null;
    }
  }
}

// ---------------------------------------------------------------------------
// Conocer a otro (después de recalcular la niebla; en crearPartida sin eventos)
// ---------------------------------------------------------------------------

/**
 * Para cada par X, Y no eliminados (en ordenJugadores): si X ve con niebla 2 una unidad o ciudad de Y y
 * aún no lo conoce, se conocen los dos a la vez, con un 'jugador-conocido' para cada uno. Con `eventos`
 * null (crearPartida) no emite nada.
 */
export function revisarConocidos(estado: EstadoJuego, eventos: Evento[] | null): void {
  const orden = estado.ordenJugadores;
  const vivo = (id: IdJugador): boolean => !estado.jugadores[id]!.eliminado;
  // ve[X] = dueños de las unidades/ciudades que X ve ahora con niebla 2. (Set ≈ set() de Python.)
  const ve: Record<IdJugador, Set<IdJugador>> = {};
  for (const id of orden) ve[id] = new Set();
  const mirar = (dueno: IdJugador, mundo: string, h: { q: number; r: number }): void => {
    if (!tiene(estado.jugadores, dueno) || !vivo(dueno)) return;
    const m = estado.mundos[mundo];
    if (m === undefined) return;
    const i = indiceDeHex(m, h);
    if (i === null) return;
    for (const x of orden) {
      if (x === dueno || !vivo(x)) continue;
      if (m.niebla[x]?.[i] === 2) ve[x]!.add(dueno);
    }
  };
  for (const id of idsOrdenados(estado.unidades)) {
    const u = estado.unidades[id]!;
    mirar(u.dueno, u.mundo, u.posicion);
  }
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    mirar(c.dueno, c.mundo, c.posicion);
  }
  for (const x of orden) {
    if (!vivo(x)) continue;
    for (const y of orden) {
      if (y === x || !vivo(y) || !ve[x]!.has(y)) continue;
      const jx = estado.jugadores[x]!;
      if (jx.conocidos.includes(y)) continue;
      const jy = estado.jugadores[y]!;
      jx.conocidos.push(y);
      if (!jy.conocidos.includes(x)) jy.conocidos.push(x);
      if (eventos !== null) {
        eventos.push(evento(estado, x, null, { tipo: 'jugador-conocido', otro: y }));
        eventos.push(evento(estado, y, null, { tipo: 'jugador-conocido', otro: x }));
      }
    }
  }
}
