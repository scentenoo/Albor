// Revisores que comparan el estado con lo que dice docs/contratos.md ("Turnos y ciudades").
// Cada uno devuelve una lista de problemas en texto (vacía = todo bien), así una prueba puede juntar
// todos los casos y mostrarlos de una vez con expect(problemas).toEqual([]).
import { distancia, hexDeIndice, hexesEnRadio, igualHex, indiceDeHex, vecinos } from '../../src/engine/hex.ts';
import { efectosDeJugador, rendimientoCiudad } from '../../src/engine/rendimiento.ts';
import type {
  Accion,
  EstadoJuego,
  Evento,
  Hex,
  IdJugador,
  PrevisionCombate,
  SoloLectura,
  TipoAccion,
  Unidad,
} from '../../src/engine/types.ts';
import { clave, datos, eventosDe, motor, nivelEsperado, redondear, reglas } from './partidas.ts';

type Estado = SoloLectura<EstadoJuego>;

const unidadEn = (e: Estado, h: Hex): SoloLectura<Unidad> | null =>
  Object.values(e.unidades).find((u) => u.mundo === 'origen' && igualHex(u.posicion, h)) ?? null;
const ciudadEn = (e: Estado, h: Hex) => Object.values(e.ciudades).find((c) => c.mundo === 'origen' && igualHex(c.posicion, h)) ?? null;
const casillaEn = (e: Estado, h: Hex) => {
  const m = e.mundos['origen']!;
  const i = indiceDeHex(m, h);
  return i === null ? null : m.casillas[i]!;
};

// -----------------------------------------------------------------------------
// Combate: la fórmula del contrato escrita aparte (oráculo), para los casos armados
// -----------------------------------------------------------------------------

/** Efectos de jugador escritos aparte (contrato): ventaja del pueblo + desbloquea.efectos de sus tecnologías conocidas. */
function efectosJugador(e: Estado, dueno: IdJugador) {
  const j = e.jugadores[dueno]!;
  return [...datos.pueblos[j.pueblo]!.ventaja.efectos, ...j.tecnologiasConocidas.flatMap((t) => datos.tecnologias[t]?.desbloquea.efectos ?? [])];
}
function extraFuerza(e: Estado, dueno: IdJugador, clase: string): number {
  return efectosJugador(e, dueno).reduce((s, ef) => (ef.tipo === 'fuerza-unidades' && (ef.clase === undefined || ef.clase === clase) ? s + ef.extra : s), 0);
}
const defensaTerreno = (e: Estado, h: Hex): number => (100 + datos.terrenos[casillaEn(e, h)!.terreno]!.defensa) / 100;
/** Formato 4: la unidad que DEFIENDE suma 'defensa-terreno' de su dueño en una sola multiplicación. */
function defensaTerrenoUnidad(e: Estado, dueno: IdJugador, h: Hex): number {
  const terreno = casillaEn(e, h)!.terreno;
  const extra = efectosJugador(e, dueno).reduce((s, ef) => (ef.tipo === 'defensa-terreno' && ef.terrenos.includes(terreno) ? s + ef.porcentaje : s), 0);
  return (100 + datos.terrenos[terreno]!.defensa + extra) / 100;
}
/** Movimiento máximo (formato 4): DefUnidad.movimiento + Σ 'movimiento-extra' de su clase o sin clase. */
export function movimientoMaximoEsperado(e: Estado, dueno: IdJugador, tipo: string): number {
  const def = datos.unidades[tipo]!;
  return def.movimiento + efectosJugador(e, dueno).reduce((s, ef) => (ef.tipo === 'movimiento-extra' && (ef.clase === undefined || ef.clase === def.clase) ? s + ef.extra : s), 0);
}
const heridas = (vida: number, max: number): number => 1 - reglas.combate.penalizacionHeridas * (1 - vida / max);

/**
 * Lo que el contrato dice que debe dar preverCombate en un caso que SÍ es posible (no revisa quién
 * puede atacar: eso lo prueban los casos de rechazo). Sin redondear durante la cuenta.
 */
