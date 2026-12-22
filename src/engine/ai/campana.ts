// Campaña militar: UNA ciudad enemiga a la que marchan juntas todas las unidades militares libres.
// Así no se dispersan persiguiendo cada unidad enemiga suelta (lo que pasaba antes: 0 capturas).
//   - En guerra: la ciudad del rival más débil o más cercano (las capitales pesan más, por Dominio).
//   - En paz (preparación): solo si la personalidad es agresiva (peso 'atacar' alto) o un vecino está
//     muy débil; el ejército se junta cerca de la frontera, y eso sube su "fuerza cerca del frente",
//     que es lo que mira guerraPaz.ts para avisar y declarar.
//   - Reunir antes de atacar: hasta que la fuerza a ≤ radioReunion del objetivo no alcanza la
//     necesaria, las unidades esperan en un anillo a 2–3 casillas (no se lanzan de a una).
// Solo usa lo que la IA sabe (vista.ts): ciudades ajenas vistas alguna vez y unidades visibles.
import { relacion } from '../diplomacia.ts';
import { distancia, indiceDeHex, vecinosEnMapa } from '../hex.ts';
import { vidaMaxCiudad } from '../rendimiento.ts';
import { IA } from './constantes.ts';
import { esMilitar, fuerzaTotal, fuerzasFrente, nieblaDe, type CiudadL, type UnidadL, type Vista } from './vista.ts';
import type { Hex, IdJugador } from '../types.ts';

export interface Campana {
  /** Centro de la ciudad objetivo. */
  objetivo: Hex;
  ciudad: string;
  dueno: IdJugador;
  /** true = en guerra con el dueño (se asalta); false = preparación en paz (solo se junta). */
  enGuerra: boolean;
  /** true = ya hay fuerza reunida suficiente: se acerca y ataca. */
  listo: boolean;
  /** El dueño es un líder a frenar. */
  frenar: boolean;
  /** Casillas (índices) de tierra pegadas al objetivo: desde ahí atacan las cuerpo a cuerpo. */
  huecos: Set<number>;
  /** Pasos por tierra hasta el objetivo, por casilla (−1 = no se llega). */
  pasosObjetivo: number[];
  /** Pasos por tierra hasta el hueco libre más cercano ([] si no hay huecos libres). */
  pasosHueco: number[];
}

/** Unidades que pelean en tierra (las que marchan en la campaña). */
export function marchaEnCampana(v: Vista, u: UnidadL): boolean {
  const def = v.motor.datos.unidades[u.tipo];
  return esMilitar(def) && def!.clase !== 'naval';
}

/** ¿Es agresiva esta personalidad (prepara guerras en paz)? */
function esAgresiva(v: Vista): boolean {
  return v.pers.pesos.atacar >= IA.campana.pesoAgresiva;
}

function distanciaAMisCiudades(v: Vista, h: Hex): number {
  let d = Infinity;
  for (const c of v.misCiudades) d = Math.min(d, distancia(c.posicion, h));
  if (d === Infinity) for (const u of v.misUnidades) d = Math.min(d, distancia(u.posicion, h));
  return d;
}

/** Vida que la IA cree que tiene la ciudad: la real si la ve ahora; si no, la máxima. */
function vidaConocida(v: Vista, c: CiudadL): number {
  return nieblaDe(v, c.posicion) === 2 ? c.vida : vidaMaxCiudad(v.motor.datos, c);
}

/** Candidatos a enemigo: en guerra; o, si no hay guerra, a quién prepararle una (o null). */
function candidatos(v: Vista, lideres: readonly IdJugador[]): { ids: IdJugador[]; enGuerra: boolean } {
  if (v.guerras.length > 0) return { ids: [...v.guerras], enGuerra: true };
  const pesoAtacar = Math.max(0.1, v.pers.pesos.atacar);
  if (v.e.turno < IA.turnoMinimoGuerra / pesoAtacar) return { ids: [], enGuerra: false };
  const mia = fuerzaTotal(v);
  const ids: IdJugador[] = [];
  for (const o of v.e.ordenJugadores) {
    if (o === v.yo || v.e.jugadores[o]!.eliminado || !v.j.conocidos.includes(o)) continue;
    // Si el otro ya le avisó guerra, no se puede avisar de vuelta (contrato): igual se prepara.
    const r = relacion(v.e, v.yo, o);
    if (r === null) continue;
    if (esAgresiva(v) || lideres.includes(o)) {
      ids.push(o);
      continue;
    }
    // Las demás solo se preparan contra un vecino claramente débil.
    const { suya } = fuerzasFrente(v, o);
    if (mia >= IA.fuerzaMinimaGuerra && mia >= IA.campana.ventajaDebil * suya) ids.push(o);
  }
  return { ids, enGuerra: false };
}

/**
 * La campaña del momento (o null si no hay ciudad enemiga conocida a la que ir). Se recalcula en cada
 * paso pero es estable: depende de ciudades (propias y ajenas) y de fuerzas, no de dónde quedó cada unidad.
 */
