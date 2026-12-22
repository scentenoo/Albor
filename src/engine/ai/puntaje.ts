// Puntaje de cada acción candidata (de accionesValidas). Cada candidata recibe aportes
// { factor, valor }; su puntaje es Σ valor × pesos[factor] de la personalidad (personalidades.json).
// Las candidatas con puntaje bajo (≤ IA.puntajeMinimo) no se hacen: así se llega a 'terminar-turno'.
//
// Viniendo de Python: `Map` ≈ dict, `Set` ≈ set; solo se usan por dentro (no van al estado).
import { capitalDe, ciudadesConectadas } from '../caminos.ts';
import { distancia, indiceDeHex } from '../hex.ts';
import { costoCompra } from '../rendimiento.ts';
import { costoEtapaHorizonte } from '../victorias.ts';
import { IA } from './constantes.ts';
import { calcularCampana, marchaEnCampana, valorPosicionCampana, type Campana } from './campana.ts';
import { aceptaPaz, quierePaz, quiereGuerra } from './guerraPaz.ts';
import { bordeNiebla, porDescubrir, valorRendimiento, type Plan } from './plan.ts';
import { esMilitar, fuerzaUnidad, type CiudadL, type UnidadL, type Vista } from './vista.ts';
import type {
  Accion,
  AccionAtacar,
  AccionComprarEdificio,
  AccionComprarMejora,
  AccionComprarUnidad,
  AccionConstruirCamino,
  AccionInvestigar,
  AccionMoverUnidad,
  DatosJuego,
  Especializacion,
  FactorIA,
  Hex,
  IdTecnologia,
  SoloLectura,
} from '../types.ts';

/** Una candidata con su puntaje y la frase corta de por qué (para `razones`). */
export interface Puntuada {
  accion: Accion;
  puntaje: number;
  motivo: string;
}

/** Lo que la IA recuerda dentro del mismo turno (no va al estado). */
export interface MemoriaTurno {
  /** Movimientos hechos por unidad este turno. */
  movidas: Map<string, number>;
  /** Caminos construidos este turno (tope IA.caminosPorTurno). */
  caminos: number;
  /** Pasos por tierra ya calculados este turno (campana.ts), por clave de orígenes. */
  pasos?: Map<string, number[]>;
}

type Aporte = [FactorIA, number];

function sumar(v: Vista, aportes: readonly Aporte[]): number {
  let s = 0;
  for (const [f, x] of aportes) s += x * v.pers.pesos[f];
  return s;
}

// ---------------------------------------------------------------------------
// Cuentas de cada paso (una vez por paso, no por candidata)
// ---------------------------------------------------------------------------

interface Paso {
  /** Oro que intenta no gastar (reservaOro + ahorro para la próxima etapa del Horizonte). */
  reserva: number;
  /** Oro que guarda para el colono que quiere y aún no compró (0 si no quiere ninguno). */
  ahorroColono: number;
  /** Turnos que quedan (incluido el actual). */
  quedan: number;
  /** Índice del centro de cada ciudad propia → ciudad. */
  centros: Map<number, CiudadL>;
  /** Índice de centro → id de la unidad militar que la guarda (la de menor id). */
  guarnicion: Map<number, string>;
  /** Por ciudad propia (id): cuántos enemigos posibles se ven cerca. */
  amenaza: Map<string, number>;
  /** Casillas objetivo de guerra (ciudades y unidades enemigas visibles), con su peso. */
  objetivos: { hex: Hex; peso: number; frenar: boolean }[];
  /** Ciudad enemiga a la que marcha el ejército (campana.ts), o null. */
  campana: Campana | null;
  /** Ciudad propia más cercana al objetivo de la campaña (ahí conviene comprar tropas). */
  ciudadFrente: string | null;
  militares: number;
  militaresDeseados: number;
  colonos: number;
  colonosDeseados: number;
  exploradores: number;
  exploradoresDeseados: number;
  barcos: number;
  /** Militares de distancia (arqueros…), para mezclar el ejército. */
  aDistancia: number;
  /** Objetivo (índice de sitio) de cada colono. */
  destinoColono: Map<string, number>;
  /** Valor de cada sitio por índice. */
  valorSitio: Map<number, number>;
  bordeTierra: number[] | null;
  bordeAgua: number[] | null;
  sugerencias: Map<IdTecnologia, number> | null;
}

function etapasHorizonte(v: Vista): number {
  let n = 0;
  for (const c of v.misCiudades) n += c.etapasHorizonte;
  return n;
}

/** Reserva de oro: la de la personalidad y, si va por la Ciencia, lo que guarda para la etapa siguiente. */
function calcularReserva(v: Vista): number {
  const datos = v.motor.datos;
  let reserva = v.pers.reservaOro;
  const hz = datos.reglas.horizonte;
  const meta = datos.reglasPorTamano[v.e.tamano].etapasHorizonte;
  const etapas = etapasHorizonte(v);
  const tieneAcademia = v.misCiudades.some((c) => c.especializacion === 'academia');
  const cerca = v.j.tecnologiasConocidas.includes(hz.tecnologiaRequerida) || v.j.investigacionActual === hz.tecnologiaRequerida;
  if (tieneAcademia && cerca && etapas < meta) {
    for (const a of IA.ahorroHorizonte) {
      if (v.pers.pesos.horizonte >= a.pesoMinimo) {
        // El costo por tamaño de mapa, si los datos lo traen, manda sobre el general (contrato).
        reserva = Math.max(reserva, a.fraccion * (costoEtapaHorizonte(datos, v.e.tamano, etapas) ?? 0));
        break;
      }
    }
  }
  return reserva;
}