export function combateEsperado(e: Estado, atacante: string, objetivo: Hex): PrevisionCombate {
  const cb = reglas.combate;
  const a = e.unidades[atacante]!;
  const defA = datos.unidades[a.tipo]!;
  // A distancia: clase 'distancia', o (formato 4) un barco con fuerzaDistancia y alcance.
  const aDistancia = (defA.clase === 'distancia' || defA.clase === 'naval') && defA.fuerzaDistancia !== undefined && defA.alcance !== undefined;
  let fA = (aDistancia ? defA.fuerzaDistancia! : defA.fuerza) + extraFuerza(e, a.dueno, defA.clase);
  fA = ((fA * (100 + cb.bonoPorRango * a.rango)) / 100) * heridas(a.vida, reglas.vidaUnidad);

  const uD = unidadEn(e, objetivo);
  const cD = ciudadEn(e, objetivo);
  let fD: number;
  let vidaD: number;
  let objetivoP: Extract<PrevisionCombate, { posible: true }>['objetivo'];
  let fuerzaCero = false;
  if (uD !== null) {
    const defD = datos.unidades[uD.tipo]!;
    fD = defD.fuerza + extraFuerza(e, uD.dueno, defD.clase);
    fD = ((fD * (100 + cb.bonoPorRango * uD.rango)) / 100) * heridas(uD.vida, reglas.vidaUnidad) * defensaTerrenoUnidad(e, uD.dueno, objetivo);
    vidaD = uD.vida;
    objetivoP = { clase: 'unidad', unidad: uD.id };
    fuerzaCero = defD.fuerza === 0;
  } else if (cD !== null) {
    const extra = cD.edificios
      .flatMap((b) => datos.edificios[b]!.efectos ?? [])
      .concat(cD.especializacion === null ? [] : datos.especializaciones[cD.especializacion]!.niveles.filter((n) => n.nivel <= cD.nivel).flatMap((n) => n.efectos))
      .concat(efectosJugador(e, cD.dueno)) // 'defensa-ciudad' de una tecnología (Tarqa) también cuenta
      .reduce((s, ef) => (ef.tipo === 'defensa-ciudad' ? s + ef.extra : s), 0);
    fD = (cb.fuerzaCiudadBase + cb.fuerzaCiudadPorPoblacion * cD.poblacion + extra) * defensaTerreno(e, objetivo) * heridas(cD.vida, reglas.vidaCiudadBase);
    vidaD = cD.vida;
    objetivoP = { clase: 'ciudad', ciudad: cD.id };
  } else {
    // Formato 5: los asentamientos libres ya no se atacan (se toman entrando); sin unidad ni ciudad no hay combate.
    throw new Error('combateEsperado: en esa casilla no hay unidad ni ciudad');
  }
  let hecho: number;
  let recibido: number;
  if (fuerzaCero) {
    hecho = vidaD;
    recibido = 0;
  } else {
    const d = fA - fD;
    const factor = d >= 0 ? (cb.escala + d) / cb.escala : cb.escala / (cb.escala - d);
    hecho = Math.min(vidaD, Math.max(1, redondear(cb.danoBase * factor)));
    recibido = aDistancia ? 0 : Math.min(a.vida, Math.max(1, redondear(cb.danoBase / factor)));
  }
  if (recibido === a.vida && hecho === vidaD) recibido = a.vida - 1;
  const esPlaza = uD === null && cD !== null;
  if (aDistancia && esPlaza) {
    if (vidaD <= 1) return { posible: false, motivo: '(a distancia no captura)' };
    hecho = Math.min(hecho, vidaD - 1);
  }
  const muereDefensor = vidaD - hecho <= 0;
  return {
    posible: true,
    objetivo: objetivoP,
    fuerzaAtacante: redondear(fA * 10) / 10,
    fuerzaDefensor: redondear(fD * 10) / 10,
    danoHecho: hecho,
    danoRecibido: recibido,
    vidaFinalAtacante: a.vida - recibido,
    vidaFinalDefensor: vidaD - hecho,
    muereAtacante: a.vida - recibido <= 0,
    muereDefensor,
    aDistancia,
    atacanteAvanza: muereDefensor && !aDistancia && !(uD !== null && cD !== null),
  };
}

// -----------------------------------------------------------------------------
// Previsto = ocurrido
// -----------------------------------------------------------------------------

/**
 * Prevé el ataque, lo aplica y compara: evento 'combate' = previsión; vidas, muertes, avance,
 * capturas, experiencia y movimiento del atacante como dice el contrato. Devuelve los problemas y
 * el resultado (para seguir la partida desde ahí).
 */
