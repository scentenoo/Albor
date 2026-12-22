// mover-unidad, vestigios y tomar asentamientos (docs/contratos.md → "Moverse", "Vestigios" y
// "Caminos, puertos y asentamientos").
import { mapaDeCaminos, mapaDeNiveles } from '../caminos.ts';
import { agregarUnidad, casillaMut, crearCiudad, evento, experienciaInicial, sirveParaUnidadNueva, terrenoDe } from '../comun.ts';
import { hexesEnRadio, igualHex, indiceDeHex, vecinos } from '../hex.ts';
import { efectosDeJugador } from '../rendimiento.ts';
import { copiaHex, esHex, idsOrdenados, tiene, type Datos, type Estado } from '../util.ts';
import type { AccionMoverUnidad, EstadoJuego, Evento, Hex, IdJugador, SoloLectura, Unidad } from '../types.ts';

/** 12 fracciones = 1 punto de movimiento (constante del contrato, no dato: mcm de 2, 3 y 4). */
export const FRACCIONES_POR_PUNTO = 12;

/**
 * Resultado de la búsqueda: por índice de casilla, el mayor movimiento restante con que se llega
 * (null = no se llega). Etapa 4d: `restante` va en FRACCIONES de punto (FRACCIONES_POR_PUNTO = 12
 * fracciones = un punto de movimiento); al terminar el movimiento la unidad queda con
 * floor(fracciones / 12) y lo suelto se pierde (no se guarda en el estado).
 */
export interface Alcance {
  restante: (number | null)[];
  /** Índice de la casilla anterior en el camino (null en la de salida o donde no se llega). */
  padre: (number | null)[];
  /** Casillas donde hay una unidad propia (se pasa, pero no se termina ahí). */
  propia: boolean[];
}

/**
 * Búsqueda determinista del contrato: se expande primero la casilla con MÁS restante (empate: menor
 * índice); vecinas en el orden de `vecinos`; si dos caminos llegan con el mismo restante, queda el
 * primero hallado. Siempre se puede dar el paso si queda algo (nuevo = max(0, restante − costo), P-15).
 * Etapa 4d, todo en 12 avos de punto (enteros). Paso de A a B con c = costo de entrar a B:
 * - por camino (A y B de tierra con camino): nivel del tramo = el MENOR de los dos niveles; cuesta
 *   fracciones × c si su costo es 'terreno' (tierra 6 = la mitad, piedra 4 = un tercio) o
 *   fracciones fijas si es 'fijo' (tren 3 = un cuarto de punto, sin importar el terreno);
 * - si no: 12 × (c + extra), con extra = extraRio al entrar a un río desde fuera sin puente.
 * Con solo caminos de tierra da lo mismo que los medios puntos de la 4c (todo × 6).
 * Barcos: 12 × c (el agua no tiene camino ni río).
 * Un asentamiento libre se alcanza solo como destino (no se sigue desde él).
 */
