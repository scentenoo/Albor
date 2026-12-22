// IA rival (contrato formato 6, "API de la IA"; cumple `ApiIA` de types.ts).
//
// Cómo piensa un turno:
//   1. Pide al motor las acciones válidas (accionesValidas) y puntúa cada una (puntaje.ts) con los
//      pesos de su personalidad (src/data/personalidades.json).
//   2. Elige la mejor; con probabilidad `probError` de su dificultad (reglas.json → ia) elige la
//      2.ª o la 3.ª (errores a propósito, con un generador LOCAL: azar.ts).
//   3. La aplica con motor.aplicarAccion sobre su copia del estado y repite, hasta que nada valga
//      la pena; entonces 'terminar-turno'.
// Para ir rápido no vuelve a pedir accionesValidas tras cada acción: reusa la lista y el motor
// confirma cada una al aplicarla (si ya no sirve, la descarta). La pide de nuevo cuando algo
// grande cambia (compra, ciudad nueva, guerra, frontera, una unidad que llega junto a un enemigo).
// Nunca modifica el estado: cada aplicarAccion devuelve uno nuevo.
import { hexesEnRadio } from '../hex.ts';
import { IA } from './constantes.ts';
import { AzarLocal, semillaIA } from './azar.ts';
import { calcularCaminos, calcularPlan, type Plan } from './plan.ts';
import { puntuarTodas, type MemoriaTurno, type Puntuada } from './puntaje.ts';
import { construirVista, porId } from './vista.ts';
import type { Accion, ApiIA, EstadoJuego, Evento, IdJugador, Motor, OpcionesIA, SoloLectura, TurnoIA } from '../types.ts';

export { semillaIA } from './azar.ts';

/** Acciones tras las cuales se vuelve a pedir la lista completa al motor. */
// (accionesValidas es lo más caro del turno: con 17 unidades ≈ 80 ms en mediano. Lo comprado no se mueve
// el mismo turno —reglas.unidadCompradaPuedeActuar es false— y lo que abre un edificio, una
// especialización o una frontera nueva se aprovecha el turno siguiente; los ataques nuevos tras
// moverse o declarar los arma ataquesDesde.)
const CAMBIAN_LISTA: ReadonlySet<Accion['tipo']> = new Set<Accion['tipo']>(['fundar-ciudad']);
/** Eventos tras los cuales se rehace el plan (sitios, caminos, casillas trabajadas). */
const CAMBIAN_PLAN: ReadonlySet<Evento['tipo']> = new Set<Evento['tipo']>([
  'ciudad-fundada',
  'asentamiento-sumado',
  'ciudad-capturada',
  'frontera-expandida',
  'guerra-declarada',
  'paz-firmada',
]);