export function revisarAtaque(
  e: Estado,
  accion: Extract<Accion, { tipo: 'atacar' }>,
): { problemas: string[]; estado: EstadoJuego | null; eventos: Evento[] } {
  const p: string[] = [];
  const prev = motor.preverCombate(e, accion.unidad, accion.objetivo);
  const r = motor.aplicarAccion(e, accion);
  if (!prev.posible) {
    if (r.ok) p.push(`previsión imposible (${prev.motivo}) pero atacar fue aceptado`);
    return { problemas: p, estado: r.ok ? r.estado : null, eventos: r.ok ? r.eventos : [] };
  }
  if (!r.ok) return { problemas: [`previsión posible pero atacar fue rechazado: ${r.motivo}`], estado: null, eventos: [] };
  const n = r.estado;
  const combates = eventosDe(r.eventos, 'combate');
  if (combates.length !== 1) p.push(`${combates.length} eventos combate`);
  else if (clave(combates[0]!.prevision) !== clave(prev)) p.push(`evento ${JSON.stringify(combates[0]!.prevision)} ≠ previsto ${JSON.stringify(prev)}`);

  const a0 = e.unidades[accion.unidad]!;
  const a1 = n.unidades[accion.unidad];
  if (prev.muereAtacante !== (a1 === undefined)) p.push(`muereAtacante ${prev.muereAtacante}, pero la unidad ${a1 === undefined ? 'no' : 'sí'} está`);
  if (a1 !== undefined) {
    if (a1.vida !== prev.vidaFinalAtacante) p.push(`vida atacante ${a1.vida} ≠ ${prev.vidaFinalAtacante}`);
    if (!a1.haActuado || a1.movimientosRestantes !== 0) p.push('el atacante no quedó con haActuado y 0 de movimiento (P-9)');
    const destino = prev.atacanteAvanza ? accion.objetivo : a0.posicion;
    if (!igualHex(a1.posicion, destino)) p.push(`atacante en ${JSON.stringify(a1.posicion)}, esperaba ${JSON.stringify(destino)} (avanza: ${prev.atacanteAvanza})`);
    if (a1.experiencia !== a0.experiencia + reglas.combate.experienciaAtacar) p.push(`experiencia atacante ${a1.experiencia}`);
    const rango = rangoDe(a1.experiencia, a0.rango);
    if (a1.rango !== rango) p.push(`rango atacante ${a1.rango}, esperaba ${rango}`);
  }
  const o = prev.objetivo;
  if (o.clase === 'unidad') {
    const d0 = e.unidades[o.unidad]!;
    const d1 = n.unidades[o.unidad];
    if (prev.muereDefensor !== (d1 === undefined)) p.push(`muereDefensor ${prev.muereDefensor}, pero el defensor ${d1 === undefined ? 'no' : 'sí'} está`);
    if (d1 !== undefined) {
      if (d1.vida !== prev.vidaFinalDefensor) p.push(`vida defensor ${d1.vida} ≠ ${prev.vidaFinalDefensor}`);
      if (d1.experiencia !== d0.experiencia + reglas.combate.experienciaDefender) p.push(`experiencia defensor ${d1.experiencia}`);
    } else if (eventosDe(r.eventos, 'unidad-destruida').every((x) => x.unidad !== o.unidad)) p.push('falta unidad-destruida del defensor');
  } else if (o.clase === 'ciudad') {
    const c0 = e.ciudades[o.ciudad]!;
    const c1 = n.ciudades[o.ciudad]!;
    if (prev.muereDefensor) {
      if (c1.dueno !== a0.dueno) p.push('ciudad en 0 y no cambió de dueño');
      if (c1.vida !== redondear(reglas.vidaCiudadBase * reglas.combate.fraccionVidaTrasCaptura)) p.push(`vida tras captura ${c1.vida}`);
      const m = n.mundos['origen']!;
      if (m.casillas.some((c) => c.ciudadDuena === c1.id && c.dueno !== a0.dueno)) p.push('casillas de la ciudad capturada con otro dueño');
      if (eventosDe(r.eventos, 'ciudad-capturada').length !== 1) p.push('falta ciudad-capturada');
      if (!n.cronica.hitos.some((h) => h.tipo === 'ciudad-capturada')) p.push('ciudad-capturada no está en los hitos');
    } else {
      if (c1.vida !== prev.vidaFinalDefensor) p.push(`vida ciudad ${c1.vida} ≠ ${prev.vidaFinalDefensor}`);
      if (c1.dueno !== c0.dueno) p.push('la ciudad cambió de dueño sin llegar a 0');
    }
  }
  return { problemas: p, estado: n, eventos: r.eventos };
}

/** Rango que corresponde a la experiencia (sube mientras experiencia ≥ experienciaPorRango[rango + 1]). */
export function rangoDe(experiencia: number, desde = 0): number {
  let r = desde;
  while (r + 1 < reglas.experienciaPorRango.length && experiencia >= reglas.experienciaPorRango[r + 1]!) r++;
  return r;
}

// -----------------------------------------------------------------------------
// Niebla tras una acción aceptada (contrato, "Niebla (desde la etapa 3)")
// -----------------------------------------------------------------------------

export function problemasNiebla(antes: Estado, despues: Estado): string[] {
  const p: string[] = [];
  const m = despues.mundos['origen']!;
  for (const j of despues.ordenJugadores) {
    if (despues.jugadores[j]!.eliminado) continue;
    const visible = new Array<boolean>(m.casillas.length).fill(false);
    const marcar = (h: Hex, radio: number) => {
      for (const x of hexesEnRadio(h, radio)) {
        const i = indiceDeHex(m, x);
        if (i !== null) visible[i] = true;
      }
    };
    for (const u of Object.values(despues.unidades)) {
      if (u.dueno !== j) continue;
      const t = datos.terrenos[casillaEn(despues, u.posicion)!.terreno]!;
      // Formato 4: + 'vision-extra' del dueño en ese terreno (Tarqa en alturas, faros de Avelí).
      const extra = efectosDeJugador(datos, despues.jugadores[j]!).reduce((s, ef) => (ef.tipo === 'vision-extra' && ef.terrenos.includes(t.id) ? s + ef.extra : s), 0);
      marcar(u.posicion, datos.unidades[u.tipo]!.vision + (t.vistaExtra ?? 0) + extra);
    }
    for (const c of Object.values(despues.ciudades)) if (c.dueno === j) marcar(c.posicion, c.radioTerritorio + reglas.visionCiudad);
    const viejo = antes.mundos['origen']!.niebla[j]!;
    const nuevo = m.niebla[j]!;
    for (let i = 0; i < nuevo.length; i++) {
      const esperado = visible[i] ? 2 : viejo[i] === 2 ? 1 : viejo[i];
      if (nuevo[i] !== esperado) {
        p.push(`${j}: niebla ${nuevo[i]} en casilla ${i} (antes ${viejo[i]}, esperaba ${esperado})`);
        if (p.length > 5) return p;
      }
    }
  }
  return p;
}

// -----------------------------------------------------------------------------
// Invariantes del estado
// -----------------------------------------------------------------------------