export function calcularAlcance(datos: Datos, estado: Estado, u: SoloLectura<Unidad>): Alcance {
  const m = estado.mundos[u.mundo]!;
  const n = m.casillas.length;
  // Qué hay en cada casilla (para no recorrer todas las unidades en cada paso).
  const unidadDe = new Array<IdJugador | null>(n).fill(null);
  const ciudadDe = new Array<IdJugador | null>(n).fill(null);
  for (const id of idsOrdenados(estado.unidades)) {
    const o = estado.unidades[id]!;
    if (o.mundo !== u.mundo || o.id === u.id) continue;
    const i = indiceDeHex(m, o.posicion);
    if (i !== null) unidadDe[i] = o.dueno;
  }
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.mundo !== u.mundo) continue;
    const i = indiceDeHex(m, c.posicion);
    if (i !== null) ciudadDe[i] = c.dueno;
  }
  const naval = tiene(datos.unidades, u.tipo) && datos.unidades[u.tipo]!.clase === 'naval';
  // 'movimiento-terreno' (formato 4, solo unidades de tierra): entrar a esos terrenos cuesta
  // min(costoMovimiento, costo); con varios efectos, el menor. Se arma una vez por búsqueda.
  const costoEfecto: Record<string, number> = {};
  if (!naval && tiene(estado.jugadores, u.dueno)) {
    for (const e of efectosDeJugador(datos, estado.jugadores[u.dueno]!)) {
      if (e.tipo !== 'movimiento-terreno') continue;
      for (const t of e.terrenos) costoEfecto[t] = Math.min(costoEfecto[t] ?? Infinity, e.costo);
    }
  }
  const costoEntrar = (terreno: string, base: number): number =>
    Object.hasOwn(costoEfecto, terreno) ? Math.min(base, costoEfecto[terreno]!) : base;
  // Caminos (Casilla.camino o centro de ciudad, de cualquier dueño) y su nivel, por índice.
  // nivel[i] = posición en reglas.caminos.niveles (la pone el dueño de la casilla), o null sin camino.
  const camino = mapaDeCaminos(estado, u.mundo);
  const nivel = mapaDeNiveles(datos, estado, u.mundo);
  const niveles = datos.reglas.caminos.niveles;
  const extraRio = datos.reglas.movimiento.extraRio;
  const esTierra = (i: number): boolean => {
    const t = terrenoDe(datos, m.casillas[i]!);
    return t !== null && !t.esAgua;
  };

  const restante = new Array<number | null>(n).fill(null);
  const padre = new Array<number | null>(n).fill(null);
  const cerrada = new Array<boolean>(n).fill(false);
  const propia = unidadDe.map((d) => d === u.dueno);
  const inicio = indiceDeHex(m, u.posicion);
  if (inicio === null) return { restante, padre, propia };
  restante[inicio] = FRACCIONES_POR_PUNTO * u.movimientosRestantes; // en 12 avos de punto
  // Casillas alcanzadas que falta expandir (sin repetir). Es corta: basta recorrerla entera.
  const abiertas: number[] = [inicio];

  while (abiertas.length > 0) {
    // Elegir la abierta con más restante (empate: menor índice).
    let k = 0;
    for (let x = 1; x < abiertas.length; x++) {
      const i = abiertas[x]!;
      const b = abiertas[k]!;
      if (restante[i]! > restante[b]! || (restante[i] === restante[b] && i < b)) k = x;
    }
    const mejor = abiertas[k]!;
    abiertas.splice(k, 1); // ≈ lista.pop(k) en Python
    cerrada[mejor] = true;
    const r = restante[mejor]!;
    if (r <= 0) continue;
    // Al asentamiento se llega para tomarlo: no se pasa por encima (salvo que sea la salida).
    if (mejor !== inicio && m.casillas[mejor]!.asentamiento !== null) continue;
    const casA = m.casillas[mejor]!;
    const tierraA = esTierra(mejor);
    for (const h of vecinos(casA.hex)) {
      const j = indiceDeHex(m, h);
      if (j === null || cerrada[j]) continue;
      const cas = m.casillas[j]!;
      const t = terrenoDe(datos, cas);
      if (t === null || !t.transitable) continue;
      if (naval ? !t.esAgua : t.esAgua) continue;
      const otroU = unidadDe[j];
      if (otroU !== null && otroU !== undefined && otroU !== u.dueno) continue;
      const otraC = ciudadDe[j];
      if (otraC !== null && otraC !== undefined && otraC !== u.dueno) continue;
      const c = costoEntrar(cas.terreno, t.costoMovimiento);
      let costo: number;
      const def = tierraA && !t.esAgua && camino[mejor] && camino[j] ? niveles[Math.min(nivel[mejor] ?? 0, nivel[j] ?? 0)] : undefined;
      if (def !== undefined) {
        // Por camino, con el menor nivel del tramo (los rieles solo existen si las dos tienen tren).
        // Sin extra de río: el camino en la casilla del río es un puente.
        costo = def.costo.tipo === 'terreno' ? def.costo.fracciones * c : def.costo.fracciones;
      } else {
        // Cruzar un río: entrar a él desde una casilla sin río, salvo que tenga camino (puente).
        const extra = cas.rio && !casA.rio && !camino[j] ? extraRio : 0;
        costo = FRACCIONES_POR_PUNTO * (c + extra);
      }
      const nuevo = Math.max(0, r - costo);
      const previo = restante[j];
      if (previo === null || previo === undefined || nuevo > previo) {
        if (previo === null || previo === undefined) abiertas.push(j);
        restante[j] = nuevo;
        padre[j] = mejor;
      }
    }
  }
  return { restante, padre, propia };
}

