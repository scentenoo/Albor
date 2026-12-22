// Entrada única de las acciones: aplicarAccion y accionesValidas.
//
// Cada acción tiene dos partes: `validar` (solo mira el estado y devuelve el motivo del rechazo en
// español, o null si se puede) y `ejecutar` (aplica la acción sobre una COPIA del estado).
// accionesValidas arma candidatas y las pasa por el mismo `validar` (más la regla de combate),
// así la lista coincide exactamente con lo que aplicarAccion acepta.
import { revisarAparicionEInspiracion } from '../aparicion.ts';
import { recalcularConexiones } from '../conexion.ts';
import { calcularCombate, ejecutarAtaque } from '../combate.ts';
import {
  ejecutarAvisarGuerra,
  ejecutarDeclararGuerra,
  ejecutarProponerPaz,
  ejecutarResponderPaz,
  revisarConocidos,
  validarAvisarGuerra,
  validarDeclararGuerra,
  validarProponerPaz,
  validarResponderPaz,
} from '../diplomacia.ts';
import { hexDeIndice, hexesEnRadio, indiceDeHex } from '../hex.ts';
import { terminarTurno, revisarEliminados } from '../turno.ts';
import { clavesAlfabeticas, clonar, clonarParaAccion, esHex, idsOrdenados, lugar, tiene, type Datos, type Estado } from '../util.ts';
import {
  ejecutarComprarEtapa,
  revisarCercaDeGanar,
  revisarHumanosEliminados,
  revisarVictorias,
  validarComprarEtapa,
} from '../victorias.ts';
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
import { calcularAlcance, destinosDeAlcance, destinosPosibles, ejecutarMover, validarMover } from './mover.ts';
import type { Accion, AccionMoverUnidad, Especializacion, EstadoJuego, Evento, IdJugador, ResultadoAccion, TipoEvento } from '../types.ts';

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
  // (A) Etapa 6: diplomacia y "cerca de ganar". 'compra' va aparte (solo la etapa del Horizonte).
  'guerra-declarada',
  'paz-firmada',
  'cerca-de-ganar',
];

/** ¿Va a cronica.hitos? Las compras solo si son una etapa del Horizonte (contratos.md, "Hitos"). */
export function esHito(ev: Evento): boolean {
  // Dentro del `if`, TypeScript sabe que `ev` es el evento de compra y deja leer `ev.que`.
  if (ev.tipo === 'compra') return ev.que === 'etapa-horizonte';
  return HITOS.includes(ev.tipo);
}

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
    case 'comprar-etapa-horizonte':
      return validarComprarEtapa(datos, estado, accion);
    case 'avisar-guerra':
      return validarAvisarGuerra(estado, accion);
    case 'declarar-guerra':
      return validarDeclararGuerra(datos, estado, accion);
    case 'proponer-paz':
      return validarProponerPaz(estado, accion);
    case 'responder-paz':
      return validarResponderPaz(estado, accion);
    case 'terminar-turno':
      return null;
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
    case 'comprar-etapa-horizonte':
      return ejecutarComprarEtapa(datos, e, accion, eventos);
    case 'avisar-guerra':
      return ejecutarAvisarGuerra(e, accion, eventos);
    case 'declarar-guerra':
      return ejecutarDeclararGuerra(e, accion, eventos);
    case 'proponer-paz':
      return ejecutarProponerPaz(e, accion, eventos);
    case 'responder-paz':
      return ejecutarResponderPaz(e, accion, eventos);
    case 'terminar-turno':
      return terminarTurno(datos, e, accion.jugador, eventos);
    default: {
      const sinCaso: never = accion;
      throw new Error(`Acción sin implementar: ${(sinCaso as Accion).tipo}`);
    }
  }
}

export function aplicarAccion(datos: Datos, estado: Estado, accion: Accion): ResultadoAccion {
  // Copia ligera (util.ts → clonarParaAccion): el estado que entró no se toca nunca.
  return aplicarConCopia(datos, estado, accion, clonarParaAccion);
}