export function calcularCampana(v: Vista, lideres: readonly IdJugador[], cache?: Map<string, number[]>): Campana | null {
  const C = IA.campana;
  const { ids, enGuerra } = candidatos(v, lideres);
  if (ids.length === 0) return null;
  // Debilidad de cada rival: su fuerza visible cerca del frente contra la mía (una cuenta por rival).
  const razon = new Map<IdJugador, number>();
  for (const o of ids) {
    const { mia, suya } = fuerzasFrente(v, o);
    razon.set(o, suya / Math.max(1, mia));
  }
  let mejor: CiudadL | null = null;
  let mejorCosto = Infinity;
  for (const c of v.ciudadesAjenas) {
    if (!ids.includes(c.dueno)) continue;
    const d = distanciaAMisCiudades(v, c.posicion);
    if (!enGuerra && d > C.distanciaMaxPreparar) continue;
    const vmax = vidaMaxCiudad(v.motor.datos, c);
    let costo = d + C.pesoFuerzaRival * Math.min(3, razon.get(c.dueno) ?? 0) + C.pesoVida * (vidaConocida(v, c) / vmax) + C.pesoPoblacion * c.poblacion;
    if (c.esCapitalOriginal) costo -= C.bonoCapital;
    // Seguir con el asedio empezado: cuenta lo que ya hay reunido ahí (no cambiar de objetivo a medias).
    costo -= C.pesoReunida * Math.min(C.topeReunida, fuerzaReunida(v, c) / 12);
    if (lideres.includes(c.dueno)) costo -= C.bonoLider;
    // Mejor una ciudad poco defendida que estrellarse contra la más guarnecida.
    costo += C.pesoDefensaLocal * Math.min(C.topeReunida, fuerzaEnemigaCerca(v, c) / 12);
    // Si el dueño ya pelea con otro, su ejército está ocupado: buen momento.
    if (v.e.ordenJugadores.some((x) => x !== v.yo && x !== c.dueno && relacion(v.e, c.dueno, x)?.estado === 'guerra')) costo -= C.bonoOcupado;
    if (costo < mejorCosto) {
      mejorCosto = costo;
      mejor = c;
    }
  }
  if (mejor === null) return null;
  const centro = indiceDeHex(v.m, mejor.posicion);
  const huecos = huecosDeAtaque(v, mejor.posicion);
  // Huecos libres: sin unidad propia encima (las enemigas que los tapan se atacan desde al lado).
  const ocupadas = new Set<number>();
  for (const u of v.misUnidades) {
    const k = indiceDeHex(v.m, u.posicion);
    if (k !== null) ocupadas.add(k);
  }
  const libres = huecos.filter((k) => !ocupadas.has(k));
  return {
    objetivo: mejor.posicion,
    ciudad: mejor.id,
    dueno: mejor.dueno,
    enGuerra,
    listo: enGuerra && estaListo(v, mejor),
    frenar: lideres.includes(mejor.dueno),
    huecos: new Set(huecos),
    pasosObjetivo: centro === null ? [] : pasosConCache(v, [centro], cache),
    pasosHueco: libres.length === 0 ? [] : pasosConCache(v, libres, cache),
  };
}

/** ¿Se puede pisar la casilla k (lo que sabe la IA)? Las no vistas cuentan como pisables. */
function pisable(v: Vista, k: number): boolean {
  if ((v.niebla[k] ?? 0) === 0) return true;
  const t = v.motor.datos.terrenos[v.m.casillas[k]!.terreno];
  return t !== undefined && !t.esAgua && t.transitable;
}

/** Vecinas del objetivo (índices) que son tierra transitable vistas alguna vez (niebla ≥ 1). */
function huecosDeAtaque(v: Vista, centro: Hex): number[] {
  const salida: number[] = [];
  for (const h of vecinosEnMapa(v.m, centro)) {
    const k = indiceDeHex(v.m, h);
    if (k !== null && (v.niebla[k] ?? 0) >= 1 && pisable(v, k)) salida.push(k);
  }
  return salida;
}

/**
 * Pasos por tierra desde los orígenes hasta cada casilla (búsqueda en anchura ≈ BFS con
 * collections.deque). −1 = no se llega por tierra. Rodea lagos, costas y montañas intransitables,
 * cosa que la distancia hexagonal en línea recta no ve (ahí se quedaban trabadas las tropas).
 */
function pasosPorTierra(v: Vista, origenes: readonly number[]): number[] {
  const n = v.m.casillas.length;
  const pasos = new Array<number>(n).fill(-1);
  const cola: number[] = [];
  for (const k of origenes) {
    pasos[k] = 0;
    cola.push(k);
  }
  for (let i = 0; i < cola.length; i++) {
    const k = cola[i]!;
    for (const h of vecinosEnMapa(v.m, v.m.casillas[k]!.hex)) {
      const j = indiceDeHex(v.m, h)!;
      if (pasos[j] !== -1 || !pisable(v, j)) continue;
      pasos[j] = pasos[k]! + 1;
      cola.push(j);
    }
  }
  return pasos;
}

