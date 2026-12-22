// Victorias del formato 6 (docs/contratos.md → "Rivales y victorias", "Victorias"). Cumple `ApiVictorias`
// (progresoVictorias, capitalesControladas, etapasHorizonteDe: solo leen) y trae lo que usa el motor por
// dentro: revisar victorias y "cerca de ganar" tras cada acción, la acción comprar-etapa-horizonte y el
// fin cuando caen todos los humanos.
//
// Convención: las funciones que reciben `EstadoJuego` (sin SoloLectura) MODIFICAN esa copia.
import { evento } from './comun.ts';
import { puntos, terminarPartida } from './turno.ts';
import { idsOrdenados, redondear, tiene, type Datos, type Estado } from './util.ts';
import type {
  AccionComprarEtapaHorizonte,
  EstadoJuego,
  Evento,
  IdJugador,
  ProgresoVia,
  ProgresoVictorias,
  TamanoMapa,
  ViaVictoriaMVP,
} from './types.ts';

// ---------------------------------------------------------------------------
// ApiVictorias (solo lectura)
// ---------------------------------------------------------------------------

/** Capitales originales que controla `jugador` y cuántas hay (ciudades con esCapitalOriginal). */
export function capitalesControladas(estado: Estado, jugador: IdJugador): { controla: number; total: number } {
  let controla = 0;
  let total = 0;
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (!c.esCapitalOriginal) continue;
    total++;
    if (c.dueno === jugador) controla++;
  }
  return { controla, total };
}

/** Σ etapasHorizonte de las ciudades que hoy son suyas (perder la Academia es perder sus etapas). */
export function etapasHorizonteDe(estado: Estado, jugador: IdJugador): number {
  let n = 0;
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno === jugador) n += c.etapasHorizonte;
  }
  return n;
}

/** Umbral "cerca de ganar" en enteros: u = redondear(umbralCerca × 100) (0.75 → 75). */
function umbralEntero(datos: Datos): number {
  return redondear(datos.reglas.victorias.umbralCerca * 100);
}

/**
 * Contrato (I): costo de oro de la etapa `etapa` (0 = la primera) del Horizonte en ese tamaño. Si el
 * tamaño trae su propia lista (costoOroPorEtapaHorizonte), esa manda entera; si no, la general.
 * `??` es como `x if x is not None else y` de Python. undefined = esa etapa no tiene costo en los datos.
 */
export function costoEtapaHorizonte(datos: Datos, tamano: TamanoMapa, etapa: number): number | undefined {
  const lista = datos.reglasPorTamano[tamano].costoOroPorEtapaHorizonte ?? datos.reglas.horizonte.costoOroPorEtapa;
  return lista[etapa];
}

function metaCiencia(datos: Datos, estado: Estado): number {
  return datos.reglasPorTamano[estado.tamano].etapasHorizonte;
}

/** Líder en puntos (empate: el primero en ordenJugadores) y sus puntos, con los de cada uno. */
function liderPuntos(datos: Datos, estado: Estado): { lider: IdJugador | null; maximo: number; de: Record<IdJugador, number> } {
  const de: Record<IdJugador, number> = {};
  let lider: IdJugador | null = null;
  let maximo = 0;
  for (const id of estado.ordenJugadores) {
    const p = puntos(datos, estado, id);
    de[id] = p;
    if (lider === null || p > maximo) {
      lider = id;
      maximo = p;
    }
  }
  return { lider, maximo, de };
}

/** ¿Ya ganó `jugador` por esa vía? (entonces su `cerca` es true). */
function yaGano(estado: Estado, jugador: IdJugador, via: ViaVictoriaMVP): boolean {
  return estado.victorias.some((v) => v.jugador === jugador && v.via === via);
}

function progresoDominio(datos: Datos, estado: Estado, jugador: IdJugador): ProgresoVia {
  const { controla, total } = capitalesControladas(estado, jugador);
  if (total < 2) return { fraccion: 0, detalle: 'Aún sin rivales con capital', cerca: yaGano(estado, jugador, 'dominio') };
  const u = umbralEntero(datos);
  return {
    fraccion: controla / total,
    detalle: `${controla} de ${total} capitales`,
    cerca: controla * 100 >= u * total || yaGano(estado, jugador, 'dominio'),
  };
}

