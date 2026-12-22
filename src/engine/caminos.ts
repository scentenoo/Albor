// Caminos, puertos, conexión con la capital (formato 5) y niveles de camino (4d). Cumple `ApiCaminos` de types.ts
// (docs/contratos.md → "Caminos, puertos y asentamientos").
// Funciones puras de solo lectura: el motor las usa al moverse y al recalcular Ciudad.conectada;
// el render y la UI pueden importarlas para dibujar caminos y llenar las tarjetas.
import { igualHex, indiceDeHex, vecinos } from './hex.ts';
import { idsOrdenados, numeroDeId, tiene, type Datos, type Estado } from './util.ts';
import type { ApiCaminos, Ciudad, IdCiudad, IdJugador, IdMundo, Lugar, Mundo, NivelCamino, SoloLectura } from './types.ts';

/**
 * Por índice de casilla del mundo: true si tiene camino (Casilla.camino o centro de una ciudad de
 * cualquier dueño). Se arma una vez para no buscar ciudades en cada paso de una búsqueda.
 */
export function mapaDeCaminos(estado: Estado, mundo: IdMundo): boolean[] {
  if (!tiene(estado.mundos, mundo)) return [];
  const m = estado.mundos[mundo]!;
  const salida = m.casillas.map((c) => c.camino === true);
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.mundo !== mundo) continue;
    const i = indiceDeHex(m, c.posicion);
    if (i !== null) salida[i] = true;
  }
  return salida;
}

/** true si la casilla tiene Casilla.camino o es el centro de una ciudad (de cualquier dueño). false fuera del mapa. */
export function tieneCamino(estado: Estado, lugar: Lugar): boolean {
  if (!tiene(estado.mundos, lugar.mundo)) return false;
  const m = estado.mundos[lugar.mundo]!;
  const i = indiceDeHex(m, lugar.hex);
  if (i === null) return false;
  if (m.casillas[i]!.camino === true) return true;
  // `Object.values` sirve aquí porque solo preguntamos "¿hay alguna?" (el orden no cambia la respuesta).
  return Object.values(estado.ciudades).some((c) => c.mundo === lugar.mundo && igualHex(c.posicion, lugar.hex));
}

/** La ciudad tiene algún edificio con DefEdificio.puerto. */
export function tienePuerto(datos: Datos, ciudad: SoloLectura<Ciudad>): boolean {
  return ciudad.edificios.some((e) => tiene(datos.edificios, e) && datos.edificios[e]!.puerto === true);
}

/**
 * Capital para la conexión: Jugador.capitalOriginal si hoy es suya; si no, su ciudad de menor id
 * numérico; null si no tiene ciudades.
 */
export function capitalDe(estado: Estado, jugador: IdJugador): IdCiudad | null {
  if (!tiene(estado.jugadores, jugador)) return null;
  const original = estado.jugadores[jugador]!.capitalOriginal;
  if (original !== null && tiene(estado.ciudades, original) && estado.ciudades[original]!.dueno === jugador) return original;
  // idsOrdenados ya ordena por número ("c2" antes que "c10").
  return idsOrdenados(estado.ciudades).find((id) => estado.ciudades[id]!.dueno === jugador) ?? null;
}

/**
 * Ciudades del jugador unidas a su capital (sin la capital), por id numérico. Búsqueda en anchura
 * (cola FIFO, ≈ collections.deque) desde el centro de la capital, por casillas del jugador con
 * camino, más un único "salto por mar" entre todas sus ciudades con puerto.
 */