/**
 * La versión anterior (copia profunda entera con structuredClone). Solo para la prueba de
 * equivalencia (copia-ligera.ts): debe dar exactamente el mismo resultado que aplicarAccion.
 */
export function aplicarAccionReferencia(datos: Datos, estado: Estado, accion: Accion): ResultadoAccion {
  return aplicarConCopia(datos, estado, accion, clonar);
}

/** Valida, copia con `copiar` y aplica la acción con todas las revisiones del contrato sobre la copia. */
function aplicarConCopia(datos: Datos, estado: Estado, accion: Accion, copiar: (estado: Estado) => EstadoJuego): ResultadoAccion {
  const motivo = validarAccion(datos, estado, accion);
  if (motivo !== null) return { ok: false, motivo };
  const e = copiar(estado); // el estado que entró no se toca nunca
  const eventos: Evento[] = [];
  ejecutar(datos, e, accion, eventos);
  revisarEliminados(datos, e, eventos);
  // Formato 5: Ciudad.conectada al día (sus eventos van después de los de la acción, antes de la niebla).
  recalcularConexiones(datos, e, eventos);
  recalcularNiebla(datos, e);
  // Formato 6, orden del contrato: … → conocidos → victorias → cerca de ganar → aparición → inspiración.
  revisarConocidos(e, eventos);
  revisarVictorias(datos, e, eventos);
  revisarCercaDeGanar(datos, e, eventos);
  // (A) Si cayeron todos los humanos, termina como al límite (después de anotar victorias como Dominio).
  revisarHumanosEliminados(datos, e, eventos);
  // Formato 4: aparición de ramas e inspiración (sus eventos van al final).
  revisarAparicionEInspiracion(datos, e, eventos);
  for (const ev of eventos) if (esHito(ev)) e.cronica.hitos.push(structuredClone(ev));
  return { ok: true, estado: e, eventos };
}

// ---------------------------------------------------------------------------
// accionesValidas
// ---------------------------------------------------------------------------

/** Ids de las unidades del jugador, por id numérico. */
function unidadesDe(estado: Estado, jugador: IdJugador): string[] {
  return idsOrdenados(estado.unidades).filter((id) => estado.unidades[id]!.dueno === jugador);
}

/** ¿accionesValidas puede devolver algo para este jugador ahora? */
function puedeActuar(estado: Estado, jugador: IdJugador): boolean {
  return estado.final.estado !== 'terminada' && jugador === estado.jugadorActivo && tiene(estado.jugadores, jugador);
}

/**
 * Todas las acciones que aplicarAccion aceptaría ahora para `jugador`, en orden fijo: por tipo en el
 * orden de la unión Accion, luego unidad/ciudad por id numérico, luego casilla por índice, luego id
 * de datos en orden alfabético. Cada candidata pasa por `validarAccion` (las de mover, por el mismo
 * validarMover, pero con la búsqueda de su unidad ya hecha).
 *
 * Etapa 5 (rendimiento): antes se llamaba calcularAlcance una vez por unidad para listar destinos y
 * OTRA vez por cada destino al validarlo (80–150 ms con 17 unidades). Ahora es UNA búsqueda por
 * unidad, reutilizada para todos sus destinos. La lista y su orden son exactamente los de
 * `accionesValidasReferencia` (la versión anterior, que queda para la prueba de equivalencia).
 */