export function problemasInvariantes(e: Estado): string[] {
  const p: string[] = [];
  const m = e.mundos['origen']!;
  m.casillas.forEach((c, i) => {
    if (c.ciudadDuena !== null) {
      const ciudad = e.ciudades[c.ciudadDuena];
      if (ciudad === undefined) p.push(`casilla ${i}: ciudadDuena '${c.ciudadDuena}' no existe`);
      else if (c.dueno !== ciudad.dueno) p.push(`casilla ${i}: dueno ${String(c.dueno)} ≠ dueño de ${ciudad.id} (${ciudad.dueno}) (invariante 11)`);
    } else if (c.dueno !== null) p.push(`casilla ${i}: dueno sin ciudadDuena`);
    // Formato 5: el asentamiento no tiene vida; el camino solo en tierra.
    if (c.asentamiento !== null && 'vida' in c.asentamiento) p.push(`casilla ${i}: asentamiento con vida (formato 5 la quitó)`);
    if (c.camino && datos.terrenos[c.terreno]!.esAgua) p.push(`casilla ${i}: camino en el agua`);
    if (typeof c.camino !== 'boolean') p.push(`casilla ${i}: camino ${String(c.camino)}`);
    if (c.asentamiento !== null && (c.dueno !== null || ciudadEn(e, c.hex) !== null)) p.push(`casilla ${i}: asentamiento con dueño o ciudad`);
  });
  const ocupadas = new Map<number, string>(); // Map ≈ dict (aquí no va al estado, así que se puede)
  for (const [id, u] of Object.entries(e.unidades)) {
    if (u.id !== id) p.push(`unidad ${id} con id ${u.id}`);
    const i = indiceDeHex(m, u.posicion);
    if (i === null) { p.push(`${id} fuera del mapa`); continue; }
    if (ocupadas.has(i)) p.push(`${id} y ${ocupadas.get(i)!} en la misma casilla (P-3)`);
    ocupadas.set(i, id);
    const def = datos.unidades[u.tipo]!;
    if (!(Number.isInteger(u.vida) && u.vida >= 1 && u.vida <= reglas.vidaUnidad)) p.push(`${id}: vida ${u.vida}`);
    // Tope = movimiento + 'movimiento-extra' (formato 4).
    const tope = movimientoMaximoEsperado(e, u.dueno, u.tipo);
    if (!(Number.isInteger(u.movimientosRestantes) && u.movimientosRestantes >= 0 && u.movimientosRestantes <= tope)) p.push(`${id}: movimiento ${u.movimientosRestantes} (tope ${tope})`);
    if (!Number.isInteger(u.experiencia) || u.rango !== rangoDe(u.experiencia)) p.push(`${id}: experiencia ${u.experiencia}, rango ${u.rango}`);
    if (datos.terrenos[m.casillas[i]!.terreno]!.esAgua && def.clase !== 'naval') p.push(`${id} en el agua`);
    if (!datos.terrenos[m.casillas[i]!.terreno]!.esAgua && def.clase === 'naval') p.push(`${id} es un barco en tierra`);
    if (m.casillas[i]!.asentamiento !== null) p.push(`${id} sobre un asentamiento`);
    const c = ciudadEn(e, u.posicion);
    if (c !== null && c.dueno !== u.dueno) p.push(`${id} dentro de una ciudad ajena`);
  }
  for (const [id, c] of Object.entries(e.ciudades)) {
    if (c.id !== id) p.push(`ciudad ${id} con id ${c.id}`);
    if (c.nivel !== nivelEsperado(c.poblacion)) p.push(`${id}: nivel ${c.nivel} con población ${c.poblacion} (invariante 11)`);
    if (!(Number.isInteger(c.vida) && c.vida >= 0 && c.vida <= reglas.vidaCiudadBase)) p.push(`${id}: vida ${c.vida}`);
    if (!Number.isInteger(c.comida) || c.comida < 0) p.push(`${id}: comida ${c.comida}`);
    if (c.comprasEsteTurno < 0 || c.comprasEsteTurno > reglas.comprasPorCiudadPorTurno) p.push(`${id}: comprasEsteTurno ${c.comprasEsteTurno}`);
    const centro = casillaEn(e, c.posicion);
    if (centro === null || centro.ciudadDuena !== id) p.push(`${id}: el centro no es suyo`);
    if (new Set(c.edificios).size !== c.edificios.length) p.push(`${id}: edificios repetidos`);
    if (typeof c.conectada !== 'boolean') p.push(`${id}: conectada ${String(c.conectada)}`);
  }
  // Formato 5: Ciudad.conectada = la BFS del contrato escrita aparte (oráculo), para cada jugador no eliminado.
  for (const j of e.ordenJugadores) {
    if (e.jugadores[j]!.eliminado) continue;
    const unidas = new Set(conectadasEsperadas(e, j));
    for (const c of Object.values(e.ciudades)) {
      if (c.dueno === j && c.conectada !== unidas.has(c.id)) p.push(`${c.id} (${j}): conectada ${c.conectada}, la BFS da ${unidas.has(c.id)}`);
    }
  }
  const ciudades = Object.values(e.ciudades);
  ciudades.forEach((a, k) => {
    for (const b of ciudades.slice(k + 1)) {
      // Las fundadas respetan distanciaMinimaCiudades; las que vienen de asentamientos ya cumplían
      // distanciaEntreAsentamientos / la distancia a ciudades al fundarse. Nunca dos en la misma casilla.
      if (distancia(a.posicion, b.posicion) === 0) p.push(`${a.id} y ${b.id} en la misma casilla`);
    }
  });
  for (const j of e.ordenJugadores) {
    const x = e.jugadores[j]!;
    for (const [k, v] of Object.entries({ oro: x.oro, cultura: x.cultura, progreso: x.progresoInvestigacion })) {
      if (!Number.isInteger(v) || v < 0) p.push(`${j}: ${k} ${v} (debe ser entero ≥ 0)`);
    }
    if (new Set(x.tecnologiasConocidas).size !== x.tecnologiasConocidas.length) p.push(`${j}: tecnologías repetidas`);
    if (x.capitalOriginal !== null && e.ciudades[x.capitalOriginal]?.esCapitalOriginal !== true) p.push(`${j}: capitalOriginal sin esCapitalOriginal`);
  }
  for (const id of Object.keys(e.unidades)) if (Number(id.slice(1)) >= e.contadores.unidad) p.push(`${id} ≥ contador ${e.contadores.unidad}`);
  for (const id of Object.keys(e.ciudades)) if (Number(id.slice(1)) >= e.contadores.ciudad) p.push(`${id} ≥ contador ${e.contadores.ciudad}`);
  return p;
}

