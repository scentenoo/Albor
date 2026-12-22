// Caminos, puertos y conexión con la capital (formato 5). Cumple `ApiCaminos` de types.ts
// (docs/contratos.md → "Caminos, puertos y asentamientos").
// Funciones puras de solo lectura: el motor las usa al moverse y al recalcular Ciudad.conectada;
// el render y la UI pueden importarlas para dibujar caminos y llenar las tarjetas.
import { igualHex, indiceDeHex, vecinos } from './hex.ts';
import { idsOrdenados, numeroDeId, tiene, type Datos, type Estado } from './util.ts';
import type { ApiCaminos, Ciudad, IdCiudad, IdJugador, IdMundo, Lugar, Mundo, SoloLectura } from './types.ts';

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

// Comprobación en tiempo de compilación: si una firma de arriba se aparta de ApiCaminos (types.ts),
// tsc avisa aquí. `satisfies` revisa sin cambiar el tipo; no exporta nada nuevo.
void ({ tieneCamino, tienePuerto, capitalDe, ciudadesConectadas } satisfies ApiCaminos);
