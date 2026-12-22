// Entrada única de las acciones: aplicarAccion y accionesValidas.
//
// Cada acción tiene dos partes: `validar` (solo mira el estado y devuelve el motivo del rechazo en
// español, o null si se puede) y `ejecutar` (aplica la acción sobre una COPIA del estado).
// accionesValidas arma candidatas y las pasa por el mismo `validar` (más la regla de combate),
// así la lista coincide exactamente con lo que aplicarAccion acepta.
import { revisarAparicionEInspiracion } from '../aparicion.ts';
import { recalcularConexiones } from '../conexion.ts';
import { calcularCombate, ejecutarAtaque } from '../combate.ts';
import { hexDeIndice, hexesEnRadio, indiceDeHex } from '../hex.ts';
import { terminarTurno, revisarEliminados } from '../turno.ts';
import { clavesAlfabeticas, clonar, esHex, idsOrdenados, lugar, tiene, type Datos, type Estado } from '../util.ts';
import { recalcularNiebla } from '../vision.ts';
import {
  validarComprarEdificio,
  validarComprarMejora,
  validarComprarUnidad,
  ejecutarComprarEdificio,
  ejecutarComprarMejora,
  ejecutarComprarUnidad,
  ejecutarConstruirCamino,
  validarConstruirCamino,
  casillasPropias,
} from './comprar.ts';
import {
  ejecutarEspecializar,
  ejecutarExpandir,
  ejecutarInvestigar,
  validarEspecializar,
  validarExpandir,
  validarInvestigar,
} from './ciudad.ts';
import { ejecutarFundar, validarFundar } from './fundar.ts';
import { destinosPosibles, ejecutarMover, validarMover } from './mover.ts';
import type { Accion, Especializacion, EstadoJuego, Evento, IdJugador, ResultadoAccion, TipoEvento } from '../types.ts';

/** Eventos que también van a cronica.hitos (contrato). */
const HITOS: readonly TipoEvento[] = [
  'ciudad-fundada',
  'ciudad-capturada',
  'asentamiento-sumado',
  'ciudad-especializada',
  'tecnologia-completada',
  'jugador-eliminado',
  'victoria',
  'partida-terminada',
];

// Una entrada por cada Especializacion: `satisfies Record<...>` hace que tsc avise si la unión crece
// y aquí falta una clave (o sobra una). La lista se ordena alfabéticamente para que sea determinista.
const TODAS_ESPECIALIZACIONES = { academia: true, forja: true } as const satisfies Record<Especializacion, true>;
// Object.keys devuelve string[]; el cast es seguro porque las claves salen del Record de arriba.
const ESPECIALIZACIONES = clavesAlfabeticas(TODAS_ESPECIALIZACIONES) as readonly Especializacion[];

/** Revisión común: partida en curso, jugador que existe y tiene el turno. */
function revisarComun(estado: Estado, accion: unknown): string | null {
  if (estado.final.estado === 'terminada') return 'La partida terminó.';
  if (typeof accion !== 'object' || accion === null) return 'La acción no es válida.';
  const { tipo, jugador } = accion as { tipo?: unknown; jugador?: unknown };
  if (typeof tipo !== 'string') return 'La acción no dice qué hacer.';
  if (!tiene(estado.jugadores, jugador)) return 'Ese jugador no existe.';
  if (jugador !== estado.jugadorActivo) return 'No es tu turno.';
  return null;
}