// -----------------------------------------------------------------------------
// accionesValidas: orden del contrato y muestras de acciones que no están en la lista
// -----------------------------------------------------------------------------

/** Orden de los tipos en la unión `Accion` de types.ts. */
export const ORDEN_TIPOS: readonly TipoAccion[] = [
  'mover-unidad', 'atacar', 'fundar-ciudad', 'comprar-unidad', 'comprar-edificio', 'comprar-mejora',
  'construir-camino', 'comprar-etapa-horizonte', 'investigar', 'especializar', 'expandir-frontera', 'avisar-guerra',
  'declarar-guerra', 'proponer-paz', 'responder-paz', 'terminar-turno',
];

/**
 * Clave de orden del contrato: tipo, luego unidad/ciudad por número, luego casilla, luego id de datos.
 * Formato 6: la diplomacia va por la posición del otro en ordenJugadores y, en responder-paz, acepta true
 * antes que false (segundo número 0 = true, 1 = false).
 */
function claveOrden(e: Estado, a: Accion): [number, number, number, string] {
  const m = e.mundos['origen']!;
  const num = (id: string) => Number(id.replace(/^\D+/, ''));
  const idx = (h: Hex) => indiceDeHex(m, h) ?? -1;
  const t = ORDEN_TIPOS.indexOf(a.tipo);
  switch (a.tipo) {
    case 'mover-unidad': return [t, num(a.unidad), idx(a.destino), ''];
    case 'atacar': return [t, num(a.unidad), idx(a.objetivo), ''];
    case 'fundar-ciudad': return [t, num(a.unidad), -1, ''];
    case 'comprar-unidad': return [t, num(a.ciudad), -1, a.tipoUnidad];
    case 'comprar-edificio': return [t, num(a.ciudad), -1, a.edificio];
    case 'comprar-mejora': return [t, -1, idx(a.lugar.hex), a.mejora];
    case 'investigar': return [t, -1, -1, a.tecnologia];
    case 'especializar': return [t, num(a.ciudad), -1, a.especializacion];
    case 'expandir-frontera': return [t, num(a.ciudad), -1, ''];
    case 'construir-camino': return [t, -1, idx(a.lugar.hex), ''];
    case 'comprar-etapa-horizonte': return [t, num(a.ciudad), -1, ''];
    case 'avisar-guerra':
    case 'declarar-guerra': return [t, e.ordenJugadores.indexOf(a.contra), -1, ''];
    case 'proponer-paz': return [t, e.ordenJugadores.indexOf(a.a), -1, ''];
    case 'responder-paz': return [t, e.ordenJugadores.indexOf(a.de), a.acepta ? 0 : 1, ''];
    default: return [t, -1, -1, ''];
  }
}

export function problemasOrden(e: Estado, lista: readonly Accion[]): string[] {
  const p: string[] = [];
  if (lista.length === 0) return ['lista vacía (terminar-turno siempre está mientras la partida sigue)'];
  if (lista[lista.length - 1]!.tipo !== 'terminar-turno' || lista.filter((a) => a.tipo === 'terminar-turno').length !== 1) p.push('terminar-turno no está una sola vez al final');
  const claves = lista.map((a) => claveOrden(e, a));
  for (let k = 1; k < claves.length; k++) {
    const [a, b] = [claves[k - 1]!, claves[k]!];
    const cmp = a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || (a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : 0);
    if (cmp > 0) p.push(`fuera de orden: ${JSON.stringify(lista[k - 1])} antes de ${JSON.stringify(lista[k])}`);
    if (cmp === 0) p.push(`repetida: ${JSON.stringify(lista[k])}`);
  }
  return p;
}

/**
 * Acciones candidatas "parecidas" a las válidas pero sorteadas: casillas al azar, ids que existen y
 * que no, datos al azar, otro jugador. Con `azar()` en [0, 1) (de aleatorio.ts, con semilla).
 */
