// Combate determinista (docs/contratos.md → "Combate"). `calcularCombate` es LA función: la usan
// preverCombate (para la UI y la IA) y la acción 'atacar'. Lo previsto es exactamente lo que pasa.
import { casillaEn, casillaMut, ciudadEn, crearCiudad, enGuerra, evento, rangoDeExperiencia, terrenoDe, unidadEn } from './comun.ts';
import { distancia, igualHex } from './hex.ts';
import { nivelNiebla } from './niebla.ts';
import { efectosDeCiudad, efectosDeJugador, vidaMaxCiudad } from './rendimiento.ts';
import { copiaHex, redondear, tiene, type Datos, type Estado } from './util.ts';
import type {
  Ciudad,
  ClaseUnidad,
  EstadoJuego,
  Evento,
  Hex,
  IdJugador,
  IdUnidad,
  PrevisionCombate,
  PrevisionCombatePosible,
  SoloLectura,
  Unidad,
} from './types.ts';

function no(motivo: string): PrevisionCombate {
  return { posible: false, motivo };
}

/** Puntos de 'fuerza-unidades' del dueño que calzan con la clase (o para todas si el efecto no dice clase). */
function extraFuerza(datos: Datos, estado: Estado, dueno: IdJugador, clase: ClaseUnidad): number {
  if (!tiene(estado.jugadores, dueno)) return 0;
  let extra = 0;
  for (const e of efectosDeJugador(datos, estado.jugadores[dueno]!)) {
    if (e.tipo === 'fuerza-unidades' && (e.clase === undefined || e.clase === clase)) extra += e.extra;
  }
  return extra;
}

/** Factor de heridas (P-6): 1 − penalizacion × (1 − vida / vidaMax). */
function factorHeridas(datos: Datos, vida: number, vidaMax: number): number {
  return 1 - datos.reglas.combate.penalizacionHeridas * (1 - vida / vidaMax);
}

/** Defensa del terreno de la casilla, como multiplicador (100 + defensa) / 100. */
function factorTerreno(datos: Datos, estado: Estado, mundo: string, h: Hex): number {
  const cas = casillaEn(estado, mundo, h);
  const t = cas === null ? null : terrenoDe(datos, cas);
  return (100 + (t?.defensa ?? 0)) / 100;
}

function fuerzaUnidad(datos: Datos, estado: Estado, u: SoloLectura<Unidad>, atacaADistancia: boolean, defiende: boolean): number {
  const def = datos.unidades[u.tipo]!;
  const base = (atacaADistancia ? (def.fuerzaDistancia ?? 0) : def.fuerza) + extraFuerza(datos, estado, u.dueno, def.clase);
  let f = (base * (100 + datos.reglas.combate.bonoPorRango * u.rango)) / 100;
  f *= factorHeridas(datos, u.vida, datos.reglas.vidaUnidad);
  if (defiende) {
    // (100 + defensa del terreno + Σ 'defensa-terreno' del dueño en ese terreno) / 100: UNA multiplicación.
    const cas = casillaEn(estado, u.mundo, u.posicion);
    const t = cas === null ? null : terrenoDe(datos, cas);
    let pct = t?.defensa ?? 0;
    if (cas !== null && tiene(estado.jugadores, u.dueno)) {
      for (const e of efectosDeJugador(datos, estado.jugadores[u.dueno]!)) {
        if (e.tipo === 'defensa-terreno' && e.terrenos.includes(cas.terreno)) pct += e.porcentaje;
      }
    }
    f *= (100 + pct) / 100;
  }
  return f;
}

function fuerzaCiudad(datos: Datos, estado: Estado, c: SoloLectura<Ciudad>): number {
  const cb = datos.reglas.combate;
  let extra = 0;
  const efectos = [...efectosDeCiudad(datos, c), ...(tiene(estado.jugadores, c.dueno) ? efectosDeJugador(datos, estado.jugadores[c.dueno]!) : [])];
  for (const e of efectos) if (e.tipo === 'defensa-ciudad') extra += e.extra;
  const base = cb.fuerzaCiudadBase + cb.fuerzaCiudadPorPoblacion * c.poblacion + extra;
  return base * factorTerreno(datos, estado, c.mundo, c.posicion) * factorHeridas(datos, c.vida, vidaMaxCiudad(datos, c));
}