function claseDe(v: Vista, u: UnidadL): string {
  return v.motor.datos.unidades[u.tipo]?.clase ?? 'civil';
}

function puedeFundar(v: Vista, u: UnidadL): boolean {
  return v.motor.datos.unidades[u.tipo]?.puedeFundar === true;
}

/** Lo que cuesta un colono (el tipo con puedeFundar más barato que su pueblo puede usar). */
function costoColono(v: Vista): number {
  let min = Infinity;
  for (const id of Object.keys(v.motor.datos.unidades).sort()) {
    const d = v.motor.datos.unidades[id]!;
    if (d.puedeFundar !== true || (d.pueblo !== undefined && d.pueblo !== v.j.pueblo)) continue;
    min = Math.min(min, d.costoOro);
  }
  return min === Infinity ? 0 : min;
}

export function prepararPaso(v: Vista, plan: Plan, mem?: MemoriaTurno): Paso {
  const datos = v.motor.datos;
  const e = v.e;
  const centros = new Map<number, CiudadL>();
  for (const c of v.misCiudades) {
    const k = indiceDeHex(v.m, c.posicion);
    if (k !== null) centros.set(k, c);
  }
  const guarnicion = new Map<number, string>();
  let militares = 0;
  let colonos = 0;
  let exploradores = 0;
  let barcos = 0;
  let aDistancia = 0;
  for (const u of v.misUnidades) {
    const def = datos.unidades[u.tipo];
    if (def?.clase === 'naval') barcos++;
    if (esMilitar(def) && def?.clase !== 'naval') {
      militares++;
      if (def?.clase === 'distancia') aDistancia++;
      const k = indiceDeHex(v.m, u.posicion);
      if (k !== null && centros.has(k) && !guarnicion.has(k)) guarnicion.set(k, u.id);
    } else if (def?.puedeFundar === true) colonos++;
    else if (def?.clase === 'exploracion') exploradores++;
  }
  // Amenazas: unidades militares visibles de quien está en guerra o avisó, cerca de ciudades propias.
  const amenaza = new Map<string, number>();
  for (const u of v.ajenasVisibles) {
    if (!v.amenazantes.includes(u.dueno) || !esMilitar(datos.unidades[u.tipo])) continue;
    for (const c of v.misCiudades) {
      if (distancia(c.posicion, u.posicion) <= IA.radioAmenaza) amenaza.set(c.id, (amenaza.get(c.id) ?? 0) + 1);
    }
  }
  // Objetivos de guerra: ciudades conocidas y unidades visibles de con quien está en guerra.
  const objetivos: Paso['objetivos'] = [];
  for (const c of v.ciudadesAjenas) {
    if (!v.guerras.includes(c.dueno)) continue;
    const frenar = plan.lideres.includes(c.dueno);
    const peso = (c.esCapitalOriginal ? 1.5 : 1) * (c.especializacion === 'academia' && frenar ? 1.5 : 1);
    objetivos.push({ hex: c.posicion, peso, frenar });
  }
  for (const u of v.ajenasVisibles) {
    if (!v.guerras.includes(u.dueno)) continue;
    objetivos.push({ hex: u.posicion, peso: 0.7, frenar: plan.lideres.includes(u.dueno) });
  }
  const campana = calcularCampana(v, plan.lideres, mem?.pasos);
  let ciudadFrente: string | null = null;
  if (campana !== null) {
    let mejorD = Infinity;
    for (const c of v.misCiudades) {
      const d = distancia(c.posicion, campana.objetivo);
      if (d < mejorD) {
        mejorD = d;
        ciudadFrente = c.id;
      }
    }
  }
  const tam = e.tamano;
  const limite = e.limiteTurnos;
  const ciudades = v.misCiudades.length;
  const militaresDeseados = Math.ceil(
    Math.max(1, ciudades) * IA.militaresPorCiudad * v.pers.pesos['comprar-militar'] +
      v.guerras.length * IA.militaresPorGuerra +
      (campana !== null ? (IA.campana.militaresExtra * v.pers.pesos['comprar-militar']) / 2 : 0) +
      (plan.lideres.length > 0 ? 2 : 0) +
      (amenaza.size > 0 ? 2 : 0),
  );
  const objetivoCiudades = Math.round(IA.ciudadesObjetivo[tam] * Math.min(1.4, v.pers.pesos.fundar));
  const hayBuenSitio = plan.sitios.some((s) => s.valor >= IA.sitioMinimo);
  const colonosDeseados =
    hayBuenSitio && e.turno < IA.finColonos * limite && ciudades + colonos < objetivoCiudades
      ? Math.min(v.j.personalidad === 'exploradora' ? 2 : 1, objetivoCiudades - ciudades)
      : 0;
  const exploradoresDeseados = e.turno < IA.finExploradores * limite ? Math.round(IA.exploradores * v.pers.pesos.explorar) : 0;

  // Destino de cada colono: el sitio que más vale contando el viaje (sin repetir sitios cercanos).
  const valorSitio = new Map<number, number>();
  for (const s of plan.sitios) valorSitio.set(s.indice, s.valor);
  const destinoColono = new Map<string, number>();
  const tomados: Hex[] = [];
  const minimo = datos.reglas.distanciaMinimaCiudades;
  for (const u of v.misUnidades) {
    if (!puedeFundar(v, u)) continue;
    let mejor = -1;
    let mejorV = -Infinity;
    for (const s of plan.sitios) {
      if (s.valor < IA.sitioMinimo) continue;
      const h = v.m.casillas[s.indice]!.hex;
      if (tomados.some((t) => distancia(t, h) < minimo)) continue;
      const val = s.valor - 1.5 * distancia(u.posicion, h);
      if (val > mejorV) {
        mejorV = val;
        mejor = s.indice;
      }
    }
    if (mejor !== -1) {
      destinoColono.set(u.id, mejor);
      tomados.push(v.m.casillas[mejor]!.hex);
    }
  }
  return {
    reserva: calcularReserva(v),
    ahorroColono: colonos < colonosDeseados ? costoColono(v) : 0,
    quedan: Math.max(1, limite - e.turno + 1),
    centros,
    guarnicion,
    amenaza,
    objetivos,
    campana,
    ciudadFrente,
    militares,
    militaresDeseados,
    colonos,
    colonosDeseados,
    exploradores,
    exploradoresDeseados,
    barcos,
    aDistancia,
    destinoColono,
    valorSitio,
    bordeTierra: null,
    bordeAgua: null,
    sugerencias: null,
  };
}

