// comprar-unidad, comprar-edificio, comprar-mejora (docs/contratos.md → "Comprar") y
// construir-camino (formato 5, "Caminos, puertos y asentamientos").
// Límite: comprasPorCiudadPorTurno por ciudad; las mejoras solo cuentan si mejorasCuentanComoCompra (P-5).
// El camino nunca cuenta como compra.
import { tienePuerto } from '../caminos.ts';
import {
  agregarUnidad,
  casillaEn,
  casillaMut,
  ciudadEn,
  evento,
  experienciaInicial,
  movimientoMaximo,
  sirveParaBarcoNuevo,
  terrenoDe,
  unidadEn,
} from '../comun.ts';
import { hexesEnRadio, indiceDeHex } from '../hex.ts';
import { costoCompra } from '../rendimiento.ts';
import { esLugar, tiene, type Datos, type Estado } from '../util.ts';
import type {
  AccionComprarEdificio,
  AccionComprarMejora,
  AccionComprarUnidad,
  AccionConstruirCamino,
  Ciudad,
  EstadoJuego,
  Evento,
  Hex,
  IdJugador,
  SoloLectura,
} from '../types.ts';

/** Comunes a las tres compras: ciudad propia (ya revisada), oro suficiente y límite de compras. */
function revisarOroYLimite(datos: Datos, estado: Estado, jugador: IdJugador, ciudad: SoloLectura<Ciudad> | null, costo: number, cuenta: boolean): string | null {
  if (cuenta && ciudad !== null && ciudad.comprasEsteTurno >= datos.reglas.comprasPorCiudadPorTurno) {
    return `${ciudad.nombre} ya hizo su compra de este turno.`;
  }
  const oro = estado.jugadores[jugador]!.oro;
  if (oro < costo) return `No alcanza el oro: cuesta ${costo} y tienes ${oro}.`;
  return null;
}

function conoce(estado: Estado, jugador: IdJugador, tecnologia: string | undefined): boolean {
  return tecnologia === undefined || estado.jugadores[jugador]!.tecnologiasConocidas.includes(tecnologia);
}

function ciudadPropia(estado: Estado, jugador: IdJugador, id: unknown): SoloLectura<Ciudad> | string {
  if (!tiene(estado.ciudades, id)) return 'Esa ciudad no existe.';
  const c = estado.ciudades[id]!;
  if (c.dueno !== jugador) return 'Esa ciudad no es tuya.';
  return c;
}

// ---------------------------------------------------------------------------
// Unidad
// ---------------------------------------------------------------------------

/**
 * Dónde aparece la unidad comprada: el centro si está libre; si no, la primera casilla libre del
 * territorio. Un barco ('naval', formato 4): la primera casilla de agua de su territorio sin unidad,
 * en el orden de hexesEnRadio(centro, radioTerritorio).
 */
function lugarParaUnidad(datos: Datos, estado: Estado, c: SoloLectura<Ciudad>, barco: boolean): Hex | null {
  if (barco) {
    const m = estado.mundos[c.mundo]!;
    for (const h of hexesEnRadio(c.posicion, c.radioTerritorio)) {
      const cas = casillaEn(estado, c.mundo, h);
      if (cas !== null && cas.ciudadDuena === c.id && sirveParaBarcoNuevo(datos, estado, m, h)) return h;
    }
    return null;
  }
  if (unidadEn(estado, c.mundo, c.posicion) === null) return c.posicion;
  for (const h of hexesEnRadio(c.posicion, c.radioTerritorio)) {
    const cas = casillaEn(estado, c.mundo, h);
    if (cas === null || cas.ciudadDuena !== c.id) continue;
    const t = terrenoDe(datos, cas);
    if (t === null || t.esAgua || !t.transitable) continue;
    if (unidadEn(estado, c.mundo, h) === null) return h;
  }
  return null;
}