export function ciudadesConectadas(datos: Datos, estado: Estado, jugador: IdJugador): IdCiudad[] {
  const capital = capitalDe(estado, jugador);
  if (capital === null) return [];
  const cap = estado.ciudades[capital]!;
  if (!tiene(estado.mundos, cap.mundo)) return [];
  const m: SoloLectura<Mundo> = estado.mundos[cap.mundo]!;
  const inicio = indiceDeHex(m, cap.posicion);
  if (inicio === null) return [];

  // Ciudades del jugador en este mundo, por índice de su centro (y por id numérico para el salto).
  const ciudadEn = new Map<number, IdCiudad>();
  const conPuerto: number[] = [];
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno !== jugador || c.mundo !== cap.mundo) continue;
    const i = indiceDeHex(m, c.posicion);
    if (i === null) continue;
    ciudadEn.set(i, id);
    if (tienePuerto(datos, c)) conPuerto.push(i);
  }
  const camino = mapaDeCaminos(estado, cap.mundo);

  const visitada = new Array<boolean>(m.casillas.length).fill(false);
  const cola: number[] = [inicio];
  visitada[inicio] = true;
  const alcanzadas: IdCiudad[] = [];
  let saltoHecho = false;
  // Cola FIFO con un puntero de lectura (más barato que `shift`, igual resultado).
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k]!;
    const ciudad = ciudadEn.get(i);
    if (ciudad !== undefined) {
      alcanzadas.push(ciudad);
      if (!saltoHecho && tienePuerto(datos, estado.ciudades[ciudad]!)) {
        saltoHecho = true;
        for (const p of conPuerto) {
          if (visitada[p]) continue;
          visitada[p] = true;
          cola.push(p);
        }
      }
    }
    for (const h of vecinos(m.casillas[i]!.hex)) {
      const j = indiceDeHex(m, h);
      if (j === null || visitada[j]) continue;
      const cas = m.casillas[j]!;
      if (cas.dueno !== jugador || !camino[j]) continue;
      visitada[j] = true;
      cola.push(j);
    }
  }
  return alcanzadas.filter((id) => id !== capital).sort((a, b) => numeroDeId(a) - numeroDeId(b));
}

/**
 * Etapa 4d. Posición en reglas.caminos.niveles del nivel más alto que da el jugador `d` (dueño de la
 * casilla): el ÚLTIMO de la lista cuya tecnología es null o conocida por él. Sin dueño (null) o
 * dueño que ya no existe → 0 (el primero, 'tierra'). Se devuelve la posición (no el nombre) porque
 * "el menor de dos niveles" se decide comparando posiciones.
 */
function posicionNivelDe(datos: Datos, estado: Estado, d: IdJugador | null): number {
  if (d === null || !tiene(estado.jugadores, d)) return 0;
  const conocidas = estado.jugadores[d]!.tecnologiasConocidas;
  const niveles = datos.reglas.caminos.niveles;
  let pos = 0;
  niveles.forEach((n, i) => {
    if (n.tecnologia === null || conocidas.includes(n.tecnologia)) pos = i;
  });
  return pos;
}

/**
 * Etapa 4d. Por índice de casilla del mundo: la posición del nivel de su camino en
 * reglas.caminos.niveles, o null si no tiene camino. Como mapaDeCaminos, se arma una vez por
 * búsqueda; el nivel de cada dueño se calcula una sola vez (Map ≈ dict de Python).
 */
export function mapaDeNiveles(datos: Datos, estado: Estado, mundo: IdMundo): (number | null)[] {
  if (!tiene(estado.mundos, mundo)) return [];
  const m = estado.mundos[mundo]!;
  const camino = mapaDeCaminos(estado, mundo);
  const porDueno = new Map<IdJugador | null, number>();
  return m.casillas.map((cas, i) => {
    if (!camino[i]) return null;
    let pos = porDueno.get(cas.dueno);
    if (pos === undefined) {
      pos = posicionNivelDe(datos, estado, cas.dueno);
      porDueno.set(cas.dueno, pos);
    }
    return pos;
  });
}

/**
 * Etapa 4d. Nivel del camino de una casilla (docs/contratos.md → "Nivel de una casilla"):
 * null si no tieneCamino o está fuera del mapa; si no, el que dan las tecnologías de Casilla.dueno
 * (manda el dueño de la casilla, no el de la unidad). Un tramo usa el menor de sus dos casillas.
 */
export function nivelCamino(datos: Datos, estado: Estado, lugar: Lugar): NivelCamino | null {
  if (!tieneCamino(estado, lugar)) return null;
  const m = estado.mundos[lugar.mundo]!;
  const cas = m.casillas[indiceDeHex(m, lugar.hex)!]!;
  const def = datos.reglas.caminos.niveles[posicionNivelDe(datos, estado, cas.dueno)];
  // Con datos válidos siempre hay nivel; si la lista viniera vacía, se trata como camino de tierra.
  return def?.nivel ?? 'tierra';
}

// Comprobación en tiempo de compilación: si una firma de arriba se aparta de ApiCaminos (types.ts),
// tsc avisa aquí. `satisfies` revisa sin cambiar el tipo; no exporta nada nuevo.
void ({ tieneCamino, tienePuerto, capitalDe, ciudadesConectadas, nivelCamino } satisfies ApiCaminos);