/**
 * Prevé el ataque de `atacanteId` contra la casilla `objetivo`. No cambia nada.
 * La misma cuenta se aplica después en `atacar` (ver ejecutarAtaque).
 */
export function calcularCombate(datos: Datos, estado: Estado, atacanteId: IdUnidad, objetivo: Hex): PrevisionCombate {
  if (estado.final.estado === 'terminada') return no('La partida terminó.');
  if (!tiene(estado.unidades, atacanteId)) return no('Esa unidad no existe.');
  const a = estado.unidades[atacanteId]!;
  if (a.dueno !== estado.jugadorActivo) return no('Esa unidad no es del jugador que tiene el turno.');
  if (!tiene(datos.unidades, a.tipo)) return no(`El tipo de unidad '${a.tipo}' no existe en los datos.`);
  const defA = datos.unidades[a.tipo]!;
  const barco = defA.clase === 'naval';
  if (!(defA.fuerza > 0)) return no('Esta unidad no puede atacar.');
  if (a.haActuado) return no('Esta unidad ya actuó este turno.');
  if (a.movimientosRestantes <= 0) return no('A esta unidad no le queda movimiento.');
  const casObj = casillaEn(estado, a.mundo, objetivo);
  if (casObj === null) return no('Esa casilla está fuera del mapa.');
  if (nivelNiebla(estado, a.dueno, { mundo: a.mundo, hex: objetivo }) !== 2) return no('No ves esa casilla.');

  // A distancia: clase 'distancia', o un barco con fuerzaDistancia y alcance (formato 4, "Barcos").
  const conDisparo = defA.fuerzaDistancia !== undefined && defA.alcance !== undefined;
  const aDistancia = (defA.clase === 'distancia' || barco) && conDisparo;
  const dist = distancia(a.posicion, objetivo);
  const objetivoEnAgua = terrenoDe(datos, casObj)?.esAgua ?? true;
  if (aDistancia) {
    if (dist < 1 || dist > defA.alcance!) return no(`El objetivo debe estar a distancia 1 a ${defA.alcance!}.`);
  } else {
    if (dist !== 1) return no('Para atacar cuerpo a cuerpo el objetivo debe estar al lado.');
    if (barco) {
      // Barco cuerpo a cuerpo: solo contra otro barco en el agua.
      if (!objetivoEnAgua) return no('Un barco solo ataca cuerpo a cuerpo a otro barco en el agua.');
    } else if (objetivoEnAgua) {
      return no('Una unidad de tierra no ataca al agua.');
    }
  }

  // ¿Qué hay en la casilla? Si hay unidad y ciudad, defiende la unidad.
  const uD = unidadEn(estado, a.mundo, objetivo);
  const cD = ciudadEn(estado, a.mundo, objetivo);
  const asent = casObj.asentamiento;
  let objetivoP: PrevisionCombatePosible['objetivo'];
  let fD: number;
  let vidaD: number;
  let defensorSinFuerza = false;
  let esPlaza = false; // ciudad o asentamiento (lo que se captura)
  if (uD !== null) {
    if (uD.dueno === a.dueno) return no('No puedes atacar a tus propias unidades.');
    if (!enGuerra(estado, a.dueno, uD.dueno)) return no('Solo puedes atacar a jugadores con los que estás en guerra.');
    if (!tiene(datos.unidades, uD.tipo)) return no(`El tipo de unidad '${uD.tipo}' no existe en los datos.`);
    // Resguardo: en el agua solo hay barcos, pero la regla es "barco contra barco".
    if (barco && !aDistancia && datos.unidades[uD.tipo]!.clase !== 'naval') {
      return no('Un barco solo ataca cuerpo a cuerpo a otro barco en el agua.');
    }
    objetivoP = { clase: 'unidad', unidad: uD.id };
    fD = fuerzaUnidad(datos, estado, uD, false, true);
    vidaD = uD.vida;
    defensorSinFuerza = !(datos.unidades[uD.tipo]!.fuerza > 0);
  } else if (cD !== null) {
    if (cD.dueno === a.dueno) return no('Esa ciudad es tuya.');
    if (!enGuerra(estado, a.dueno, cD.dueno)) return no('Solo puedes atacar a jugadores con los que estás en guerra.');
    objetivoP = { clase: 'ciudad', ciudad: cD.id };
    fD = fuerzaCiudad(datos, estado, cD);
    vidaD = cD.vida;
    esPlaza = true;
  } else if (asent !== null) {
    const cb = datos.reglas.combate;
    objetivoP = { clase: 'asentamiento', asentamiento: asent.id };
    fD =
      cb.fuerzaAsentamiento *
      factorTerreno(datos, estado, a.mundo, objetivo) *
      factorHeridas(datos, asent.vida, datos.reglas.vidaAsentamiento);
    vidaD = asent.vida;
    esPlaza = true;
  } else {
    return no('No hay nada que atacar en esa casilla.');
  }

  const fA = fuerzaUnidad(datos, estado, a, aDistancia, false);
  const cb = datos.reglas.combate;
  let danoHecho: number;
  let danoRecibido: number;
  if (defensorSinFuerza) {
    // Resguardo del contrato (no hay unidades de fuerza 0 en los datos del MVP).
    danoHecho = vidaD;
    danoRecibido = 0;
  } else {
    const d = fA - fD;
    // Factor sin Math.pow/exp: 25 puntos más (con escala 25) = doble de daño hecho, mitad del recibido.
    const factor = d >= 0 ? (cb.escala + d) / cb.escala : cb.escala / (cb.escala - d);
    danoHecho = Math.min(vidaD, Math.max(1, redondear(cb.danoBase * factor)));
    danoRecibido = aDistancia ? 0 : Math.min(a.vida, Math.max(1, redondear(cb.danoBase / factor)));
  }
  // Los dos a 0: el atacante queda con 1 (P-15).
  if (danoRecibido === a.vida && danoHecho === vidaD) danoRecibido = a.vida - 1;
  // A distancia no captura (P-8): la plaza queda al menos en 1.
  if (aDistancia && esPlaza) {
    if (vidaD <= 1) return no('A distancia no se puede bajar más esta plaza: hace falta atacar cuerpo a cuerpo.');
    danoHecho = Math.min(danoHecho, vidaD - 1);
  }

  const vidaFinalAtacante = a.vida - danoRecibido;
  const vidaFinalDefensor = vidaD - danoHecho;
  const muereDefensor = vidaFinalDefensor <= 0;
  // Avanza si gana cuerpo a cuerpo y la casilla queda sin unidad: casilla vacía, ciudad o asentamiento
  // en 0. Si cae una unidad dentro de una ciudad (vida > 0), no avanza.
  const atacanteAvanza = muereDefensor && !aDistancia && (uD === null || cD === null);
  return {
    posible: true,
    objetivo: objetivoP,
    fuerzaAtacante: redondear(fA * 10) / 10,
    fuerzaDefensor: redondear(fD * 10) / 10,
    danoHecho,
    danoRecibido,
    vidaFinalAtacante,
    vidaFinalDefensor,
    muereAtacante: vidaFinalAtacante <= 0,
    muereDefensor,
    aDistancia,
    atacanteAvanza,
  };
}