// ---------------------------------------------------------------------------
// Movimiento: valor de que la unidad esté en una casilla (el puntaje de moverse es la diferencia)
// ---------------------------------------------------------------------------

function distanciaMinima(h: Hex, lista: readonly number[], v: Vista, tope = 40): number {
  let d = tope;
  for (const k of lista) {
    const x = distancia(h, v.m.casillas[k]!.hex);
    if (x < d) d = x;
  }
  return d;
}

function aportesPosicion(v: Vista, _plan: Plan, p: Paso, u: UnidadL, h: Hex, esDestino: boolean): Aporte[] {
  const datos = v.motor.datos;
  const aportes: Aporte[] = [];
  const clase = claseDe(v, u);
  const k = indiceDeHex(v.m, h);
  if (k === null) return aportes;
  const conocida = (v.niebla[k] ?? 0) >= 1;
  const cas = conocida ? v.m.casillas[k]! : null;
  // Lo que se gana al entrar (solo en el destino y solo si la casilla se conoce).
  if (esDestino && cas !== null && clase !== 'naval') {
    if (cas.asentamiento !== null) aportes.push(['tomar-asentamiento', IA.valorAsentamiento]);
    if (cas.vestigio !== null) aportes.push(['explorar', IA.valorVestigio]);
  }
  if (puedeFundar(v, u)) {
    const destino = p.destinoColono.get(u.id);
    if (destino !== undefined) {
      const d = distancia(h, v.m.casillas[destino]!.hex);
      aportes.push(['fundar', -IA.valorAcercarseObjetivo * 1.5 * d + (d === 0 ? 10 : 0)]);
    } else if (v.misCiudades.length > 0) {
      // Sin sitio: espera cerca de casa.
      const d = Math.min(...v.misCiudades.map((c) => distancia(c.posicion, h)));
      aportes.push(['defender', -1 * d]);
    }
    return aportes;
  }
  if (clase === 'exploracion' || clase === 'naval') {
    const agua = clase === 'naval';
    if (agua) p.bordeAgua ??= bordeNiebla(v, true);
    else p.bordeTierra ??= bordeNiebla(v, false);
    const borde = agua ? p.bordeAgua! : p.bordeTierra!;
    aportes.push(['explorar', IA.valorExplorarCasilla * porDescubrir(v, h, IA.radioExplorar)]);
    aportes.push(['explorar', -IA.valorAcercarseNiebla * distanciaMinima(h, borde, v)]);
    if (!agua || !esMilitar(datos.unidades[u.tipo])) return aportes;
  }
  if (!esMilitar(datos.unidades[u.tipo])) return aportes;
  // Militar de tierra (o barco armado): guarnición, defensa, guerra.
  const ciudadAqui = p.centros.get(k);
  if (ciudadAqui !== undefined && clase !== 'naval') {
    const guardia = p.guarnicion.get(k);
    if (guardia === undefined || guardia === u.id) {
      const capital = ciudadAqui.id === v.j.capitalOriginal ? 1.5 : 1;
      aportes.push(['defender', IA.valorGuarnicion * capital]);
    }
  }
  let amenazaCerca = 0;
  for (const c of v.misCiudades) {
    const n = p.amenaza.get(c.id) ?? 0;
    if (n > 0 && distancia(c.posicion, h) <= 1) amenazaCerca += n;
  }
  if (amenazaCerca > 0) aportes.push(['defender', IA.valorDefenderAmenaza * Math.min(3, amenazaCerca)]);
  if (p.campana !== null && marchaEnCampana(v, u)) {
    // Campaña: todos a la misma ciudad, juntos (campana.ts). En guerra tira también hacia el líder a frenar.
    const val = valorPosicionCampana(v, p.campana, u, h);
    aportes.push(['atacar', val]);
    if (p.campana.frenar && p.campana.enGuerra) aportes.push(['frenar-lider', 0.5 * val]);
  } else if (p.objetivos.length > 0) {
    let mejor = Infinity;
    let frenar = false;
    for (const o of p.objetivos) {
      const d = distancia(o.hex, h) / o.peso;
      if (d < mejor) {
        mejor = d;
        frenar = o.frenar;
      }
    }
    aportes.push(['atacar', -IA.valorAcercarseObjetivo * Math.min(20, mejor)]);
    if (frenar) aportes.push(['frenar-lider', -IA.valorAcercarseObjetivo * 0.5 * Math.min(20, mejor)]);
  } else if (v.misCiudades.length > 0 && clase !== 'naval') {
    // En paz: no se aleja mucho de casa; explora un poco al principio.
    const d = Math.min(...v.misCiudades.map((c) => distancia(c.posicion, h)));
    aportes.push(['defender', -0.6 * Math.max(0, d - 2)]);
    if (v.e.turno < 0.3 * v.e.limiteTurnos) aportes.push(['explorar', 0.3 * IA.valorExplorarCasilla * porDescubrir(v, h, IA.radioExplorar)]);
    // Agresiva sin ninguna ciudad ajena conocida: el ejército sale a buscar vecinos (hacia la niebla).
    if (v.ciudadesAjenas.length === 0 && v.pers.pesos.atacar >= IA.campana.pesoAgresiva && v.e.turno >= IA.turnoMinimoGuerra / v.pers.pesos.atacar) {
      p.bordeTierra ??= bordeNiebla(v, false);
      aportes.push(['atacar', -IA.campana.valorBuscar * distanciaMinima(h, p.bordeTierra, v, 20)]);
    }
  }
  // Terreno que defiende (bosque, colina, montaña) suma un poco.
  if (cas !== null) {
    const def = datos.terrenos[cas.terreno]?.defensa ?? 0;
    aportes.push(['defender', def / 25]);
  }
  return aportes;
}