export function accionesValidas(datos: Datos, estado: Estado, jugador: IdJugador): Accion[] {
  if (!puedeActuar(estado, jugador)) return [];
  const unidades = unidadesDe(estado, jugador);
  // mover-unidad: una búsqueda por unidad; destinos por índice de casilla.
  const movidas: Accion[] = [];
  for (const id of unidades) {
    const u = estado.unidades[id]!;
    if (u.haActuado || u.movimientosRestantes <= 0) continue;
    const m = estado.mundos[u.mundo]!;
    const al = calcularAlcance(datos, estado, u);
    for (const i of destinosDeAlcance(estado, u, al)) {
      // `satisfies`: revisa que el objeto sea una AccionMoverUnidad sin cambiar su tipo.
      const a = { tipo: 'mover-unidad', jugador, unidad: id, destino: hexDeIndice(m, i) } satisfies AccionMoverUnidad;
      // Las mismas revisiones que validarAccion: la común y validarMover (con el alcance ya hecho).
      if (revisarComun(estado, a) === null && validarMover(datos, estado, a, al) === null) movidas.push(a);
    }
  }
  const resto = candidatasSinMover(datos, estado, jugador, unidades).filter((a) => validarAccion(datos, estado, a) === null);
  return [...movidas, ...resto]; // mover-unidad va primero en el orden de la unión
}

/**
 * La versión anterior de accionesValidas (antes de la etapa 5): destinos con destinosPosibles y cada
 * candidata validada desde cero con validarAccion (calcularAlcance otra vez por cada destino). Es
 * lenta; solo la usan las pruebas para comprobar que accionesValidas da exactamente lo mismo.
 */
export function accionesValidasReferencia(datos: Datos, estado: Estado, jugador: IdJugador): Accion[] {
  if (!puedeActuar(estado, jugador)) return [];
  const unidades = unidadesDe(estado, jugador);
  const candidatas: Accion[] = [];
  for (const id of unidades) {
    const u = estado.unidades[id]!;
    if (u.haActuado || u.movimientosRestantes <= 0) continue;
    const m = estado.mundos[u.mundo]!;
    for (const i of destinosPosibles(datos, estado, u)) {
      candidatas.push({ tipo: 'mover-unidad', jugador, unidad: id, destino: hexDeIndice(m, i) });
    }
  }
  candidatas.push(...candidatasSinMover(datos, estado, jugador, unidades));
  return candidatas.filter((a) => validarAccion(datos, estado, a) === null);
}

/** Candidatas de todos los tipos salvo mover-unidad, en el orden de accionesValidas (sin validar). */
function candidatasSinMover(datos: Datos, estado: Estado, jugador: IdJugador, unidades: readonly string[]): Accion[] {
  const candidatas: Accion[] = [];
  const ciudades = idsOrdenados(estado.ciudades).filter((id) => estado.ciudades[id]!.dueno === jugador);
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
  // comprar-etapa-horizonte (formato 6): una por ciudad propia; validar descarta las que no son Academia, etc.
  for (const c of ciudades) candidatas.push({ tipo: 'comprar-etapa-horizonte', jugador, ciudad: c });
  for (const t of clavesAlfabeticas(datos.tecnologias)) candidatas.push({ tipo: 'investigar', jugador, tecnologia: t });
  for (const c of ciudades) for (const esp of ESPECIALIZACIONES) candidatas.push({ tipo: 'especializar', jugador, ciudad: c, especializacion: esp });
  for (const c of ciudades) candidatas.push({ tipo: 'expandir-frontera', jugador, ciudad: c });
  // Diplomacia (formato 6): en el orden de la unión, y dentro por ordenJugadores (responder-paz: acepta primero).
  const otros = estado.ordenJugadores.filter((id) => id !== jugador);
  for (const o of otros) candidatas.push({ tipo: 'avisar-guerra', jugador, contra: o });
  for (const o of otros) candidatas.push({ tipo: 'declarar-guerra', jugador, contra: o });
  for (const o of otros) candidatas.push({ tipo: 'proponer-paz', jugador, a: o });
  for (const o of otros) {
    candidatas.push({ tipo: 'responder-paz', jugador, de: o, acepta: true });
    candidatas.push({ tipo: 'responder-paz', jugador, de: o, acepta: false });
  }
  candidatas.push({ tipo: 'terminar-turno', jugador });
  return candidatas;
}