function progresoCiencia(datos: Datos, estado: Estado, jugador: IdJugador): ProgresoVia {
  const etapas = etapasHorizonteDe(estado, jugador);
  const meta = metaCiencia(datos, estado);
  return {
    // Math.min: con más etapas que la meta (no pasa: la compra lo impide) la fracción no pasa de 1.
    fraccion: meta > 0 ? Math.min(1, etapas / meta) : 0,
    detalle: `${etapas} de ${meta} etapas`,
    // Contrato (I): cerca = le falta a lo sumo una etapa (1 de 2 en pequeño, 2 de 3 en mediano). No usa
    // umbralCerca: con metas de 2–3 etapas ese umbral solo se cumplía al ganar.
    cerca: (meta > 0 && etapas >= Math.max(1, meta - 1)) || yaGano(estado, jugador, 'ciencia'),
  };
}

function progresoPuntuacion(
  datos: Datos,
  estado: Estado,
  jugador: IdJugador,
  tabla: ReturnType<typeof liderPuntos>,
): ProgresoVia {
  const p = tabla.de[jugador] ?? 0;
  const q = tabla.maximo;
  const u = umbralEntero(datos);
  const esLider = tabla.lider === jugador;
  return {
    fraccion: q > 0 ? p / q : 0,
    detalle: `${p} puntos (líder: ${q})`,
    cerca: (esLider && estado.turno * 100 >= u * estado.limiteTurnos) || yaGano(estado, jugador, 'puntuacion'),
  };
}

/** Por jugador (todos los de ordenJugadores), solo las vías activas, en el orden de victoriasActivas. */
export function progresoVictorias(datos: Datos, estado: Estado): ProgresoVictorias {
  return progresoDeVias(datos, estado, estado.config.victoriasActivas);
}