/** Índices de casillas donde puede terminar el movimiento este turno (orden de índice). */
export function destinosPosibles(datos: Datos, estado: Estado, u: SoloLectura<Unidad>): number[] {
  return destinosDeAlcance(estado, u, calcularAlcance(datos, estado, u));
}

/** Lo mismo que destinosPosibles, pero con un alcance ya calculado (accionesValidas: una búsqueda por unidad). */
export function destinosDeAlcance(estado: Estado, u: SoloLectura<Unidad>, al: Alcance): number[] {
  const inicio = indiceDeHex(estado.mundos[u.mundo]!, u.posicion);
  const salida: number[] = [];
  al.restante.forEach((r, i) => {
    if (r !== null && i !== inicio && !al.propia[i]) salida.push(i);
  });
  return salida;
}

/**
 * `alcance` (opcional): la búsqueda ya hecha para ESTA unidad en ESTE estado. accionesValidas la pasa
 * para no repetir calcularAlcance por cada destino; el resultado es el mismo que sin ella.
 * (El `?` es como un parámetro con valor por defecto None en Python.)
 */
export function validarMover(datos: Datos, estado: Estado, a: AccionMoverUnidad, alcance?: Alcance): string | null {
  if (!tiene(estado.unidades, a.unidad)) return 'Esa unidad no existe.';
  const u = estado.unidades[a.unidad]!;
  if (u.dueno !== a.jugador) return 'Esa unidad no es tuya.';
  if (!esHex(a.destino)) return 'El destino no es una casilla válida.';
  if (u.haActuado) return 'Esta unidad ya actuó este turno.';
  if (u.movimientosRestantes <= 0) return 'A esta unidad no le queda movimiento este turno.';
  const m = estado.mundos[u.mundo]!;
  const j = indiceDeHex(m, a.destino);
  if (j === null) return 'Ese destino está fuera del mapa.';
  if (igualHex(a.destino, u.posicion)) return 'La unidad ya está en esa casilla.';
  const al = alcance ?? calcularAlcance(datos, estado, u); // ?? = "si es undefined, usa lo de la derecha"
  if (al.restante[j] === null) return 'No llega a esa casilla este turno.';
  if (al.propia[j]) return 'Ya hay una unidad tuya en esa casilla (una unidad por casilla).';
  return null;
}

/** Texto del premio para el evento. */
function textoPremio(datos: Datos, tipoUnidad: string | null, oro: number, ciencia: number, clase: 'oro' | 'ciencia' | 'unidad'): string {
  if (clase === 'ciencia') return `+${ciencia} de ciencia`;
  if (clase === 'unidad' && tipoUnidad !== null) {
    const nombre = datos.unidades[tipoUnidad]!.nombre.toLowerCase();
    return `Un ${nombre} se une`;
  }
  return `+${oro} de oro`;
}