/** Suma experiencia y sube de rango (evento por cada rango nuevo). Modifica la copia. */
function ganarExperiencia(datos: Datos, estado: EstadoJuego, u: Unidad, cuanto: number, eventos: Evento[]): void {
  u.experiencia += cuanto;
  const nuevo = rangoDeExperiencia(datos, u.experiencia, u.rango);
  while (u.rango < nuevo) {
    u.rango++;
    eventos.push(evento(estado, u.dueno, { mundo: u.mundo, hex: u.posicion }, { tipo: 'unidad-subio-rango', unidad: u.id, rango: u.rango }));
  }
}

function destruir(estado: EstadoJuego, u: Unidad, eventos: Evento[]): void {
  eventos.push(evento(estado, u.dueno, { mundo: u.mundo, hex: u.posicion }, { tipo: 'unidad-destruida', unidad: u.id, tipoUnidad: u.tipo, dueno: u.dueno }));
  delete estado.unidades[u.id]; // `delete` ≈ `del d[clave]` en Python
}

/**
 * Aplica el ataque sobre la copia. Usa calcularCombate sobre el MISMO estado (antes de cambiar nada),
 * así el resultado es idéntico a lo previsto. Devuelve el motivo si no es posible.
 */
export function ejecutarAtaque(datos: Datos, estado: EstadoJuego, atacanteId: IdUnidad, objetivo: Hex, eventos: Evento[]): string | null {
  const p = calcularCombate(datos, estado, atacanteId, objetivo);
  if (!p.posible) return p.motivo;
  const a = estado.unidades[atacanteId]!;
  const mundo = a.mundo;
  const donde = { mundo, hex: objetivo };
  eventos.push(evento(estado, a.dueno, donde, { tipo: 'combate', atacante: a.id, prevision: structuredClone(p) }));

  a.haActuado = true;
  a.movimientosRestantes = 0;
  a.vida = p.vidaFinalAtacante;
  const cb = datos.reglas.combate;

  if (p.objetivo.clase === 'unidad') {
    const d = estado.unidades[p.objetivo.unidad]!;
    d.vida = p.vidaFinalDefensor;
    if (p.muereDefensor) destruir(estado, d, eventos);
    else ganarExperiencia(datos, estado, d, cb.experienciaDefender, eventos);
  } else if (p.objetivo.clase === 'ciudad') {
    const c = estado.ciudades[p.objetivo.ciudad]!;
    c.vida = p.vidaFinalDefensor;
    if (p.muereDefensor && p.atacanteAvanza) {
      // Captura: cambia de dueño con todas sus casillas.
      const anterior = c.dueno;
      c.dueno = a.dueno;
      for (const m of Object.values(estado.mundos)) {
        for (const cas of m.casillas) if (cas.ciudadDuena === c.id) cas.dueno = a.dueno;
      }
      c.vida = redondear(vidaMaxCiudad(datos, c) * cb.fraccionVidaTrasCaptura);
      eventos.push(evento(estado, a.dueno, donde, { tipo: 'ciudad-capturada', ciudad: c.id, deJugador: anterior }));
    }
  } else {
    const cas = casillaMut(estado, mundo, objetivo)!;
    const asent = cas.asentamiento!;
    asent.vida = p.vidaFinalDefensor;
    if (p.muereDefensor && p.atacanteAvanza) {
      // Asentamiento vencido → ciudad del atacante, con su población (P-9).
      const ciudad = crearCiudad(datos, estado, a.dueno, mundo, objetivo, {
        fundador: null,
        nombre: asent.nombre,
        poblacion: asent.poblacion,
        fraccionVida: cb.fraccionVidaTrasCaptura,
      });
      eventos.push(evento(estado, a.dueno, donde, { tipo: 'asentamiento-sumado', asentamiento: asent.id, ciudad: ciudad.id }));
    }
  }

  if (p.muereAtacante) {
    destruir(estado, a, eventos);
  } else {
    // Primero avanza y luego gana experiencia: así el evento unidad-subio-rango lleva la casilla final.
    if (p.atacanteAvanza && !igualHex(a.posicion, objetivo)) a.posicion = copiaHex(objetivo);
    ganarExperiencia(datos, estado, a, cb.experienciaAtacar, eventos);
  }
  return null;
}
