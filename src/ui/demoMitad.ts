// ?demo=mitad: juega sola unos 24 turnos (y ?demo=final, hasta el límite de turnos) con acciones legales (las que lista el motor), para medir el
// dibujo "a mitad de partida": varias ciudades, unidades repartidas y mucho mapa explorado.
// Es como jugar a mano muy rápido: cada paso es `enviar(accion)` (pasa por aplicarAccion). No es la IA
// rival; es un guion simple y determinista (sin Math.random) solo para capturas y pruebas a ojo.
import { tieneCamino } from '../engine/caminos.ts';
import { hexesEnRadio, indiceDeHex, vecinos } from '../engine/hex.ts';
import type { Accion, EstadoJuego, SoloLectura } from '../engine/types.ts';
import { enviar, motor, partidaActual } from './partida.ts';

/** Turno al que se llega (la captura de Samir era del turno 24). */
const TURNO_META = 25;
const MAX_UNIDADES = 5;
const MAX_ACCIONES_TURNO = 25;
/** Caminos por turno (desde que se aprende Caminos de Piedra), para ver caminos a mitad de partida. */
const CAMINOS_POR_TURNO = 2;
/** Mejoras por turno (etapa 4d: medir el dibujo con granjas, minas y muelles a la vista). */
const MEJORAS_POR_TURNO = 2;
/** Orden de investigación: caminos primero y luego lo que abre mejoras distintas. */
const PREFERIDAS = ['caminos-de-piedra', 'recoleccion', 'mineria', 'agricultura', 'pesca', 'surcos-y-semillas'];

/** Cuántas casillas sin ver (niebla 0) hay a 2 pasos del destino: moverse hacia ahí explora. */
function porVer(e: SoloLectura<EstadoJuego>, a: Extract<Accion, { tipo: 'mover-unidad' }>): number {
  const u = e.unidades[a.unidad];
  const mundo = u === undefined ? undefined : e.mundos[u.mundo];
  if (mundo === undefined) return 0;
  const niebla = mundo.niebla[e.jugadorActivo] ?? [];
  let n = 0;
  for (const h of hexesEnRadio(a.destino, 2)) {
    const i = indiceDeHex(mundo, h);
    if (i !== null && (niebla[i] ?? 0) === 0) n++;
  }
  return n;
}

/** Elige la próxima acción (o null = terminar el turno). `usadas` evita mover la misma unidad 2 veces. */
function elegir(e: SoloLectura<EstadoJuego>, validas: readonly Accion[], usadas: Set<string>): Accion | null {
  const de = <T extends Accion['tipo']>(t: T): Extract<Accion, { tipo: T }>[] =>
    validas.filter((a): a is Extract<Accion, { tipo: T }> => a.tipo === t);
  const fundar = de('fundar-ciudad')[0];
  if (fundar !== undefined) return fundar;
  if (e.jugadores[e.jugadorActivo]?.investigacionActual === null) {
    // Caminos de Piedra primero si se puede (así la mitad de partida tiene caminos que mirar).
    const lista = de('investigar');
    const inv = PREFERIDAS.map((t) => lista.find((a) => a.tecnologia === t)).find((a) => a !== undefined) ?? lista[0];
    if (inv !== undefined) return inv;
  }
  // Primero colonos hasta tener ~3 ciudades (como la partida de la captura); después, otras unidades.
  const mias = Object.values(e.unidades).filter((u) => u.dueno === e.jugadorActivo);
  const colonos = mias.filter((u) => motor.datos.unidades[u.tipo]?.puedeFundar === true).length;
  const ciudades = Object.values(e.ciudades).filter((c) => c.dueno === e.jugadorActivo).length;
  const compras = de('comprar-unidad');
  if (ciudades + colonos < 3) {
    const colono = compras.find((a) => motor.datos.unidades[a.tipoUnidad]?.puedeFundar === true);
    if (colono !== undefined) return colono;
  } else if (mias.length < MAX_UNIDADES && compras[0] !== undefined) return compras[0];
  // Caminos: junto a otro camino o ciudad (así se arman líneas que salen de las ciudades).
  const hechos = [...usadas].filter((k) => k.startsWith('camino:')).length;
  if (ciudades >= 2 && hechos < CAMINOS_POR_TURNO) {
    const camino = de('construir-camino').find((a) => vecinos(a.lugar.hex).some((h) => tieneCamino(e, { mundo: a.lugar.mundo, hex: h })));
    if (camino !== undefined) {
      usadas.add(`camino:${camino.lugar.hex.q},${camino.lugar.hex.r}`);
      return camino;
    }
  }
  // Mejoras: la del tipo que menos hay (así se ven granjas, minas, aserraderos… y no solo una clase).
  const mejorasHechas = [...usadas].filter((k) => k.startsWith('mejora:')).length;
  const mejoras = de('comprar-mejora');
  // Solo con las ciudades ya encaminadas (si no, el oro se va en mejoras y no salen colonos).
  if (mejoras.length > 0 && (ciudades >= 2 || ciudades + colonos >= 3) && mejorasHechas < MEJORAS_POR_TURNO) {
    const cuenta = new Map<string, number>();
    for (const m of Object.values(e.mundos)) for (const c of m.casillas) if (c.mejora !== null) cuenta.set(c.mejora, (cuenta.get(c.mejora) ?? 0) + 1);
    const m = [...mejoras].sort((a, b) => (cuenta.get(a.mejora) ?? 0) - (cuenta.get(b.mejora) ?? 0))[0]!;
    usadas.add(`mejora:${m.lugar.hex.q},${m.lugar.hex.r}`);
    return m;
  }
  const edificio = de('comprar-edificio')[0];
  if (edificio !== undefined && ciudades >= 3 && e.turno % 3 === 0) return edificio;
  // Mover: cada unidad una vez por turno, hacia donde más casillas quedan por ver.
  let mejor: Extract<Accion, { tipo: 'mover-unidad' }> | null = null;
  let puntos = -1;
  for (const a of de('mover-unidad')) {
    if (usadas.has(a.unidad)) continue;
    const p = porVer(e, a);
    if (p > puntos) {
      puntos = p;
      mejor = a;
    }
  }
  if (mejor !== null) usadas.add(mejor.unidad);
  return mejor;
}

/** Juega hasta el turno TURNO_META con todos los jugadores (etapa 5: también los rivales, con este mismo guion, no con la IA). */
export function jugarHastaMitad(): void {
  jugarHasta(TURNO_META);
}

/** ?demo=final (etapa 6): el mismo guion hasta que la partida termina (límite de turnos), para la crónica. */
export function jugarHastaFinal(): void {
  jugarHasta(Number.POSITIVE_INFINITY);
}

function jugarHasta(meta: number): void {
  let seguridad = 0;
  while (partidaActual().turno < meta && partidaActual().final.estado !== 'terminada' && seguridad++ < 1000) {
    const usadas = new Set<string>();
    for (let k = 0; k < MAX_ACCIONES_TURNO; k++) {
      const e = partidaActual();
      const accion = elegir(e, motor.accionesValidas(e, e.jugadorActivo), usadas);
      if (accion === null) break;
      if (!enviar(accion).ok) break;
    }
    const e = partidaActual();
    if (!enviar({ tipo: 'terminar-turno', jugador: e.jugadorActivo }).ok) break;
  }
}