/** Motivo del rechazo, o null si la acción se puede hacer ahora. No cambia nada. */
export function validarAccion(datos: Datos, estado: Estado, accion: Accion): string | null {
  const comun = revisarComun(estado, accion);
  if (comun !== null) return comun;
  // `switch` sobre la unión discriminada: en cada caso TypeScript sabe qué campos tiene `accion`.
  switch (accion.tipo) {
    case 'mover-unidad':
      return validarMover(datos, estado, accion);
    case 'atacar': {
      if (!tiene(estado.unidades, accion.unidad)) return 'Esa unidad no existe.';
      if (estado.unidades[accion.unidad]!.dueno !== accion.jugador) return 'Esa unidad no es tuya.';
      if (!esHex(accion.objetivo)) return 'El objetivo no es una casilla válida.';
      const p = calcularCombate(datos, estado, accion.unidad, accion.objetivo);
      return p.posible ? null : p.motivo;
    }
    case 'fundar-ciudad':
      return validarFundar(datos, estado, accion);
    case 'comprar-unidad':
      return validarComprarUnidad(datos, estado, accion);
    case 'comprar-edificio':
      return validarComprarEdificio(datos, estado, accion);
    case 'comprar-mejora':
      return validarComprarMejora(datos, estado, accion);
    case 'construir-camino':
      return validarConstruirCamino(datos, estado, accion);
    case 'investigar':
      return validarInvestigar(datos, estado, accion);
    case 'especializar':
      return validarEspecializar(datos, estado, accion);
    case 'expandir-frontera':
      return validarExpandir(datos, estado, accion);
    case 'terminar-turno':
      return null;
    case 'comprar-etapa-horizonte':
    case 'declarar-guerra':
    case 'proponer-paz':
    case 'responder-paz':
      return 'Llega en la etapa 5.';
    default: {
      // Si la unión Accion crece y falta un caso, `never` hace que tsc avise aquí.
      const sinCaso: never = accion;
      void sinCaso;
      return 'Acción desconocida.';
    }
  }
}

/** Aplica sobre la copia una acción ya validada. */
function ejecutar(datos: Datos, e: EstadoJuego, accion: Accion, eventos: Evento[]): void {
  switch (accion.tipo) {
    case 'mover-unidad':
      return ejecutarMover(datos, e, accion, eventos);
    case 'atacar': {
      const motivo = ejecutarAtaque(datos, e, accion.unidad, accion.objetivo, eventos);
      if (motivo !== null) throw new Error(`Combate validado que no se pudo aplicar: ${motivo}`);
      return;
    }
    case 'fundar-ciudad':
      return ejecutarFundar(datos, e, accion, eventos);
    case 'comprar-unidad':
      return ejecutarComprarUnidad(datos, e, accion, eventos);
    case 'comprar-edificio':
      return ejecutarComprarEdificio(datos, e, accion, eventos);
    case 'comprar-mejora':
      return ejecutarComprarMejora(datos, e, accion, eventos);
    case 'construir-camino':
      return ejecutarConstruirCamino(datos, e, accion, eventos);
    case 'investigar':
      return ejecutarInvestigar(datos, e, accion);
    case 'especializar':
      return ejecutarEspecializar(datos, e, accion, eventos);
    case 'expandir-frontera':
      return ejecutarExpandir(datos, e, accion, eventos);
    case 'terminar-turno':
      return terminarTurno(datos, e, accion.jugador, eventos);
    default:
      throw new Error(`Acción sin implementar: ${accion.tipo}`);
  }
}

export function aplicarAccion(datos: Datos, estado: Estado, accion: Accion): ResultadoAccion {
  const motivo = validarAccion(datos, estado, accion);
  if (motivo !== null) return { ok: false, motivo };
  const e = clonar(estado); // el estado que entró no se toca nunca
  const eventos: Evento[] = [];
  ejecutar(datos, e, accion, eventos);
  revisarEliminados(datos, e, eventos);
  // Formato 5: Ciudad.conectada al día (sus eventos van después de los de la acción, antes de la niebla).
  recalcularConexiones(datos, e, eventos);
  recalcularNiebla(datos, e);
  // Formato 4: justo después de la niebla, aparición de ramas e inspiración (sus eventos van al final).
  revisarAparicionEInspiracion(datos, e, eventos);
  for (const ev of eventos) if (HITOS.includes(ev.tipo)) e.cronica.hitos.push(structuredClone(ev));
  return { ok: true, estado: e, eventos };
}

// ---------------------------------------------------------------------------
// accionesValidas
// ---------------------------------------------------------------------------