/** pasosPorTierra con memoria dentro del turno (la niebla casi no cambia entre dos acciones). */
function pasosConCache(v: Vista, origenes: number[], cache: Map<string, number[]> | undefined): number[] {
  if (cache === undefined) return pasosPorTierra(v, origenes);
  const clave = v.m.id + ':' + origenes.join(',');
  let pasos = cache.get(clave);
  if (pasos === undefined) {
    pasos = pasosPorTierra(v, origenes);
    cache.set(clave, pasos);
  }
  return pasos;
}

/** Distancia por tierra al objetivo (o la hexagonal si no se llega por tierra). */
function distanciaCampana(v: Vista, camp: Campana, h: Hex): number {
  const k = indiceDeHex(v.m, h);
  const p = k === null ? -1 : (camp.pasosObjetivo[k] ?? -1);
  return p >= 0 ? p : distancia(h, camp.objetivo);
}

/** Fuerza de los militares propios de tierra a ≤ radioReunion de la ciudad. */
function fuerzaReunida(v: Vista, c: CiudadL): number {
  let reunida = 0;
  for (const u of v.misUnidades) {
    if (!marchaEnCampana(v, u) || distancia(u.posicion, c.posicion) > IA.campana.radioReunion) continue;
    reunida += (v.motor.datos.unidades[u.tipo]!.fuerza * u.vida) / v.motor.datos.reglas.vidaUnidad;
  }
  return reunida;
}

/** Fuerza militar VISIBLE del dueño de la ciudad a ≤ radioReunion de ella (sus defensores). */
function fuerzaEnemigaCerca(v: Vista, c: CiudadL): number {
  let enemiga = 0;
  for (const u of v.ajenasVisibles) {
    if (u.dueno !== c.dueno || distancia(u.posicion, c.posicion) > IA.campana.radioReunion) continue;
    const def = v.motor.datos.unidades[u.tipo];
    if (esMilitar(def)) enemiga += (def!.fuerza * u.vida) / v.motor.datos.reglas.vidaUnidad;
  }
  return enemiga;
}

/**
 * ¿Alcanza la fuerza reunida para asaltar? Reunida: militares propios de tierra a ≤ radioReunion del
 * objetivo. Necesaria: lo mayor entre un mínimo (≈ 3 guerreros sanos) y ventajaAsalto × (fuerza
 * enemiga visible alrededor + lo que "vale" la ciudad como defensora). Las dos bajan si la ciudad
 * ya está herida (se va a caer antes).
 */
function estaListo(v: Vista, c: CiudadL): boolean {
  const C = IA.campana;
  const reunida = fuerzaReunida(v, c);
  const enemiga = fuerzaEnemigaCerca(v, c);
  const fraccionVida = vidaConocida(v, c) / vidaMaxCiudad(v.motor.datos, c);
  const herida = 0.4 + 0.6 * fraccionVida;
  const necesaria = Math.max(C.fuerzaAsalto * herida, C.ventajaAsalto * (enemiga + C.fuerzaCiudad * herida));
  return reunida >= necesaria;
}

/**
 * Valor (antes del peso 'atacar') de que una unidad militar de tierra esté en `h` según la campaña.
 * Listo: cuanto más cerca, mejor. Sin listo (o en paz): ir al anillo de reunión (a `anillo`
 * casillas del objetivo) y no pegarse antes de tiempo.
 */
export function valorPosicionCampana(v: Vista, camp: Campana, u: UnidadL, h: Hex): number {
  const C = IA.campana;
  const d = distanciaCampana(v, camp, h);
  const marcha = C.valorMarcha;
  if (camp.enGuerra && camp.listo) {
    const alcance = v.motor.datos.unidades[u.tipo]?.alcance ?? 1;
    // Las de distancia se quedan a su alcance (atacan sin recibir daño); las cuerpo a cuerpo, pegadas.
    const ideal = Math.max(1, alcance);
    if (ideal === 1) {
      // Cuerpo a cuerpo: ir por tierra al hueco libre más cercano (si el lado cercano está tapado por
      // agua o por otras unidades propias, rodea la ciudad en vez de quedarse esperando detrás).
      const k = indiceDeHex(v.m, h);
      const propio = k !== null && camp.huecos.has(k) && u.posicion.q === h.q && u.posicion.r === h.r;
      const dh = propio ? 0 : k === null ? -1 : (camp.pasosHueco[k] ?? -1);
      if (dh >= 0) return -marcha * Math.min(C.topeDistancia, dh) + (dh === 0 ? C.bonoPegado : 0);
    }
    return -marcha * Math.min(C.topeDistancia, Math.max(0, d - ideal)) + (d === ideal ? C.bonoPegado : 0);
  }
  const anillo = camp.enGuerra ? C.anilloReunion : C.anilloPreparar;
  const factor = camp.enGuerra ? 1 : C.factorPreparar;
  let valor = -marcha * factor * Math.min(C.topeDistancia, Math.max(0, d - anillo));
  if (d < anillo) valor -= C.castigoAdelantarse * (anillo - d);
  return valor;
}