export function muestrasCandidatas(e: Estado, azar: () => number, cuantas: number): Accion[] {
  const m = e.mundos['origen']!;
  const j = e.jugadorActivo;
  const elegir = <T>(l: readonly T[]): T => l[Math.floor(azar() * l.length)]!;
  const hex = (): Hex => hexDeIndice(m, Math.floor(azar() * m.casillas.length));
  const unidades = [...Object.keys(e.unidades), 'u0', 'u9999'];
  const ciudades = [...Object.keys(e.ciudades), 'c0'];
  const tecnologias = [...Object.keys(datos.tecnologias), 'no-existe'];
  const jugadores = [...e.ordenJugadores, 'j7'];
  const salida: Accion[] = [];
  for (let k = 0; k < cuantas; k++) {
    // Casi siempre el jugador activo (si no, todo se rechazaría por "no es tu turno").
    const quien = azar() < 0.9 ? j : elegir(jugadores);
    const tipo = elegir(ORDEN_TIPOS);
    switch (tipo) {
      case 'mover-unidad': salida.push({ tipo, jugador: quien, unidad: elegir(unidades), destino: hex() }); break;
      case 'atacar': salida.push({ tipo, jugador: quien, unidad: elegir(unidades), objetivo: hex() }); break;
      case 'fundar-ciudad': salida.push({ tipo, jugador: quien, unidad: elegir(unidades) }); break;
      case 'comprar-unidad': salida.push({ tipo, jugador: quien, ciudad: elegir(ciudades), tipoUnidad: elegir([...Object.keys(datos.unidades), 'dragon']) }); break;
      case 'comprar-edificio': salida.push({ tipo, jugador: quien, ciudad: elegir(ciudades), edificio: elegir([...Object.keys(datos.edificios), 'torre']) }); break;
      case 'comprar-mejora': salida.push({ tipo, jugador: quien, lugar: { mundo: 'origen', hex: hex() }, mejora: elegir(Object.keys(datos.mejoras)) }); break;
      case 'comprar-etapa-horizonte': salida.push({ tipo, jugador: quien, ciudad: elegir(ciudades) }); break;
      case 'investigar': salida.push({ tipo, jugador: quien, tecnologia: elegir(tecnologias) }); break;
      case 'especializar': salida.push({ tipo, jugador: quien, ciudad: elegir(ciudades), especializacion: elegir(['forja', 'academia'] as const) }); break;
      case 'expandir-frontera': salida.push({ tipo, jugador: quien, ciudad: elegir(ciudades) }); break;
      case 'avisar-guerra': salida.push({ tipo, jugador: quien, contra: elegir(jugadores) }); break;
      case 'declarar-guerra': salida.push({ tipo, jugador: quien, contra: elegir(jugadores) }); break;
      case 'proponer-paz': salida.push({ tipo, jugador: quien, a: elegir(jugadores) }); break;
      case 'responder-paz': salida.push({ tipo, jugador: quien, de: elegir(jugadores), acepta: azar() < 0.5 }); break;
      case 'construir-camino': salida.push({ tipo, jugador: quien, lugar: { mundo: azar() < 0.95 ? 'origen' : 'otro-mundo', hex: hex() } }); break;
      case 'terminar-turno': salida.push({ tipo, jugador: quien }); break;
    }
  }
  return salida;
}

/** Rendimiento total de cada ciudad de `jugador` (para comparar el ingreso del cierre). */
export function ingresosPorCiudad(e: Estado, jugador: IdJugador) {
  return Object.keys(e.ciudades)
    .filter((id) => e.ciudades[id]!.dueno === jugador)
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .map((id) => ({ id, ...rendimientoCiudad(datos, e, id) }));
}

// -----------------------------------------------------------------------------
// Formato 5: oráculos de caminos (docs/contratos.md → "Caminos, puertos y asentamientos"),
// escritos aparte del motor a partir del contrato, para comparar con lo que hace el motor.
// -----------------------------------------------------------------------------

/** "Tiene camino": Casilla.camino o centro de una ciudad de cualquier dueño (por índice de casilla). */
function caminosEsperados(e: Estado, mundo = 'origen'): boolean[] {
  const m = e.mundos[mundo]!;
  const salida = m.casillas.map((c) => c.camino);
  for (const c of Object.values(e.ciudades)) {
    if (c.mundo !== mundo) continue;
    const i = indiceDeHex(m, c.posicion);
    if (i !== null) salida[i] = true;
  }
  return salida;
}

const conPuerto = (edificios: readonly string[]): boolean => edificios.some((b) => datos.edificios[b]?.puerto === true);

/** Capital para la conexión: capitalOriginal si hoy es suya; si no, su ciudad de menor id numérico; null sin ciudades. */
export function capitalEsperada(e: Estado, j: IdJugador): string | null {
  const orig = e.jugadores[j]!.capitalOriginal;
  if (orig !== null && e.ciudades[orig]?.dueno === j) return orig;
  const suyas = Object.keys(e.ciudades).filter((id) => e.ciudades[id]!.dueno === j);
  suyas.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  return suyas[0] ?? null;
}

/**
 * Ciudades unidas a la capital (sin ella), por id numérico: BFS con cola FIFO desde el centro de la
 * capital por casillas de j con camino; al sacar la primera ciudad con puerto, un único salto que
 * encola todas las ciudades de j con puerto. Es el algoritmo del contrato, escrito aparte.
 */