function mismaAccion(a: Accion, b: Accion): boolean {
  // Las acciones son objetos planos y chicos: compararlas como texto es simple y exacto.
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Ataques que una unidad puede hacer ahora desde donde quedó (tras moverse). En vez de pedir otra vez
 * toda la lista al motor (caro), se arman las candidatas a su alcance y se revisan con preverCombate,
 * que es la misma cuenta que usa el motor para aceptar 'atacar'.
 */
function ataquesDesde(motor: Motor, e: SoloLectura<EstadoJuego>, yo: IdJugador, unidad: string): Accion[] {
  const u = e.unidades[unidad];
  if (u === undefined || u.haActuado || u.movimientosRestantes <= 0) return [];
  const v = construirVista(motor, e, yo);
  if (v.guerras.length === 0) return [];
  const alcance = Math.max(1, motor.datos.unidades[u.tipo]?.alcance ?? 1);
  const salida: Accion[] = [];
  for (const h of hexesEnRadio(u.posicion, alcance)) {
    if (h.q === u.posicion.q && h.r === u.posicion.r) continue;
    const hayEnemigo =
      v.ajenasVisibles.some((o) => v.guerras.includes(o.dueno) && o.posicion.q === h.q && o.posicion.r === h.r) ||
      v.ciudadesAjenas.some((c) => v.guerras.includes(c.dueno) && c.posicion.q === h.q && c.posicion.r === h.r);
    if (hayEnemigo && motor.preverCombate(e, unidad, h).posible) salida.push({ tipo: 'atacar', jugador: yo, unidad, objetivo: h });
  }
  return salida;
}

/** Lo que decide la IA y el estado al que llega (lo comparten decidirTurno y jugarTurno). */
interface TurnoJugado extends TurnoIA {
  estado: SoloLectura<EstadoJuego> | null;
  eventos: Evento[];
}

function jugar(motor: Motor, estado: SoloLectura<EstadoJuego>, jugador: IdJugador, opciones: OpcionesIA | undefined): TurnoJugado {
  const j = estado.jugadores[jugador];
  if (j === undefined) throw new Error(`La IA no encuentra al jugador '${jugador}'.`);
  if (estado.jugadorActivo !== jugador) throw new Error(`No es el turno de ${j.nombre}: la IA solo juega al jugador activo.`);
  if (j.esHumano) throw new Error(`${j.nombre} es humano: la IA no juega por él.`);
  if (estado.final.estado === 'terminada') throw new Error('La partida terminó: no hay turno que decidir.');

  const maxAcciones = Math.max(1, opciones?.maxAcciones ?? IA.maxAcciones);
  const conRazones = opciones?.conRazones === true;
  const azar = new AzarLocal(semillaIA(estado, jugador));
  const mem: MemoriaTurno = { movidas: new Map(), caminos: 0, pasos: new Map() };
  const acciones: Accion[] = [];
  const razones: { motivo: string; puntaje: number }[] = [];
  const eventos: Evento[] = [];
  let ultimo: SoloLectura<EstadoJuego> | null = null;

  let e: SoloLectura<EstadoJuego> = estado;
  let lista: Accion[] = motor.accionesValidas(e, jugador);
  let fresca = true; // la lista es de este mismo estado
  let refrescos = 0; // veces que se pidió de nuevo la lista (con tope, para cumplir el presupuesto)
  let v = construirVista(motor, e, jugador);
  let plan: Plan = calcularPlan(v);

  while (acciones.length < maxAcciones - 1) {
    const puntuadas: Puntuada[] = puntuarTodas(v, plan, mem, lista);
    if (puntuadas.length === 0) break;
    // Error a propósito: con probabilidad probError, la 2.ª o la 3.ª en vez de la mejor.
    let elegida = 0;
    if (v.dif.probError > 0 && puntuadas.length > 1 && azar.siguiente() < v.dif.probError) {
      elegida = 1 + Math.floor(azar.siguiente() * Math.min(2, puntuadas.length - 1));
    }
    const orden = [elegida, ...puntuadas.map((_, i) => i).filter((i) => i !== elegida)];
    let hecha: { p: Puntuada; estado: SoloLectura<EstadoJuego>; eventos: Evento[] } | null = null;
    const descartadas: Accion[] = [];
    for (const i of orden) {
      const p = puntuadas[i]!;
      const r = motor.aplicarAccion(e, p.accion);
      if (r.ok) {
        hecha = { p, estado: r.estado, eventos: r.eventos };
        break;
      }
      // Con la lista vieja puede haber acciones que ya no sirven: se descartan y se prueba otra.
      if (fresca) throw new Error(`La IA eligió una acción que el motor rechazó: ${r.motivo}`);
      descartadas.push(p.accion);
    }
    if (hecha === null) {
      if (fresca || refrescos >= IA.refrescosPorTurno) break;
      lista = motor.accionesValidas(e, jugador);
      fresca = true;
      refrescos++;
      continue;
    }
    const a = hecha.p.accion;
    acciones.push(a);
    if (conRazones) razones.push({ motivo: hecha.p.motivo, puntaje: Math.round(hecha.p.puntaje * 10) / 10 });
    e = hecha.estado;
    ultimo = hecha.estado;
    eventos.push(...hecha.eventos);
    if (e.final.estado === 'terminada') {
      // La acción terminó la partida (victoria sin seguir): ya no se acepta 'terminar-turno'.
      return { acciones, razones, estado: ultimo, eventos };
    }
    if (a.tipo === 'mover-unidad') mem.movidas.set(a.unidad, (mem.movidas.get(a.unidad) ?? 0) + 1);
    if (a.tipo === 'construir-camino') mem.caminos++;

    const rehacerLista =
      refrescos < IA.refrescosPorTurno &&
      (CAMBIAN_LISTA.has(a.tipo) || hecha.eventos.some((ev) => CAMBIAN_PLAN.has(ev.tipo) || ev.tipo === 'vestigio-encontrado'));
    if (rehacerLista) {
      lista = motor.accionesValidas(e, jugador);
      fresca = true;
      refrescos++;
    } else {
      // Fuera la acción hecha, las que fallaron y (si atacó) lo demás de esa unidad: ya no le queda movimiento.
      const unidadQueAtaco = a.tipo === 'atacar' ? a.unidad : null;
      lista = lista.filter(
        (x) =>
          !mismaAccion(x, a) &&
          !descartadas.some((d) => mismaAccion(d, x)) &&
          !(unidadQueAtaco !== null && (x.tipo === 'mover-unidad' || x.tipo === 'atacar') && x.unidad === unidadQueAtaco),
      );
      if (a.tipo === 'mover-unidad') lista.push(...ataquesDesde(motor, e, jugador, a.unidad));
      if (a.tipo === 'declarar-guerra') {
        for (const u of Object.values(e.unidades).filter((x) => x.dueno === jugador).sort(porId)) lista.push(...ataquesDesde(motor, e, jugador, u.id));
      }
      fresca = false;
    }
    v = construirVista(motor, e, jugador);
    if (hecha.eventos.some((ev) => CAMBIAN_PLAN.has(ev.tipo))) plan = calcularPlan(v);
    else if (a.tipo === 'construir-camino') plan = { ...plan, caminos: calcularCaminos(v) };
  }

  const fin: Accion = { tipo: 'terminar-turno', jugador };
  const r = motor.aplicarAccion(e, fin);
  if (!r.ok) throw new Error(`El motor rechazó terminar el turno: ${r.motivo}`);
  acciones.push(fin);
  eventos.push(...r.eventos);
  if (conRazones) razones.push({ motivo: 'Termina el turno', puntaje: 0 });
  return { acciones, razones, estado: r.estado, eventos };
}

/** ApiIA.decidirTurno: las acciones del turno (todas dan ok aplicadas en orden desde `estado`). */
export function decidirTurno(motor: Motor, estado: SoloLectura<EstadoJuego>, jugador: IdJugador, opciones?: OpcionesIA): TurnoIA {
  const t = jugar(motor, estado, jugador, opciones);
  return { acciones: t.acciones, razones: t.razones };
}

/**
 * ApiIA.jugarTurno: decidir + aplicar. La IA ya aplicó cada acción con el motor al decidir (así
 * comprobó que dan ok), de modo que aquí se devuelve ese mismo resultado sin aplicarlas dos veces.
 */
export function jugarTurno(
  motor: Motor,
  estado: SoloLectura<EstadoJuego>,
  jugador: IdJugador,
  opciones?: OpcionesIA,
): { estado: SoloLectura<EstadoJuego>; acciones: Accion[]; eventos: Evento[] } {
  const t = jugar(motor, estado, jugador, opciones);
  if (t.estado === null) throw new Error('La IA no hizo ninguna acción.');
  return { estado: t.estado, acciones: t.acciones, eventos: t.eventos };
}

/** Revisión de forma: si la firma no calza con ApiIA, tsc avisa aquí. */
export const apiIA = { decidirTurno, jugarTurno } satisfies ApiIA;