export function validarComprarUnidad(datos: Datos, estado: Estado, a: AccionComprarUnidad): string | null {
  const c = ciudadPropia(estado, a.jugador, a.ciudad);
  if (typeof c === 'string') return c;
  if (!tiene(datos.unidades, a.tipoUnidad)) return `La unidad '${String(a.tipoUnidad)}' no existe.`;
  const def = datos.unidades[a.tipoUnidad]!;
  const pueblo = estado.jugadores[a.jugador]!.pueblo;
  if (!conoce(estado, a.jugador, def.requiereTecnologia)) {
    const t = def.requiereTecnologia!;
    return `Hace falta investigar ${tiene(datos.tecnologias, t) ? datos.tecnologias[t]!.nombre : t}.`;
  }
  if (def.pueblo !== undefined && def.pueblo !== pueblo) return `${def.nombre} es una unidad de otro pueblo.`;
  for (const id of Object.keys(datos.unidades).sort()) {
    const otra = datos.unidades[id]!;
    if (otra.pueblo === pueblo && otra.reemplaza === a.tipoUnidad) return `Tu pueblo usa ${otra.nombre} en lugar de ${def.nombre}.`;
  }
  if (def.requiereRecurso !== undefined) {
    const rec = def.requiereRecurso;
    const loTiene = Object.values(estado.mundos).some((m) => m.casillas.some((cas) => cas.dueno === a.jugador && cas.recurso === rec));
    if (!loTiene) return `Hace falta ${tiene(datos.recursos, rec) ? datos.recursos[rec]!.nombre : rec} en tu territorio.`;
  }
  const costo = costoCompra(datos, estado, a.jugador, c.id, 'unidad', a.tipoUnidad)!;
  const r = revisarOroYLimite(datos, estado, a.jugador, c, costo, true);
  if (r !== null) return r;
  if (def.clase === 'naval') {
    // Formato 5: los barcos se compran solo en ciudades con puerto (la canoa inicial de Avelí no pasa por aquí).
    if (!tienePuerto(datos, c)) return 'Hace falta un puerto en esta ciudad para comprar barcos.';
    if (lugarParaUnidad(datos, estado, c, true) === null) return 'La ciudad no tiene agua libre en su territorio.';
  } else if (lugarParaUnidad(datos, estado, c, false) === null) {
    return `No hay lugar libre en ${c.nombre} para la unidad nueva.`;
  }
  return null;
}

export function ejecutarComprarUnidad(datos: Datos, estado: EstadoJuego, a: AccionComprarUnidad, eventos: Evento[]): void {
  const c = estado.ciudades[a.ciudad]!;
  const def = datos.unidades[a.tipoUnidad]!;
  const costo = costoCompra(datos, estado, a.jugador, c.id, 'unidad', a.tipoUnidad)!;
  const h = lugarParaUnidad(datos, estado, c, def.clase === 'naval')!;
  estado.jugadores[a.jugador]!.oro -= costo;
  c.comprasEsteTurno++;
  // P-4; con movimiento máximo (incluye 'movimiento-extra', formato 4).
  const mov = datos.reglas.unidadCompradaPuedeActuar ? movimientoMaximo(datos, estado, a.jugador, a.tipoUnidad) : 0;
  agregarUnidad(datos, estado, a.tipoUnidad, a.jugador, c.mundo, h, mov, experienciaInicial(datos, estado, a.jugador, c.id));
  eventos.push(evento(estado, a.jugador, { mundo: c.mundo, hex: c.posicion }, { tipo: 'compra', que: 'unidad', id: a.tipoUnidad, costo }));
}

// ---------------------------------------------------------------------------
// Edificio
// ---------------------------------------------------------------------------