/** Recoge el vestigio de la casilla (si hay). La unidad ya está puesta en su destino final. */
function recogerVestigio(datos: Datos, estado: EstadoJuego, u: Unidad, h: Hex, eventos: Evento[]): void {
  const cas = casillaMut(estado, u.mundo, h);
  if (cas === null || cas.vestigio === null) return;
  const vestigio = cas.vestigio;
  cas.vestigio = null;
  const jugador = estado.jugadores[u.dueno]!;
  const premios = datos.reglas.premiosVestigio;
  let clase = vestigio.tipo;
  let tipoUnidad: string | null = null;
  if (clase === 'unidad') {
    const m = estado.mundos[u.mundo]!;
    const lugarNuevo = tiene(datos.unidades, premios.unidad)
      ? hexesEnRadio(h, 2).find((x) => sirveParaUnidadNueva(datos, estado, m, x, u.dueno))
      : undefined;
    if (lugarNuevo === undefined) {
      clase = 'oro'; // sin lugar o sin el tipo en los datos → premio de oro
    } else {
      tipoUnidad = premios.unidad;
      agregarUnidad(datos, estado, premios.unidad, u.dueno, u.mundo, lugarNuevo, 0, experienciaInicial(datos, estado, u.dueno, null));
    }
  }
  if (clase === 'oro') jugador.oro += premios.oro;
  if (clase === 'ciencia') jugador.progresoInvestigacion += premios.ciencia;
  eventos.push(
    evento(estado, u.dueno, { mundo: u.mundo, hex: h }, {
      tipo: 'vestigio-encontrado',
      vestigio: { tipo: vestigio.tipo },
      premio: textoPremio(datos, tipoUnidad, premios.oro, premios.ciencia, clase),
    }),
  );
}

export function ejecutarMover(datos: Datos, estado: EstadoJuego, a: AccionMoverUnidad, eventos: Evento[]): void {
  const u = estado.unidades[a.unidad]!;
  const m = estado.mundos[u.mundo]!;
  const al = calcularAlcance(datos, estado, u);
  const destino = indiceDeHex(m, a.destino)!;
  // Camino hacia atrás desde el destino (sin la casilla de salida).
  const camino: Hex[] = [];
  for (let i: number | null = destino; i !== null && al.padre[i] !== null; i = al.padre[i]!) camino.unshift(copiaHex(m.casillas[i]!.hex));
  const enAsentamiento = m.casillas[destino]!.asentamiento !== null;
  // Fracciones → puntos: lo suelto se pierde. Al tomar un asentamiento queda en 0.
  u.movimientosRestantes = enAsentamiento ? 0 : Math.floor(al.restante[destino]! / FRACCIONES_POR_PUNTO);
  // La unidad queda en su destino ANTES de repartir premios (así un explorador del vestigio no cae encima).
  u.posicion = copiaHex(a.destino);
  eventos.push(evento(estado, u.dueno, { mundo: u.mundo, hex: a.destino }, { tipo: 'unidad-movida', unidad: u.id, camino: camino.map(copiaHex) }));
  for (const h of camino) recogerVestigio(datos, estado, u, h, eventos);
  if (enAsentamiento) tomarAsentamiento(datos, estado, u, eventos);
}

/**
 * La unidad entró a un asentamiento libre: se vuelve ciudad de su dueño (como fundar, pero con el
 * nombre y la población del asentamiento), con vida completa; si el jugador no tenía capital, lo es.
 * crearCiudad pone conectada = false, quita el asentamiento y toma el territorio de radio 1.
 */
function tomarAsentamiento(datos: Datos, estado: EstadoJuego, u: Unidad, eventos: Evento[]): void {
  const cas = casillaMut(estado, u.mundo, u.posicion)!;
  const asent = cas.asentamiento!;
  const ciudad = crearCiudad(datos, estado, u.dueno, u.mundo, u.posicion, {
    fundador: null,
    nombre: asent.nombre,
    poblacion: asent.poblacion,
    fraccionVida: 1,
  });
  eventos.push(
    evento(estado, u.dueno, { mundo: u.mundo, hex: u.posicion }, { tipo: 'asentamiento-sumado', asentamiento: asent.id, ciudad: ciudad.id }),
  );
}