function puntuarMovimientos(v: Vista, plan: Plan, p: Paso, mem: MemoriaTurno, acciones: readonly AccionMoverUnidad[]): Puntuada[] {
  // Agrupar por unidad (en el orden en que llegan, que es el de accionesValidas).
  const porUnidad = new Map<string, AccionMoverUnidad[]>();
  for (const a of acciones) {
    const lista = porUnidad.get(a.unidad);
    if (lista === undefined) porUnidad.set(a.unidad, [a]);
    else lista.push(a);
  }
  const salida: Puntuada[] = [];
  for (const [id, lista] of porUnidad) {
    const u = v.e.unidades[id];
    if (u === undefined || (mem.movidas.get(id) ?? 0) >= IA.movimientosPorUnidad) continue;
    const aqui = sumar(v, aportesPosicion(v, plan, p, u, u.posicion, false));
    const unidad: Puntuada[] = [];
    for (const a of lista) {
      const ap = aportesPosicion(v, plan, p, u, a.destino, true);
      const puntaje = sumar(v, ap) - aqui - IA.costoMoverse; // quedarse quieto si casi da igual
      if (puntaje <= IA.puntajeMinimo) continue;
      const principal = ap.reduce<Aporte | null>((m, x) => (m === null || x[1] * v.pers.pesos[x[0]] > m[1] * v.pers.pesos[m[0]] ? x : m), null);
      unidad.push({ accion: a, puntaje, motivo: `Mover ${u.tipo} (${principal?.[0] ?? 'mover'})` });
    }
    // Recorte del contrato: a lo sumo ~12 destinos por unidad (los que más valen).
    unidad.sort((x, y) => y.puntaje - x.puntaje);
    salida.push(...unidad.slice(0, IA.destinosPorUnidad));
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Atacar
// ---------------------------------------------------------------------------

function puntuarAtaque(v: Vista, plan: Plan, p: Paso, a: AccionAtacar): Puntuada | null {
  const prev = v.motor.preverCombate(v.e, a.unidad, a.objetivo);
  if (!prev.posible) return null;
  let valor = IA.valorDano * prev.danoHecho - (prev.aDistancia ? 0 : IA.valorDanoRecibido * prev.danoRecibido);
  let dueno: string | null = null;
  let motivo = 'Atacar';
  let contraObjetivo = false; // ¿pega a la ciudad de la campaña ya lista para el asalto?
  if (prev.objetivo.clase === 'unidad') {
    const o = v.e.unidades[prev.objetivo.unidad];
    dueno = o?.dueno ?? null;
    // Defensores alrededor de la ciudad del asalto: hay que abrirse paso.
    if (o !== undefined && p.campana !== null && p.campana.listo && distancia(o.posicion, p.campana.objetivo) <= IA.campana.radioReunion) {
      contraObjetivo = true;
      valor += IA.campana.bonoDanoObjetivo * prev.danoHecho;
    }
    if (prev.muereDefensor && o !== undefined) {
      valor += IA.valorMatar * (0.5 + fuerzaUnidad(v, o) / 20);
      motivo = 'Atacar y destruir una unidad';
    }
  } else {
    const c = v.e.ciudades[prev.objetivo.ciudad];
    dueno = c?.dueno ?? null;
    if (p.campana !== null && p.campana.listo && p.campana.ciudad === prev.objetivo.ciudad) {
      contraObjetivo = true;
      valor += IA.campana.bonoDanoObjetivo * prev.danoHecho;
    }
    if (prev.muereDefensor && prev.atacanteAvanza) {
      valor += c?.esCapitalOriginal === true ? IA.valorCapturarCapital : IA.valorCapturarCiudad;
      motivo = 'Tomar una ciudad';
    } else {
      motivo = 'Golpear una ciudad';
    }
  }
  if (prev.muereAtacante) valor -= IA.valorPerderUnidad;
  // Un ataque que deja al atacante casi muerto sin matar no conviene.
  // (En el asalto de la ciudad objetivo se castiga menos: cada golpe acerca la captura.)
  if (!prev.muereDefensor && !prev.aDistancia && prev.vidaFinalAtacante < 30) valor -= contraObjetivo ? 5 : 15;
  if (valor <= 0) return null;
  const aportes: Aporte[] = [['atacar', valor]];
  if (dueno !== null && plan.lideres.includes(dueno)) aportes.push(['frenar-lider', valor * 0.5]);
  return { accion: a, puntaje: sumar(v, aportes), motivo };
}

// ---------------------------------------------------------------------------
// Compras
// ---------------------------------------------------------------------------

/**
 * ¿Puede gastar `costo` sin bajar de la reserva? 'urgente' (defensa): basta tener el oro.
 * 'prioritaria' (colonos, militares en guerra): solo media reserva. Lo demás, si hace falta un colono, también guarda para él.
 */
function puedeGastar(v: Vista, p: Paso, costo: number, urgente: boolean, clase: 'normal' | 'prioritaria' = 'normal'): boolean {
  if (urgente) return v.j.oro >= costo;
  if (clase === 'prioritaria') return v.j.oro - costo >= p.reserva / 2;
  return v.j.oro - costo >= p.reserva + p.ahorroColono;
}

/** Fuerza para elegir qué militar comprar (la de distancia cuenta casi igual). */
function fuerzaCompra(datos: SoloLectura<DatosJuego>, tipo: string): number {
  const d = datos.unidades[tipo];
  if (d === undefined) return 0;
  return Math.max(d.fuerza, 0.9 * (d.fuerzaDistancia ?? 0));
}

function puntuarCompraUnidad(v: Vista, plan: Plan, p: Paso, a: AccionComprarUnidad, mejorFuerza: number): Puntuada | null {
  const datos = v.motor.datos;
  const def = datos.unidades[a.tipoUnidad];
  const c = v.e.ciudades[a.ciudad];
  if (def === undefined || c === undefined) return null;
  const costo = costoCompra(datos, v.e, v.yo, a.ciudad, 'unidad', a.tipoUnidad) ?? Infinity;
  const amenazada = (p.amenaza.get(a.ciudad) ?? 0) > 0;
  if (def.puedeFundar === true) {
    if (p.colonos >= p.colonosDeseados || !puedeGastar(v, p, costo, false, 'prioritaria')) return null;
    return { accion: a, puntaje: sumar(v, [['fundar', IA.valorColono]]), motivo: 'Comprar colono para fundar' };
  }
  if (def.clase === 'exploracion') {
    if (p.exploradores >= p.exploradoresDeseados || !puedeGastar(v, p, costo, false)) return null;
    return { accion: a, puntaje: sumar(v, [['explorar', IA.valorExplorador]]), motivo: 'Comprar explorador' };
  }
  if (def.clase === 'naval') {
    // Un barco para explorar el mar (si hay mar por descubrir); en guerra, uno armado.
    if (p.barcos >= 1 || !puedeGastar(v, p, costo, false)) return null;
    p.bordeAgua ??= bordeNiebla(v, true);
    if (p.bordeAgua.length === 0) return null;
    return { accion: a, puntaje: sumar(v, [['explorar', IA.valorBarco], ['puerto', IA.valorBarco * 0.3]]), motivo: 'Comprar barco' };
  }
  if (!esMilitar(def)) return null;
  const falta = p.militaresDeseados - p.militares;
  const sinGuardia = !p.guarnicion.has(indiceDeHex(v.m, c.posicion) ?? -1);
  const urgente = amenazada && sinGuardia;
  if (falta <= 0 && !urgente) return null;
  if (!puedeGastar(v, p, costo, urgente, v.guerras.length > 0 ? 'prioritaria' : 'normal')) return null;
  const calidad = mejorFuerza > 0 ? fuerzaCompra(datos, a.tipoUnidad) / mejorFuerza : 1;
  // En guerra conviene cuerpo a cuerpo (solo ese captura ciudades).
  const tipoGuerra = v.guerras.length > 0 && def.clase === 'cuerpo-a-cuerpo' ? 1.1 : 1;
  // Con campaña: comprar en la ciudad más cercana al objetivo (menos marcha) y sumar algo de
  // distancia (ablandan la ciudad sin recibir daño) si hay pocas.
  let frente = 1;
  if (p.campana !== null) {
    if (a.ciudad === p.ciudadFrente) frente *= 1.1;
    if (def.clase === 'distancia' && p.aDistancia < IA.campana.fraccionDistancia * Math.max(1, p.militares)) frente *= IA.campana.bonoDistancia;
  }
  const aportes: Aporte[] = [['comprar-militar', IA.valorMilitar * calidad * calidad * tipoGuerra * frente * (1 + 0.15 * Math.min(4, Math.max(0, falta)))]];
  if (amenazada) aportes.push(['defender', IA.valorMilitar * 0.6]);
  if (plan.lideres.length > 0) aportes.push(['frenar-lider', IA.valorMilitar * 0.3]);
  return { accion: a, puntaje: sumar(v, aportes), motivo: `Comprar ${def.nombre}` };
}

function rindePorOro(p: Paso, valorPorTurno: number, costo: number): number {
  return (valorPorTurno * Math.min(p.quedan, IA.horizonteRendimiento)) / Math.max(1, costo) * IA.escalaRendimiento;
}

function puntuarCompraEdificio(v: Vista, plan: Plan, p: Paso, a: AccionComprarEdificio): Puntuada | null {
  const datos = v.motor.datos;
  const def = datos.edificios[a.edificio];
  if (def === undefined) return null;
  const costo = costoCompra(datos, v.e, v.yo, a.ciudad, 'edificio', a.edificio) ?? Infinity;
  const amenazada = (p.amenaza.get(a.ciudad) ?? 0) > 0;
  if (!puedeGastar(v, p, costo, amenazada && (def.efectos ?? []).some((x) => x.tipo === 'defensa-ciudad'))) return null;
  let porTurno = valorRendimiento(def.rendimiento ?? {});
  const aportes: Aporte[] = [];
  for (const ef of def.efectos ?? []) {
    if (ef.tipo === 'defensa-ciudad') aportes.push(['defender', IA.valorMuralla * (amenazada ? 2 : v.guerras.length > 0 ? 0.8 : 0.25)]);
    else if (ef.tipo === 'porcentaje-rendimiento') porTurno += (ef.porcentaje / 100) * 8;
    else if (ef.tipo === 'experiencia-inicial') aportes.push(['comprar-militar', 4]);
    else if (ef.tipo === 'rendimiento-ciudad') porTurno += valorRendimiento(ef.extra);
  }
  aportes.push(['edificios', rindePorOro(p, porTurno, costo)]);
  if (def.puerto === true) {
    // Puerto: barcos y conexión por mar (si la ciudad no está unida a la capital y la capital tiene agua).
    const capId = capitalDe(v.e, v.yo);
    const unida = a.ciudad === capId || ciudadesConectadas(datos, v.e, v.yo).includes(a.ciudad);
    const capitalConAgua = capId !== null && plan.conAgua.has(capId);
    let valor = IA.valorPuerto * 0.5;
    if (!unida && capitalConAgua) valor += IA.valorPuerto;
    if (a.ciudad === capId && v.misCiudades.some((c) => c.id !== capId && plan.conAgua.has(c.id))) valor += IA.valorPuerto * 0.5;
    aportes.push(['puerto', valor]);
  }
  const puntaje = sumar(v, aportes);
  return { accion: a, puntaje, motivo: `Comprar ${def.nombre}` };
}

function puntuarCompraMejora(v: Vista, plan: Plan, p: Paso, a: AccionComprarMejora): Puntuada | null {
  const datos = v.motor.datos;
  const def = datos.mejoras[a.mejora];
  const k = indiceDeHex(v.m, a.lugar.hex);
  if (def === undefined || k === null) return null;
  const cas = v.m.casillas[k]!;
  const ciudad = cas.ciudadDuena;
  const costo = costoCompra(datos, v.e, v.yo, ciudad, 'mejora', a.mejora) ?? Infinity;
  if (!puedeGastar(v, p, costo, false)) return null;
  let porTurno = valorRendimiento(def.rendimiento);
  let conRecurso = false;
  if (cas.recurso !== null) {
    const rec = datos.recursos[cas.recurso];
    if (rec !== undefined && rec.mejora === a.mejora) {
      porTurno += valorRendimiento(rec.rendimiento);
      conRecurso = true;
    }
  }
  const trabajada = plan.trabajadas.has(k);
  const factor = trabajada ? (conRecurso ? 1.3 : 1) : conRecurso ? 0.5 : 0.25;
  const valor = rindePorOro(p, porTurno, costo) * factor;
  return { accion: a, puntaje: sumar(v, [['mejoras', valor]]), motivo: `Poner ${def.nombre}${conRecurso ? ' en su recurso' : ''}` };
}

function puntuarCamino(v: Vista, plan: Plan, p: Paso, mem: MemoriaTurno, a: AccionConstruirCamino): Puntuada | null {
  if (mem.caminos >= IA.caminosPorTurno) return null;
  const k = indiceDeHex(v.m, a.lugar.hex);
  if (k === null) return null;
  const pos = plan.caminos.indexOf(k);
  if (pos === -1) return null;
  if (!puedeGastar(v, p, v.motor.datos.reglas.caminos.costoOro, false)) return null;
  const valor = IA.valorCamino * Math.max(0.4, 1 - 0.04 * pos);
  return { accion: a, puntaje: sumar(v, [['caminos', valor]]), motivo: 'Camino hacia la capital' };
}

// ---------------------------------------------------------------------------
// Investigación
// ---------------------------------------------------------------------------

/** Requisitos de requisitos… de una tecnología, con ella misma (memoria por datos). */
const cacheCierre = new WeakMap<object, Map<IdTecnologia, Set<IdTecnologia>>>();
function cierre(datos: SoloLectura<DatosJuego>, id: IdTecnologia): Set<IdTecnologia> {
  let porDatos = cacheCierre.get(datos);
  if (porDatos === undefined) {
    porDatos = new Map();
    cacheCierre.set(datos, porDatos);
  }
  const hecho = porDatos.get(id);
  if (hecho !== undefined) return hecho;
  const vistos = new Set<IdTecnologia>([id]);
  const pendientes = [id];
  while (pendientes.length > 0) {
    const t = datos.tecnologias[pendientes.pop()!];
    if (t === undefined) continue;
    for (const r of t.requisitos) {
      if (!vistos.has(r)) {
        vistos.add(r);
        pendientes.push(r);
      }
    }
  }
  porDatos.set(id, vistos);
  return vistos;
}

function puntuarInvestigar(v: Vista, plan: Plan, p: Paso, a: AccionInvestigar): Puntuada | null {
  if (v.j.investigacionActual !== null) return null; // ya hay una en curso: no se cambia
  const datos = v.motor.datos;
  const t = datos.tecnologias[a.tecnologia];
  if (t === undefined) return null;
  if (p.sugerencias === null) {
    p.sugerencias = new Map();
    const sug = v.motor.sugerirInvestigacion(v.e, v.yo);
    const max = Math.max(1, ...sug.map((s) => s.puntaje));
    for (const s of sug) p.sugerencias.set(s.tecnologia, s.puntaje / max);
  }
  const base = 1 + (p.sugerencias.get(a.tecnologia) ?? 0);
  const aportes: Aporte[] = [['investigar', base]];
  if (cierre(datos, datos.reglas.horizonte.tecnologiaRequerida).has(a.tecnologia)) aportes.push(['horizonte', 1]);
  const pueblo = datos.pueblos[v.j.pueblo];
  if (pueblo !== undefined && cierre(datos, pueblo.cumbre).has(a.tecnologia)) aportes.push(['investigar', 0.8]);
  if (a.tecnologia === datos.reglas.caminos.tecnologia) aportes.push(['caminos', 0.6]);
  const militares = (t.desbloquea.unidades ?? []).filter((u) => esMilitar(datos.unidades[u]) && datos.unidades[u]?.clase !== 'naval');
  if (militares.length > 0) aportes.push(['comprar-militar', 0.6]);
  if ((t.desbloquea.edificios ?? []).length > 0) aportes.push(['edificios', 0.3]);
  if ((t.desbloquea.mejoras ?? []).length > 0) aportes.push(['mejoras', 0.3]);
  if ((t.desbloquea.edificios ?? []).some((b) => datos.edificios[b]?.puerto === true) && plan.conAgua.size > 0) aportes.push(['puerto', 0.5]);
  // Más barata, antes (dividir por el costo relativo).
  const escala = IA.valorInvestigar / (1 + t.costo / 60);
  const ap = aportes.map(([f, x]): Aporte => [f, x * escala]);
  return { accion: a, puntaje: sumar(v, ap), motivo: `Investigar ${t.nombre}` };
}

// ---------------------------------------------------------------------------
// Todas
// ---------------------------------------------------------------------------

/**
 * Especialización de la próxima ciudad (contrato: Academia si va a Ciencia o es constructora;
 * Forja si es guerrera). Guerrera: la primera Forja, luego una Academia, luego Forjas.
 * Constructora: Academias (una Forja cada tres). Exploradora: alterna empezando por Academia.
 */
function especializacionDeseada(v: Vista): Especializacion {
  const nAcad = v.misCiudades.filter((c) => c.especializacion === 'academia').length;
  const nForja = v.misCiudades.filter((c) => c.especializacion === 'forja').length;
  if (v.j.personalidad === 'guerrera') return nForja === 0 || nAcad > 0 ? 'forja' : 'academia';
  if (v.j.personalidad === 'constructora') return nAcad <= 2 * nForja || nAcad === 0 ? 'academia' : 'forja';
  return nAcad <= nForja ? 'academia' : 'forja';
}

export function puntuarTodas(v: Vista, plan: Plan, mem: MemoriaTurno, acciones: readonly Accion[]): Puntuada[] {
  const datos = v.motor.datos;
  const p = prepararPaso(v, plan, mem);
  const salida: Puntuada[] = [];
  const movs: AccionMoverUnidad[] = [];
  // La mejor fuerza militar que puede comprar cada ciudad (para la calidad de la compra).
  const mejorFuerza = new Map<string, number>();
  for (const a of acciones) {
    if (a.tipo !== 'comprar-unidad') continue;
    const def = datos.unidades[a.tipoUnidad];
    if (!esMilitar(def) || def?.clase === 'naval') continue;
    mejorFuerza.set(a.ciudad, Math.max(mejorFuerza.get(a.ciudad) ?? 0, fuerzaCompra(datos, a.tipoUnidad)));
  }
  const quiereEsp = especializacionDeseada(v);

  for (const a of acciones) {
    let r: Puntuada | null = null;
    switch (a.tipo) {
      case 'mover-unidad':
        movs.push(a);
        break;
      case 'atacar':
        r = puntuarAtaque(v, plan, p, a);
        break;
      case 'fundar-ciudad': {
        const u = v.e.unidades[a.unidad];
        if (u === undefined) break;
        if (v.misCiudades.length === 0) {
          r = { accion: a, puntaje: sumar(v, [['fundar', IA.valorPrimeraCiudad]]), motivo: 'Fundar la capital' };
          break;
        }
        const k = indiceDeHex(v.m, u.posicion);
        const destino = p.destinoColono.get(u.id);
        const aqui = k === null ? undefined : p.valorSitio.get(k);
        const objetivo = destino === undefined ? undefined : p.valorSitio.get(destino);
        if (aqui !== undefined && aqui >= IA.sitioMinimo && (destino === k || objetivo === undefined || aqui >= objetivo - 3)) {
          r = { accion: a, puntaje: sumar(v, [['fundar', IA.valorFundar]]), motivo: 'Fundar una ciudad' };
        }
        break;
      }
      case 'comprar-unidad':
        r = puntuarCompraUnidad(v, plan, p, a, mejorFuerza.get(a.ciudad) ?? 0);
        break;
      case 'comprar-edificio':
        r = puntuarCompraEdificio(v, plan, p, a);
        break;
      case 'comprar-mejora':
        r = puntuarCompraMejora(v, plan, p, a);
        break;
      case 'construir-camino':
        r = puntuarCamino(v, plan, p, mem, a);
        break;
      case 'comprar-etapa-horizonte':
        r = { accion: a, puntaje: sumar(v, [['horizonte', IA.valorEtapaHorizonte]]), motivo: 'Comprar una etapa del Proyecto Horizonte' };
        break;
      case 'investigar':
        r = puntuarInvestigar(v, plan, p, a);
        break;
      case 'especializar':
        if (a.especializacion === quiereEsp) r = { accion: a, puntaje: sumar(v, [['edificios', IA.valorEspecializar]]), motivo: `Especializar en ${a.especializacion}` };
        break;
      case 'expandir-frontera': {
        const c = v.e.ciudades[a.ciudad];
        if (c !== undefined) r = { accion: a, puntaje: sumar(v, [['fundar', IA.valorExpandir * (1 + 0.1 * (3 - c.radioTerritorio))]]), motivo: 'Expandir la frontera' };
        break;
      }
      case 'avisar-guerra':
      case 'declarar-guerra': {
        const d = quiereGuerra(v, plan.lideres, a.contra);
        if (d.si) {
          const verbo = a.tipo === 'avisar-guerra' ? 'Avisar guerra' : 'Declarar guerra';
          r = { accion: a, puntaje: sumar(v, [[d.frenar ? 'frenar-lider' : 'atacar', IA.valorDiplomacia]]), motivo: `${verbo}: ${d.motivo}` };
        }
        break;
      }
      case 'proponer-paz': {
        const d = quierePaz(v, plan.lideres, a.a);
        if (d.si) r = { accion: a, puntaje: sumar(v, [['defender', IA.valorDiplomacia]]), motivo: d.motivo };
        break;
      }
      case 'responder-paz': {
        // Regla P5-7: una sola respuesta posible (la otra ni se considera, ni por error).
        const d = aceptaPaz(v, a.de);
        if (d.acepta === a.acepta) r = { accion: a, puntaje: IA.valorDiplomacia * 2, motivo: d.motivo };
        break;
      }
      case 'terminar-turno':
        break;
      default: {
        const sinCaso: never = a; // si la unión Accion crece, tsc avisa aquí
        void sinCaso;
      }
    }
    if (r !== null && r.puntaje > IA.puntajeMinimo) salida.push(r);
  }
  salida.push(...puntuarMovimientos(v, plan, p, mem, movs));
  // Mayor puntaje primero; empate: el orden de accionesValidas (sort estable).
  salida.sort((x, y) => y.puntaje - x.puntaje);
  return salida;
}