function progresoDeVias(datos: Datos, estado: Estado, activas: readonly ViaVictoriaMVP[]): ProgresoVictorias {
  // Los puntos solo se calculan si Puntuación está activa (recorren todo el mapa).
  const tabla = activas.includes('puntuacion') ? liderPuntos(datos, estado) : null;
  const salida: ProgresoVictorias = {};
  for (const id of estado.ordenJugadores) {
    // Partial<Record<…>> ≈ dict con algunas de esas claves (no todas).
    const porVia: Partial<Record<ViaVictoriaMVP, ProgresoVia>> = {};
    for (const via of activas) {
      if (via === 'dominio') porVia.dominio = progresoDominio(datos, estado, id);
      else if (via === 'ciencia') porVia.ciencia = progresoCiencia(datos, estado, id);
      else porVia.puntuacion = progresoPuntuacion(datos, estado, id, tabla!);
    }
    salida[id] = porVia;
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Revisar victorias y "cerca de ganar" (después de cada acción aceptada)
// ---------------------------------------------------------------------------

/** ¿Cumple ahora la vía? Puntuación nunca aquí (solo al límite, turno.ts → terminarPartida). */
function cumple(datos: Datos, estado: Estado, jugador: IdJugador, via: ViaVictoriaMVP): boolean {
  if (via === 'dominio') {
    const { controla, total } = capitalesControladas(estado, jugador);
    if (total < 2 || controla !== total) return false;
    // Si algún otro vivo aún no tiene capital (no fundó), no se gana por dominio.
    return estado.ordenJugadores.every((id) => {
      const j = estado.jugadores[id]!;
      return id === jugador || j.eliminado || j.capitalOriginal !== null;
    });
  }
  if (via === 'ciencia') return etapasHorizonteDe(estado, jugador) >= metaCiencia(datos, estado);
  return false;
}

/**
 * Para cada jugador no eliminado (ordenJugadores) y cada vía activa que aún no tiene: si la cumple,
 * se agrega a `victorias` con evento 'victoria'. La primera decide el final ('ganada', o 'terminada'
 * con 'partida-terminada' si seguirTrasVictoria es false); las siguientes son medallas.
 */
export function revisarVictorias(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  for (const id of estado.ordenJugadores) {
    if (estado.jugadores[id]!.eliminado) continue;
    for (const via of estado.config.victoriasActivas) {
      if (estado.final.estado === 'terminada') return;
      if (yaGano(estado, id, via) || !cumple(datos, estado, id, via)) continue;
      const victoria = { jugador: id, via, turno: estado.turno };
      estado.victorias.push(victoria);
      eventos.push(evento(estado, id, null, { tipo: 'victoria', victoria: { ...victoria } }));
      if (estado.final.estado === 'en-curso') {
        if (estado.config.seguirTrasVictoria) {
          estado.final = { estado: 'ganada', ganador: id, via, turno: estado.turno };
        } else {
          // Etapa 6: pasa por terminarPartida ('ganada' → 'terminada' + 'partida-terminada', los mismos
          // eventos de antes) para que tome la foto del turno en curso si falta (fin a media ronda).
          estado.final = { estado: 'ganada', ganador: id, via, turno: estado.turno };
          terminarPartida(datos, estado, eventos);
        }
      }
      // Si ya era 'ganada': medalla (suma porVictoria en puntos), el ganador no cambia.
    }
  }
}

/** Justo después de revisarVictorias: 'cerca-de-ganar' una sola vez por jugador y vía. */
export function revisarCercaDeGanar(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  // Decisión del integrador (I, etapa 6): con ganador ('ganada') o partida 'terminada' ya no hay
  // "cerca de ganar"; así 'partida-terminada' es siempre el último hito de la crónica.
  if (estado.final.estado !== 'en-curso') return;
  // Atajo (mismo resultado): antes del 75 % de los turnos nadie está cerca por Puntuación (esa victoria
  // solo llega al límite), así que no hace falta contar los puntos de todos en cada acción.
  const puntuacionPosible = estado.turno * 100 >= umbralEntero(datos) * estado.limiteTurnos;
  const vias = estado.config.victoriasActivas.filter((v) => v !== 'puntuacion' || puntuacionPosible);
  const progreso = progresoDeVias(datos, estado, vias);
  for (const id of estado.ordenJugadores) {
    const j = estado.jugadores[id]!;
    if (j.eliminado) continue;
    for (const via of estado.config.victoriasActivas) {
      const p = progreso[id]?.[via];
      if (p === undefined || !p.cerca || j.cercaDeGanar.includes(via)) continue;
      j.cercaDeGanar.push(via);
      eventos.push(evento(estado, id, null, { tipo: 'cerca-de-ganar', quien: id, via, progreso: { ...p } }));
    }
  }
}

/**
 * (A) Si había al menos un humano y ya no queda ninguno en juego, la partida termina como al límite
 * (con la foto del turno): 'ganada' pasa a 'terminada'; si no, gana el de más puntos.
 */
export function revisarHumanosEliminados(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  if (estado.final.estado === 'terminada') return;
  const humanos = estado.ordenJugadores.filter((id) => estado.jugadores[id]!.esHumano);
  if (humanos.length === 0 || !humanos.every((id) => estado.jugadores[id]!.eliminado)) return;
  terminarPartida(datos, estado, eventos); // con la foto del turno si falta
}

// ---------------------------------------------------------------------------
// comprar-etapa-horizonte
// ---------------------------------------------------------------------------

/** Rechazos en el orden del contrato (el primero que falla da el motivo). */
export function validarComprarEtapa(datos: Datos, estado: Estado, a: AccionComprarEtapaHorizonte): string | null {
  if (!tiene(estado.ciudades, a.ciudad)) return 'Esa ciudad no existe.';
  const c = estado.ciudades[a.ciudad]!;
  if (c.dueno !== a.jugador) return 'Esa ciudad no es tuya.';
  const h = datos.reglas.horizonte;
  const j = estado.jugadores[a.jugador]!;
  if (!j.tecnologiasConocidas.includes(h.tecnologiaRequerida)) {
    return `Hace falta ${datos.tecnologias[h.tecnologiaRequerida]?.nombre ?? h.tecnologiaRequerida}.`;
  }
  if (c.especializacion !== 'academia') return 'Solo en una Academia.';
  const etapas = etapasHorizonteDe(estado, a.jugador);
  if (etapas >= metaCiencia(datos, estado)) return 'El Proyecto Horizonte ya está completo.';
  if (c.comprasEsteTurno >= datos.reglas.comprasPorCiudadPorTurno) return 'Esta ciudad ya compró este turno.';
  const costo = costoEtapaHorizonte(datos, estado.tamano, etapas);
  // Resguardo: la prueba de datos exige un costo por etapa (largo ≥ la meta mayor).
  if (costo === undefined) return 'Faltan datos: esa etapa no tiene costo.';
  if (j.oro < costo) return `Te falta oro: la etapa cuesta ${costo}.`;
  return null;
}

export function ejecutarComprarEtapa(datos: Datos, estado: EstadoJuego, a: AccionComprarEtapaHorizonte, eventos: Evento[]): void {
  const c = estado.ciudades[a.ciudad]!;
  const j = estado.jugadores[a.jugador]!;
  // Costo según las etapas que el jugador tiene ANTES de comprar (sin descuentos).
  // El `!` le asegura a TypeScript que no es undefined: validarComprarEtapa ya lo comprobó.
  const costo = costoEtapaHorizonte(datos, estado.tamano, etapasHorizonteDe(estado, a.jugador))!;
  j.oro -= costo;
  c.etapasHorizonte++;
  c.comprasEsteTurno++;
  eventos.push(
    evento(estado, a.jugador, { mundo: c.mundo, hex: c.posicion }, { tipo: 'compra', que: 'etapa-horizonte', id: c.id, costo }),
  );
}