export function validarComprarEdificio(datos: Datos, estado: Estado, a: AccionComprarEdificio): string | null {
  const c = ciudadPropia(estado, a.jugador, a.ciudad);
  if (typeof c === 'string') return c;
  if (!tiene(datos.edificios, a.edificio)) return `El edificio '${String(a.edificio)}' no existe.`;
  const def = datos.edificios[a.edificio]!;
  if (c.edificios.includes(a.edificio)) return `${c.nombre} ya tiene ${def.nombre}.`;
  if (!conoce(estado, a.jugador, def.requiereTecnologia)) {
    const t = def.requiereTecnologia!;
    return `Hace falta investigar ${tiene(datos.tecnologias, t) ? datos.tecnologias[t]!.nombre : t}.`;
  }
  if (def.pueblo !== undefined && def.pueblo !== estado.jugadores[a.jugador]!.pueblo) return `${def.nombre} es un edificio de otro pueblo.`;
  if (def.especializacion !== undefined && c.especializacion !== def.especializacion) {
    return `${def.nombre} solo se construye en ciudades con esa especialización.`;
  }
  if (def.nivelMinimoCiudad !== undefined && c.nivel < def.nivelMinimoCiudad) return `${def.nombre} pide una ciudad de nivel ${def.nivelMinimoCiudad}.`;
  if (def.requiereRecurso !== undefined) {
    const rec = def.requiereRecurso;
    const m = estado.mundos[c.mundo]!;
    if (!m.casillas.some((cas) => cas.ciudadDuena === c.id && cas.recurso === rec)) {
      return `Hace falta ${tiene(datos.recursos, rec) ? datos.recursos[rec]!.nombre : rec} en el territorio de ${c.nombre}.`;
    }
  }
  const costo = costoCompra(datos, estado, a.jugador, c.id, 'edificio', a.edificio)!;
  const r = revisarOroYLimite(datos, estado, a.jugador, c, costo, true);
  if (r !== null) return r;
  // Formato 5: un puerto pide agua en el territorio de la ciudad (se revisa después de lo de siempre).
  if (def.puerto === true) {
    const m = estado.mundos[c.mundo]!;
    const hayAgua = m.casillas.some((cas) => cas.ciudadDuena === c.id && terrenoDe(datos, cas)?.esAgua === true);
    if (!hayAgua) return 'Para un puerto la ciudad necesita agua en su territorio.';
  }
  return null;
}

export function ejecutarComprarEdificio(datos: Datos, estado: EstadoJuego, a: AccionComprarEdificio, eventos: Evento[]): void {
  const c = estado.ciudades[a.ciudad]!;
  const costo = costoCompra(datos, estado, a.jugador, c.id, 'edificio', a.edificio)!;
  estado.jugadores[a.jugador]!.oro -= costo;
  c.comprasEsteTurno++;
  c.edificios.push(a.edificio);
  eventos.push(evento(estado, a.jugador, { mundo: c.mundo, hex: c.posicion }, { tipo: 'compra', que: 'edificio', id: a.edificio, costo }));
}

// ---------------------------------------------------------------------------
// Mejora
// ---------------------------------------------------------------------------

export function validarComprarMejora(datos: Datos, estado: Estado, a: AccionComprarMejora): string | null {
  if (!esLugar(a.lugar)) return 'El lugar no es una casilla válida.';
  if (!tiene(datos.mejoras, a.mejora)) return `La mejora '${String(a.mejora)}' no existe.`;
  const def = datos.mejoras[a.mejora]!;
  const cas = casillaEn(estado, a.lugar.mundo, a.lugar.hex);
  if (cas === null) return 'Esa casilla está fuera del mapa.';
  if (cas.dueno !== a.jugador) return 'Esa casilla no es de tu territorio.';
  const c = cas.ciudadDuena === null ? null : estado.ciudades[cas.ciudadDuena] ?? null;
  if (c !== null && c.mundo === a.lugar.mundo && c.posicion.q === a.lugar.hex.q && c.posicion.r === a.lugar.hex.r) {
    return 'No se ponen mejoras en el centro de una ciudad.';
  }
  if (cas.mejora !== null) return 'Esa casilla ya tiene una mejora.';
  if (!def.terrenos.includes(cas.terreno)) return `${def.nombre} no se puede poner en ese terreno.`;
  if (!conoce(estado, a.jugador, def.requiereTecnologia)) {
    const t = def.requiereTecnologia!;
    return `Hace falta investigar ${tiene(datos.tecnologias, t) ? datos.tecnologias[t]!.nombre : t}.`;
  }
  const costo = costoCompra(datos, estado, a.jugador, c === null ? null : c.id, 'mejora', a.mejora)!;
  return revisarOroYLimite(datos, estado, a.jugador, c, costo, datos.reglas.mejorasCuentanComoCompra);
}

