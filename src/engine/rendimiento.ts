// Rendimiento de casillas y ciudades, costos de compra y vida de ciudad. Cumple `ApiRendimiento`
// de types.ts (docs/contratos.md → "Turnos y ciudades" → "Efectos" y "Rendimiento").
// Funciones puras de solo lectura: el motor las usa al cerrar el turno y la UI para las tarjetas,
// así la tarjeta muestra exactamente lo que se cobrará.
import { hexesEnRadio, igualHex, indiceDeHex } from './hex.ts';
import { idsOrdenados, redondear, tiene, type Datos, type Estado } from './util.ts';
import type {
  Casilla,
  Ciudad,
  Efecto,
  Hex,
  IdCiudad,
  IdJugador,
  Jugador,
  Rendimiento,
  RendimientoCiudad,
  RendimientoParcial,
  SoloLectura,
} from './types.ts';

type EfectoL = SoloLectura<Efecto>;

/** Orden fijo de los cuatro números (no se usa el orden de claves del objeto). */
export const RECURSOS_RENDIMIENTO: readonly (keyof Rendimiento)[] = ['comida', 'oro', 'ciencia', 'cultura'];

export function rendimientoCero(): Rendimiento {
  return { comida: 0, oro: 0, ciencia: 0, cultura: 0 };
}

/** total += parcial (lo que falta en el parcial vale 0). Modifica `total` (es una copia local). */
function sumar(total: Rendimiento, parcial: SoloLectura<RendimientoParcial> | undefined): void {
  if (parcial === undefined) return;
  for (const k of RECURSOS_RENDIMIENTO) total[k] += parcial[k] ?? 0;
}

// ---------------------------------------------------------------------------
// Efectos
// ---------------------------------------------------------------------------

export function efectosDeJugador(datos: Datos, jugador: SoloLectura<Jugador>): EfectoL[] {
  const salida: EfectoL[] = [];
  if (tiene(datos.pueblos, jugador.pueblo)) salida.push(...datos.pueblos[jugador.pueblo]!.ventaja.efectos);
  for (const t of jugador.tecnologiasConocidas) {
    if (tiene(datos.tecnologias, t)) salida.push(...(datos.tecnologias[t]!.desbloquea.efectos ?? []));
  }
  return salida;
}