export function conectadasEsperadas(e: Estado, j: IdJugador): string[] {
  const capital = capitalEsperada(e, j);
  if (capital === null) return [];
  const cap = e.ciudades[capital]!;
  const m = e.mundos[cap.mundo]!;
  const camino = caminosEsperados(e, cap.mundo);
  const ciudadEnIndice = new Map<number, string>();
  const ids = Object.keys(e.ciudades).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  for (const id of ids) {
    const c = e.ciudades[id]!;
    if (c.dueno === j && c.mundo === cap.mundo) ciudadEnIndice.set(indiceDeHex(m, c.posicion)!, id);
  }
  const puertos = ids.filter((id) => e.ciudades[id]!.dueno === j && e.ciudades[id]!.mundo === cap.mundo && conPuerto(e.ciudades[id]!.edificios));
  const visitada = new Set<number>();
  const inicio = indiceDeHex(m, cap.posicion)!;
  const cola = [inicio];
  visitada.add(inicio);
  const alcanzadas: string[] = [];
  let salto = false;
  while (cola.length > 0) {
    const i = cola.shift()!; // FIFO, como deque.popleft()
    const ciudad = ciudadEnIndice.get(i);
    if (ciudad !== undefined) {
      alcanzadas.push(ciudad);
      if (!salto && conPuerto(e.ciudades[ciudad]!.edificios)) {
        salto = true;
        for (const id of puertos) {
          const k = indiceDeHex(m, e.ciudades[id]!.posicion)!;
          if (!visitada.has(k)) {
            visitada.add(k);
            cola.push(k);
          }
        }
      }
    }
    for (const h of vecinos(m.casillas[i]!.hex)) {
      const k = indiceDeHex(m, h);
      if (k === null || visitada.has(k)) continue;
      if (m.casillas[k]!.dueno !== j || !camino[k]) continue;
      visitada.add(k);
      cola.push(k);
    }
  }
  return alcanzadas.filter((id) => id !== capital).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

/** 12 fracciones = 1 punto de movimiento (constante del CONTRATO, "Movimiento por niveles"; no es dato). */
export const FRACCIONES = 12;

/**
 * Etapa 4d, oráculo de `nivelCamino` por índice de casilla (escrito aparte del motor): null si la
 * casilla no tiene camino; si no, la POSICIÓN en reglas.caminos.niveles del último nivel cuya
 * tecnología es null o la conoce Casilla.dueno; sin dueño o con un dueño que no está en
 * `jugadores` → 0 (el primero, 'tierra'). La posición sirve para elegir "el menor" de un tramo.
 */
export function nivelesEsperados(e: Estado, mundo = 'origen'): (number | null)[] {
  const m = e.mundos[mundo]!;
  const camino = caminosEsperados(e, mundo);
  const niveles = reglas.caminos.niveles;
  return m.casillas.map((c, i) => {
    if (!camino[i]) return null;
    const j = c.dueno === null ? undefined : e.jugadores[c.dueno];
    if (j === undefined) return 0;
    let pos = 0;
    for (let k = 0; k < niveles.length; k++) {
      const t = niveles[k]!.tecnologia;
      if (t === null || j.tecnologiasConocidas.includes(t)) pos = k;
    }
    return pos;
  });
}

/** Nombre del nivel esperado de una casilla ('tierra' | 'piedra' | 'tren'), o null sin camino. */
export function nivelEsperadoEn(e: Estado, h: Hex, mundo = 'origen'): string | null {
  const m = e.mundos[mundo];
  if (m === undefined) return null;
  const i = indiceDeHex(m, h);
  if (i === null) return null;
  const pos = nivelesEsperados(e, mundo)[i]!;
  return pos === null ? null : reglas.caminos.niveles[pos]!.nivel;
}

/**
 * Búsqueda de movimiento del contrato en 12 AVOS de punto (etapa 4d), escrita aparte. Por casilla:
 * mayor fracción restante con que se llega y de dónde. Se expande la abierta con más restante
 * (empate: menor índice); vecinas en el orden de `vecinos`; solo se reemplaza si se llega con MÁS.
 * Paso A→B (c = costo de entrar a B, con 'movimiento-terreno'):
 * - A y B tierra con camino: nivel del tramo = el MENOR de los dos; 'terreno' → fracciones × c,
 *   'fijo' → fracciones (sin extra de río: es puente).
 * - si no: 12 × (c + extra), extra = extraRio al entrar a un río desde fuera y sin camino en B.
 * Barcos: 12 × c. Un asentamiento libre se alcanza solo como destino (no se sigue desde él).
 * `movimientoFinal[i]`: floor(restante / 12) (lo suelto se pierde), o 0 si toma un asentamiento.
 * Con solo tierra (6 × c) da lo mismo que los medios puntos de la 4c multiplicados por 6.
 */
export function alcanceEsperado(e: Estado, u: SoloLectura<Unidad>) {
  const m = e.mundos[u.mundo]!;
  const n = m.casillas.length;
  const def = datos.unidades[u.tipo]!;
  const naval = def.clase === 'naval';
  const camino = caminosEsperados(e, u.mundo);
  const nivel = nivelesEsperados(e, u.mundo);
  const niveles = reglas.caminos.niveles;
  // 'movimiento-terreno' (formato 4, solo tierra): entrar cuesta min(costo del terreno, costo del efecto).
  const efecto = new Map<string, number>();
  if (!naval) {
    for (const ef of efectosJugador(e, u.dueno)) {
      if (ef.tipo === 'movimiento-terreno') for (const t of ef.terrenos) efecto.set(t, Math.min(efecto.get(t) ?? Infinity, ef.costo));
    }
  }
  const restante: (number | null)[] = new Array(n).fill(null);
  const padre: (number | null)[] = new Array(n).fill(null);
  const cerrada: boolean[] = new Array(n).fill(false);
  const ajena = (i: number) =>
    Object.values(e.unidades).some((o) => o.id !== u.id && o.dueno !== u.dueno && o.mundo === u.mundo && indiceDeHex(m, o.posicion) === i) ||
    Object.values(e.ciudades).some((c) => c.dueno !== u.dueno && c.mundo === u.mundo && indiceDeHex(m, c.posicion) === i);
  const agua = (i: number) => datos.terrenos[m.casillas[i]!.terreno]!.esAgua;
  const inicio = indiceDeHex(m, u.posicion)!;
  restante[inicio] = FRACCIONES * u.movimientosRestantes;
  const abiertas = [inicio];
  while (abiertas.length > 0) {
    abiertas.sort((a, b) => restante[b]! - restante[a]! || a - b);
    const x = abiertas.shift()!;
    cerrada[x] = true;
    if (restante[x]! <= 0) continue;
    if (x !== inicio && m.casillas[x]!.asentamiento !== null) continue; // solo destino
    const A = m.casillas[x]!;
    for (const h of vecinos(A.hex)) {
      const j = indiceDeHex(m, h);
      if (j === null || cerrada[j]) continue;
      const B = m.casillas[j]!;
      const t = datos.terrenos[B.terreno]!;
      if (!t.transitable || (naval ? !t.esAgua : t.esAgua) || ajena(j)) continue;
      const c = Math.min(t.costoMovimiento, efecto.get(B.terreno) ?? Infinity);
      const porCamino = !agua(x) && !t.esAgua && camino[x]! && camino[j]!;
      let costo: number;
      if (porCamino) {
        const tramo = niveles[Math.min(nivel[x]!, nivel[j]!)]!; // el menor de los dos
        costo = tramo.costo.tipo === 'terreno' ? tramo.costo.fracciones * c : tramo.costo.fracciones;
      } else {
        const extra = B.rio && !A.rio && !camino[j]! ? reglas.movimiento.extraRio : 0;
        costo = FRACCIONES * (c + extra);
      }
      const nuevo = Math.max(0, restante[x]! - costo);
      if (restante[j] === null || nuevo > restante[j]!) {
        if (restante[j] === null) abiertas.push(j);
        restante[j] = nuevo;
        padre[j] = x;
      }
    }
  }
  const propia = (i: number) => Object.values(e.unidades).some((o) => o.id !== u.id && o.dueno === u.dueno && o.mundo === u.mundo && indiceDeHex(m, o.posicion) === i);
  const destinos = restante.flatMap((r, i) => (r !== null && i !== inicio && !propia(i) ? [i] : []));
  const movimientoFinal = restante.map((r, i) => (r === null ? null : m.casillas[i]!.asentamiento !== null ? 0 : Math.floor(r / FRACCIONES)));
  const caminoA = (i: number): Hex[] => {
    const salida: Hex[] = [];
    for (let k: number | null = i; k !== null && padre[k] !== null; k = padre[k]!) salida.unshift(hexDeIndice(m, k));
    return salida;
  };
  return { restante, destinos, movimientoFinal, camino: caminoA };
}

// -----------------------------------------------------------------------------
// Formato 6: invariantes de diplomacia, conocidos y "cerca de ganar" (contratos.md, "Rivales y victorias")
// -----------------------------------------------------------------------------

/** Lo que siempre debe valer: avisos solo en paz y de uno del par, propuestas solo en guerra, conocidos simétricos. */
export function problemasDiplomacia(e: Estado): string[] {
  const p: string[] = [];
  const orden = e.ordenJugadores;
  for (let a = 0; a < orden.length; a++) {
    for (let b = a + 1; b < orden.length; b++) {
      const k = `${orden[a]}|${orden[b]}`;
      const r = e.diplomacia[k];
      if (r === undefined) {
        p.push(`falta la relación ${k}`);
        continue;
      }
      const par = [orden[a], orden[b]];
      if (!['paz', 'guerra', 'tregua'].includes(r.estado)) p.push(`${k}: estado ${r.estado}`);
      if ((r.avisoGuerraPor === null) !== (r.avisoDesdeTurno === null)) p.push(`${k}: aviso a medias`);
      if (r.avisoGuerraPor !== null && (r.estado !== 'paz' || !par.includes(r.avisoGuerraPor))) p.push(`${k}: aviso de ${r.avisoGuerraPor} en ${r.estado}`);
      if (r.pazPropuestaPor !== null && (r.estado !== 'guerra' || !par.includes(r.pazPropuestaPor))) p.push(`${k}: propuesta de ${r.pazPropuestaPor} en ${r.estado}`);
      if (r.desdeTurno > e.turno + 1) p.push(`${k}: desdeTurno ${r.desdeTurno} > turno ${e.turno} + 1`);
    }
  }
  for (const id of orden) {
    const j = e.jugadores[id]!;
    if (new Set(j.conocidos).size !== j.conocidos.length) p.push(`${id}: conocidos repetidos`);
    for (const o of j.conocidos) {
      if (o === id || !orden.includes(o)) p.push(`${id}: conoce a ${o}`);
      else if (!e.jugadores[o]!.conocidos.includes(id)) p.push(`${id} conoce a ${o} pero no al revés`);
    }
    if (new Set(j.cercaDeGanar).size !== j.cercaDeGanar.length) p.push(`${id}: cercaDeGanar repetido`);
    if (!j.esHumano && j.personalidad === null) p.push(`${id}: rival sin personalidad`);
    if (j.esHumano && j.personalidad !== null) p.push(`${id}: humano con personalidad`);
  }
  return p;
}