/**
 * Todas las acciones que aplicarAccion aceptaría ahora para `jugador`, en orden fijo: por tipo en el
 * orden de la unión Accion, luego unidad/ciudad por id numérico, luego casilla por índice, luego id
 * de datos en orden alfabético. Cada candidata pasa por `validarAccion`.
 */
export function accionesValidas(datos: Datos, estado: Estado, jugador: IdJugador): Accion[] {
  if (estado.final.estado === 'terminada' || jugador !== estado.jugadorActivo || !tiene(estado.jugadores, jugador)) return [];
  const candidatas: Accion[] = [];
  const unidades = idsOrdenados(estado.unidades).filter((id) => estado.unidades[id]!.dueno === jugador);
  const ciudades = idsOrdenados(estado.ciudades).filter((id) => estado.ciudades[id]!.dueno === jugador);

  // mover-unidad: destinos de la búsqueda, por índice de casilla.
  for (const id of unidades) {
    const u = estado.unidades[id]!;
    if (u.haActuado || u.movimientosRestantes <= 0) continue;
    const m = estado.mundos[u.mundo]!;
    for (const i of destinosPosibles(datos, estado, u)) {
      candidatas.push({ tipo: 'mover-unidad', jugador, unidad: id, destino: hexDeIndice(m, i) });
    }
  }
  // atacar: casillas a alcance (1 cuerpo a cuerpo), por índice.
  for (const id of unidades) {
    const u = estado.unidades[id]!;
    if (u.haActuado || u.movimientosRestantes <= 0 || !tiene(datos.unidades, u.tipo)) continue;
    const m = estado.mundos[u.mundo]!;
    const alcance = Math.max(1, datos.unidades[u.tipo]!.alcance ?? 1);
    const indices = hexesEnRadio(u.posicion, alcance)
      .map((h) => indiceDeHex(m, h))
      .filter((i): i is number => i !== null)
      .sort((a, b) => a - b);
    for (const i of indices) candidatas.push({ tipo: 'atacar', jugador, unidad: id, objetivo: hexDeIndice(m, i) });
  }
  for (const id of unidades) candidatas.push({ tipo: 'fundar-ciudad', jugador, unidad: id });
  for (const c of ciudades) for (const t of clavesAlfabeticas(datos.unidades)) candidatas.push({ tipo: 'comprar-unidad', jugador, ciudad: c, tipoUnidad: t });
  for (const c of ciudades) for (const b of clavesAlfabeticas(datos.edificios)) candidatas.push({ tipo: 'comprar-edificio', jugador, ciudad: c, edificio: b });
  for (const mundoId of Object.keys(estado.mundos).sort()) {
    const m = estado.mundos[mundoId]!;
    for (const i of casillasPropias(estado, jugador, mundoId)) {
      for (const mej of clavesAlfabeticas(datos.mejoras)) {
        candidatas.push({ tipo: 'comprar-mejora', jugador, lugar: lugar(mundoId, hexDeIndice(m, i)), mejora: mej });
      }
    }
  }
  // construir-camino (formato 5): una por casilla propia, por índice; validar descarta las que no.
  for (const mundoId of Object.keys(estado.mundos).sort()) {
    const m = estado.mundos[mundoId]!;
    for (const i of casillasPropias(estado, jugador, mundoId)) {
      candidatas.push({ tipo: 'construir-camino', jugador, lugar: lugar(mundoId, hexDeIndice(m, i)) });
    }
  }
  for (const t of clavesAlfabeticas(datos.tecnologias)) candidatas.push({ tipo: 'investigar', jugador, tecnologia: t });
  for (const c of ciudades) for (const esp of ESPECIALIZACIONES) candidatas.push({ tipo: 'especializar', jugador, ciudad: c, especializacion: esp });
  for (const c of ciudades) candidatas.push({ tipo: 'expandir-frontera', jugador, ciudad: c });
  candidatas.push({ tipo: 'terminar-turno', jugador });
  return candidatas.filter((a) => validarAccion(datos, estado, a) === null);
}