export function efectosDeCiudad(datos: Datos, ciudad: SoloLectura<Ciudad>): EfectoL[] {
  const salida: EfectoL[] = [];
  for (const e of ciudad.edificios) {
    if (tiene(datos.edificios, e)) salida.push(...(datos.edificios[e]!.efectos ?? []));
  }
  if (ciudad.especializacion !== null) {
    const def = datos.especializaciones[ciudad.especializacion];
    // Los niveles se acumulan: en nivel 5 valen el de 3 y el de 5.
    if (def !== undefined) for (const n of def.niveles) if (n.nivel <= ciudad.nivel) salida.push(...n.efectos);
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Casilla
// ---------------------------------------------------------------------------

export function rendimientoCasilla(
  datos: Datos,
  casilla: SoloLectura<Casilla>,
  jugador: SoloLectura<Jugador> | null = null,
  efectosCiudad: readonly EfectoL[] = [],
): Rendimiento {
  const r = rendimientoCero();
  if (tiene(datos.terrenos, casilla.terreno)) sumar(r, datos.terrenos[casilla.terreno]!.rendimiento);
  // El recurso solo rinde con su mejora puesta (y entonces también valen los efectos de recurso).
  let recursoActivo = false;
  if (casilla.recurso !== null && tiene(datos.recursos, casilla.recurso)) {
    const rec = datos.recursos[casilla.recurso]!;
    recursoActivo = casilla.mejora !== null && casilla.mejora === rec.mejora;
    if (recursoActivo) sumar(r, rec.rendimiento);
  }
  if (casilla.mejora !== null && tiene(datos.mejoras, casilla.mejora)) sumar(r, datos.mejoras[casilla.mejora]!.rendimiento);
  if (casilla.rio) sumar(r, datos.reglas.rendimientoRio);
  const efectos = jugador === null ? efectosCiudad : [...efectosDeJugador(datos, jugador), ...efectosCiudad];
  for (const e of efectos) {
    if (e.tipo === 'rendimiento-terreno' && e.terreno === casilla.terreno) sumar(r, e.extra);
    else if (e.tipo === 'rendimiento-recurso' && recursoActivo && e.recurso === casilla.recurso) sumar(r, e.extra);
  }
  for (const k of RECURSOS_RENDIMIENTO) r[k] = Math.max(0, r[k]);
  return r;
}

// ---------------------------------------------------------------------------
// Ciudad
// ---------------------------------------------------------------------------

export function vidaMaxCiudad(datos: Datos, _ciudad: SoloLectura<Ciudad>): number {
  // En el MVP no hay efectos que suban la vida máxima; el parámetro queda para cuando los haya.
  return datos.reglas.vidaCiudadBase;
}

/** Comida que pide la ciudad para su próximo habitante. */
export function umbralCrecer(datos: Datos, poblacion: number): number {
  const c = datos.reglas.comidaParaCrecer;
  return c.base + c.porPoblacion * poblacion;
}

export function rendimientoCiudad(datos: Datos, estado: Estado, ciudad: IdCiudad): RendimientoCiudad {
  if (!tiene(estado.ciudades, ciudad)) throw new Error(`La ciudad '${String(ciudad)}' no existe.`);
  const c = estado.ciudades[ciudad]!;
  const mundo = estado.mundos[c.mundo];
  if (mundo === undefined) throw new Error(`La ciudad '${ciudad}' está en un mundo que no existe.`);
  const jugador = tiene(estado.jugadores, c.dueno) ? estado.jugadores[c.dueno]! : null;
  const efCiudad = efectosDeCiudad(datos, c);
  const efJugador = jugador === null ? [] : efectosDeJugador(datos, jugador);
  const casillaDe = (h: Hex): SoloLectura<Casilla> | null => {
    const i = indiceDeHex(mundo, h);
    return i === null ? null : mundo.casillas[i]!;
  };

  const total = rendimientoCero();
  const trabajadas: Hex[] = [{ q: c.posicion.q, r: c.posicion.r }];
  const centro = casillaDe(c.posicion);
  if (centro !== null) sumar(total, rendimientoCasilla(datos, centro, jugador, efCiudad));

  // Casillas trabajadas (P-1): mayor suma, luego mayor comida, luego la primera en hexesEnRadio(centro, 3).
  const candidatas: { hex: Hex; r: Rendimiento; suma: number; orden: number }[] = [];
  hexesEnRadio(c.posicion, 3).forEach((h, orden) => {
    if (igualHex(h, c.posicion)) return;
    const cas = casillaDe(h);
    if (cas === null || cas.ciudadDuena !== c.id) return;
    const r = rendimientoCasilla(datos, cas, jugador, efCiudad);
    candidatas.push({ hex: h, r, suma: r.comida + r.oro + r.ciencia + r.cultura, orden });
  });
  candidatas.sort((a, b) => b.suma - a.suma || b.r.comida - a.r.comida || a.orden - b.orden);
  for (const cand of candidatas.slice(0, Math.max(0, c.poblacion))) {
    sumar(total, cand.r);
    trabajadas.push(cand.hex);
  }

  sumar(total, datos.reglas.rendimientoCiudadBase);
  const porHabitante = datos.reglas.rendimientoPorHabitante;
  for (const k of RECURSOS_RENDIMIENTO) total[k] += c.poblacion * (porHabitante[k] ?? 0);
  for (const e of c.edificios) if (tiene(datos.edificios, e)) sumar(total, datos.edificios[e]!.rendimiento);
  const efectos = [...efJugador, ...efCiudad];
  for (const e of efectos) if (e.tipo === 'rendimiento-ciudad') sumar(total, e.extra);
  // Formato 5: ciudad unida a la capital (valor guardado en Ciudad.conectada), antes de los porcentajes.
  if (c.conectada) total.oro += datos.reglas.caminos.oroPorCiudadConectada;

  // Porcentajes por recurso sobre el total; luego redondear y mínimo 0.
  for (const k of RECURSOS_RENDIMIENTO) {
    let porcentaje = 0;
    for (const e of efectos) if (e.tipo === 'porcentaje-rendimiento' && e.recurso === k) porcentaje += e.porcentaje;
    total[k] = Math.max(0, redondear((total[k] * (100 + porcentaje)) / 100));
  }

  const comidaFaltante = Math.max(0, umbralCrecer(datos, c.poblacion) - c.comida);
  // Techo de a/b con enteros sin Math.ceil: floor((a + b − 1) / b). Al menos 1 turno: crece al cerrar.
  const turnosParaCrecer =
    total.comida === 0 ? null : Math.max(1, Math.floor((comidaFaltante + total.comida - 1) / total.comida));
  return { total, casillasTrabajadas: trabajadas, comidaFaltante, turnosParaCrecer };
}

export function ingresoJugador(datos: Datos, estado: Estado, jugador: IdJugador): Rendimiento {
  const suma = rendimientoCero();
  for (const id of idsOrdenados(estado.ciudades)) {
    if (estado.ciudades[id]!.dueno !== jugador) continue;
    sumar(suma, rendimientoCiudad(datos, estado, id).total);
  }
  return suma;
}

// ---------------------------------------------------------------------------
// Compras
// ---------------------------------------------------------------------------

/** Tope de la suma de descuentos 'descuento-compra' (contrato). */
const TOPE_DESCUENTO = 90;

export function costoCompra(
  datos: Datos,
  estado: Estado,
  jugador: IdJugador,
  ciudad: IdCiudad | null,
  que: 'unidad' | 'edificio' | 'mejora',
  id: string,
): number | null {
  const tabla = que === 'unidad' ? datos.unidades : que === 'edificio' ? datos.edificios : datos.mejoras;
  if (!tiene(tabla, id)) return null;
  if (!tiene(estado.jugadores, jugador)) throw new Error(`El jugador '${String(jugador)}' no existe.`);
  const efectos = [...efectosDeJugador(datos, estado.jugadores[jugador]!)];
  if (ciudad !== null) {
    if (!tiene(estado.ciudades, ciudad)) throw new Error(`La ciudad '${String(ciudad)}' no existe.`);
    efectos.push(...efectosDeCiudad(datos, estado.ciudades[ciudad]!));
  }
  let descuento = 0;
  for (const e of efectos) if (e.tipo === 'descuento-compra' && e.que === que) descuento += e.porcentaje;
  descuento = Math.min(TOPE_DESCUENTO, descuento);
  return Math.max(0, redondear((tabla[id]!.costoOro * (100 - descuento)) / 100));
}