export function ejecutarComprarMejora(datos: Datos, estado: EstadoJuego, a: AccionComprarMejora, eventos: Evento[]): void {
  const cas = casillaMut(estado, a.lugar.mundo, a.lugar.hex)!;
  const ciudadId = cas.ciudadDuena;
  const costo = costoCompra(datos, estado, a.jugador, ciudadId, 'mejora', a.mejora)!;
  estado.jugadores[a.jugador]!.oro -= costo;
  if (datos.reglas.mejorasCuentanComoCompra && ciudadId !== null) estado.ciudades[ciudadId]!.comprasEsteTurno++;
  cas.mejora = a.mejora;
  eventos.push(evento(estado, a.jugador, a.lugar, { tipo: 'compra', que: 'mejora', id: a.mejora, costo }));
}

/** Para accionesValidas: índices de casillas de `jugador` en el mundo (candidatas a mejora). */
export function casillasPropias(estado: Estado, jugador: IdJugador, mundo: string): number[] {
  const m = estado.mundos[mundo]!;
  const salida: number[] = [];
  m.casillas.forEach((c, i) => {
    if (c.dueno === jugador && indiceDeHex(m, c.hex) === i) salida.push(i);
  });
  return salida;
}

// ---------------------------------------------------------------------------
// Camino (formato 5)
// ---------------------------------------------------------------------------

/** Los 7 rechazos del contrato, en su orden (el primero que falla da el motivo). */
export function validarConstruirCamino(datos: Datos, estado: Estado, a: AccionConstruirCamino): string | null {
  if (!esLugar(a.lugar)) return 'Esa casilla no está en el mapa.';
  // 1. En el mapa de ese mundo.
  const cas = casillaEn(estado, a.lugar.mundo, a.lugar.hex);
  if (cas === null) return 'Esa casilla no está en el mapa.';
  // 2. Conoce la tecnología de los caminos.
  const tec = datos.reglas.caminos.tecnologia;
  if (!conoce(estado, a.jugador, tec)) {
    return `Hace falta ${tiene(datos.tecnologias, tec) ? datos.tecnologias[tec]!.nombre : tec} para construir caminos.`;
  }
  // 3. Territorio propio.
  if (cas.dueno !== a.jugador) return 'Solo puedes construir caminos en tu territorio.';
  // 4. Tierra (un terreno que no está en los datos se trata como agua: nunca pasa con datos válidos).
  if (terrenoDe(datos, cas)?.esAgua ?? true) return 'No se construyen caminos en el agua.';
  // 5. El centro de una ciudad ya cuenta como camino.
  if (ciudadEn(estado, a.lugar.mundo, a.lugar.hex) !== null) return 'La ciudad ya cuenta como camino.';
  // 6. Sin camino todavía.
  if (cas.camino) return 'Esa casilla ya tiene camino.';
  // 7. Oro (fijo, sin descuentos).
  const costo = datos.reglas.caminos.costoOro;
  if (estado.jugadores[a.jugador]!.oro < costo) return `Te falta oro: el camino cuesta ${costo}.`;
  return null;
}

export function ejecutarConstruirCamino(datos: Datos, estado: EstadoJuego, a: AccionConstruirCamino, eventos: Evento[]): void {
  const costo = datos.reglas.caminos.costoOro;
  const cas = casillaMut(estado, a.lugar.mundo, a.lugar.hex)!;
  cas.camino = true;
  estado.jugadores[a.jugador]!.oro -= costo; // no toca comprasEsteTurno
  eventos.push(evento(estado, a.jugador, a.lugar, { tipo: 'camino-construido', costo }));
}
