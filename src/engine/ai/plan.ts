// Plan del turno: cuentas que la IA hace una vez (o al cambiar algo grande, como fundar) y que
// luego usa al puntuar cada candidata: sitios para fundar, caminos que quiere, casillas que
// trabajan sus ciudades y a quién hay que frenar. Todo con lo que su jugador sabe (vista.ts).
import { capitalDe, ciudadesConectadas, tieneCamino } from '../caminos.ts';
import { distancia, hexDeIndice, hexesEnRadio, indiceDeHex, vecinosEnMapa } from '../hex.ts';
import { rendimientoCasilla, rendimientoCiudad } from '../rendimiento.ts';
import { IA } from './constantes.ts';
import type { Vista } from './vista.ts';
import type { Casilla, IdJugador, Rendimiento, SoloLectura } from '../types.ts';

/** Bandas donde se puede fundar (contrato "Fundar": llano, colina o montaña). */
const BANDAS_FUNDAR: readonly string[] = ['llano', 'colina', 'montana'];

export interface Sitio {
  indice: number;
  valor: number;
}

export interface Plan {
  /** Sitios para fundar, de mayor a menor valor (ya con el castigo por lejanía). */
  sitios: Sitio[];
  /** Casillas (índice) donde quiere un camino, en el orden en que conviene hacerlas. */
  caminos: number[];
  /** Casillas que trabajan hoy sus ciudades (índices). */
  trabajadas: Set<number>;
  /** Pueblos a frenar (cerca de ganar por dominio o ciencia, conocidos). */
  lideres: IdJugador[];
  /** Ciudades propias (id) con agua en su territorio. */
  conAgua: Set<string>;
}

/** Valor de un rendimiento con los pesos de constantes.ts (comida, oro, ciencia, cultura). */
export function valorRendimiento(r: Partial<Rendimiento>): number {
  const p = IA.valorRecurso;
  return (r.comida ?? 0) * p.comida + (r.oro ?? 0) * p.oro + (r.ciencia ?? 0) * p.ciencia + (r.cultura ?? 0) * p.cultura;
}

function esAgua(v: Vista, cas: SoloLectura<Casilla>): boolean {
  return v.motor.datos.terrenos[cas.terreno]?.esAgua ?? true;
}

/** Valor de una casilla vista como parte de una ciudad futura (con el potencial de su recurso). */
function valorCasillaSitio(v: Vista, cas: SoloLectura<Casilla>): number {
  const datos = v.motor.datos;
  let val = valorRendimiento(rendimientoCasilla(datos, cas, v.j));
  if (cas.recurso !== null && cas.mejora === null) {
    const rec = datos.recursos[cas.recurso];
    if (rec !== undefined) val += 0.6 * valorRendimiento(rec.rendimiento);
  }
  return val;
}

/** Sitios válidos para fundar (lo que el jugador sabe) con su valor. */
export function calcularSitios(v: Vista): Sitio[] {
  const datos = v.motor.datos;
  const m = v.m;
  const minimo = datos.reglas.distanciaMinimaCiudades;
  // Lo que bloquea un sitio: ciudades conocidas (propias y ajenas) y asentamientos vistos.
  const bloqueos = [...v.misCiudades.map((c) => c.posicion), ...v.ciudadesAjenas.map((c) => c.posicion)];
  m.casillas.forEach((cas, i) => {
    if (cas.asentamiento !== null && (v.niebla[i] ?? 0) >= 1) bloqueos.push(cas.hex);
  });
  const capital = v.misCiudades.find((c) => c.id === v.j.capitalOriginal) ?? v.misCiudades[0] ?? null;
  const origen = capital?.posicion ?? v.j.inicio.hex;
  const castigo = v.j.personalidad === 'exploradora' ? IA.castigoLejaniaSitio / 2 : IA.castigoLejaniaSitio;
  const salida: Sitio[] = [];
  for (let i = 0; i < m.casillas.length; i++) {
    if ((v.niebla[i] ?? 0) === 0) continue;
    const cas = m.casillas[i]!;
    const t = datos.terrenos[cas.terreno];
    if (t === undefined || t.esAgua || !t.transitable) continue;
    if (!BANDAS_FUNDAR.includes(t.generacion?.banda ?? '')) continue;
    if (cas.dueno !== null && cas.dueno !== v.yo) continue;
    if (cas.asentamiento !== null) continue;
    if (bloqueos.some((b) => distancia(b, cas.hex) < minimo)) continue;
    let valor = 0;
    let agua = false;
    for (const h of hexesEnRadio(cas.hex, IA.radioSitio)) {
      const k = indiceDeHex(m, h);
      if (k === null) continue;
      const d = distancia(h, cas.hex);
      const peso = d === 0 ? 0.5 : d === 1 ? 1 : 0.6;
      if ((v.niebla[k] ?? 0) === 0) {
        valor += 1.5 * peso; // por descubrir: un valor medio
        continue;
      }
      const otra = m.casillas[k]!;
      if (otra.dueno !== null && otra.dueno !== v.yo) continue;
      if (d === 1 && esAgua(v, otra)) agua = true;
      valor += valorCasillaSitio(v, otra) * peso;
    }
    if (cas.rio) valor += 1.5;
    if (agua) valor += 1;
    if (capital !== null || v.misCiudades.length > 0) valor -= castigo * distancia(origen, cas.hex);
    salida.push({ indice: i, valor });
  }
  // Orden: valor (mayor primero), empate por índice (sort de JS es estable).
  salida.sort((a, b) => b.valor - a.valor || a.indice - b.indice);
  return salida.slice(0, 40);
}

/**
 * Caminos que quiere: para cada ciudad suya que no está conectada a la capital, la ruta por su
 * territorio (tierra) que pide MENOS caminos nuevos (búsqueda 0-1: pasar por casilla con camino
 * cuesta 0, sin camino 1). Si es guerrera y está en guerra, también desde la capital hacia la
 * ciudad enemiga conocida más cercana (solo el tramo dentro de su territorio).
 */
export function calcularCaminos(v: Vista): number[] {
  const datos = v.motor.datos;
  const e = v.e;
  if (!v.j.tecnologiasConocidas.includes(datos.reglas.caminos.tecnologia)) return [];
  const capId = capitalDe(e, v.yo);
  if (capId === null) return [];
  const cap = e.ciudades[capId]!;
  const m = v.m;
  const n = m.casillas.length;
  const inicio = indiceDeHex(m, cap.posicion);
  if (inicio === null) return [];
  const conCamino = (i: number): boolean => tieneCamino(e, { mundo: m.id, hex: m.casillas[i]!.hex });
  const transitable = (i: number): boolean => {
    const cas = m.casillas[i]!;
    return cas.dueno === v.yo && !esAgua(v, cas);
  };
  // Búsqueda 0-1 desde la capital (deque con dos puntas ≈ collections.deque).
  const costo = new Array<number>(n).fill(Infinity);
  const padre = new Array<number>(n).fill(-1);
  const cola: number[] = [inicio];
  costo[inicio] = 0;
  let cabeza = 0;
  const frente: number[] = []; // los de costo 0 se atienden antes (pila al frente)
  while (frente.length > 0 || cabeza < cola.length) {
    const i = frente.length > 0 ? frente.pop()! : cola[cabeza++]!;
    for (const h of vecinosEnMapa(m, m.casillas[i]!.hex)) {
      const k = indiceDeHex(m, h)!;
      if (!transitable(k)) continue;
      const paso = conCamino(k) ? 0 : 1;
      if (costo[i]! + paso < costo[k]!) {
        costo[k] = costo[i]! + paso;
        padre[k] = i;
        if (paso === 0) frente.push(k);
        else cola.push(k);
      }
    }
  }
  const conectadas = new Set(ciudadesConectadas(datos, e, v.yo));
  const deseados: number[] = [];
  const agregarRuta = (destino: number): void => {
    const ruta: number[] = [];
    for (let k = destino; k !== -1 && k !== inicio; k = padre[k]!) ruta.push(k);
    ruta.reverse(); // desde la capital hacia afuera
    for (const k of ruta) if (!conCamino(k) && !deseados.includes(k)) deseados.push(k);
  };
  // Más cercanas primero (menos caminos), para conectar algo cuanto antes.
  const pendientes = v.misCiudades
    .filter((c) => c.id !== capId && !conectadas.has(c.id) && c.mundo === m.id)
    .map((c) => indiceDeHex(m, c.posicion)!)
    .filter((k) => costo[k]! < Infinity)
    .sort((a, b) => costo[a]! - costo[b]! || a - b);
  for (const k of pendientes) agregarRuta(k);
  // Guerrera en guerra: hacia la ciudad enemiga más cercana (hasta el borde de su territorio).
  if (v.j.personalidad === 'guerrera' && v.guerras.length > 0) {
    const enemigas = v.ciudadesAjenas.filter((c) => v.guerras.includes(c.dueno));
    if (enemigas.length > 0) {
      let mejor = -1;
      let mejorD = Infinity;
      for (let k = 0; k < n; k++) {
        if (costo[k] === Infinity) continue;
        const d = Math.min(...enemigas.map((c) => distancia(c.posicion, m.casillas[k]!.hex)));
        if (d < mejorD) {
          mejorD = d;
          mejor = k;
        }
      }
      if (mejor !== -1) agregarRuta(mejor);
    }
  }
  return deseados;
}

/**
 * A quién frenar: otros conocidos con "cerca" en dominio o ciencia (datos públicos). Además, en
 * ciencia, al que le falta UNA etapa del Horizonte: con umbralCerca 0.75 y metas de 2 o 3 etapas, la
 * cuenta entera del contrato solo marca "cerca" cuando ya ganó, y entonces es tarde para frenarlo.
 */
export function calcularLideres(v: Vista): IdJugador[] {
  if (!v.dif.frenaLider) return [];
  const prog = v.motor.progresoVictorias(v.e);
  const salida: IdJugador[] = [];
  for (const o of v.e.ordenJugadores) {
    if (o === v.yo || v.e.jugadores[o]!.eliminado || !v.j.conocidos.includes(o)) continue;
    const p = prog[o];
    if (p === undefined) continue;
    const meta = v.motor.datos.reglasPorTamano[v.e.tamano].etapasHorizonte;
    const faltaUna = meta >= 2 && (p.ciencia?.fraccion ?? 0) * meta >= meta - 1 - 1e-9;
    if (p.dominio?.cerca === true || p.ciencia?.cerca === true || faltaUna) salida.push(o);
  }
  return salida;
}

export function calcularPlan(v: Vista): Plan {
  const datos = v.motor.datos;
  const trabajadas = new Set<number>();
  const conAgua = new Set<string>();
  for (const c of v.misCiudades) {
    for (const h of rendimientoCiudad(datos, v.e, c.id).casillasTrabajadas) {
      const k = indiceDeHex(v.m, h);
      if (k !== null) trabajadas.add(k);
    }
    for (const h of hexesEnRadio(c.posicion, c.radioTerritorio)) {
      const k = indiceDeHex(v.m, h);
      if (k === null) continue;
      const cas = v.m.casillas[k]!;
      if (cas.ciudadDuena === c.id && esAgua(v, cas)) conAgua.add(c.id);
    }
  }
  return { sitios: calcularSitios(v), caminos: calcularCaminos(v), trabajadas, lideres: calcularLideres(v), conAgua };
}

/** Casillas a distancia ≤ r con niebla 0 alrededor de h (lo que descubriría al llegar). */
export function porDescubrir(v: Vista, h: { q: number; r: number }, r: number): number {
  let n = 0;
  for (const x of hexesEnRadio(h, r)) {
    const k = indiceDeHex(v.m, x);
    if (k !== null && (v.niebla[k] ?? 0) === 0) n++;
  }
  return n;
}

/** Borde de lo conocido: casillas con niebla 0 que tocan una con niebla ≥ 1 (hacia allá se explora). */
export function bordeNiebla(v: Vista, agua: boolean | null): number[] {
  const m = v.m;
  const salida: number[] = [];
  for (let i = 0; i < m.casillas.length; i++) {
    if ((v.niebla[i] ?? 0) !== 0) continue;
    const vecinas = vecinosEnMapa(m, hexDeIndice(m, i));
    // Solo cuenta si se llega por una casilla conocida del tipo que sirve (tierra o agua).
    const ok = vecinas.some((h) => {
      const k = indiceDeHex(m, h)!;
      if ((v.niebla[k] ?? 0) === 0) return false;
      if (agua === null) return true;
      return esAgua(v, m.casillas[k]!) === agua;
    });
    if (ok) salida.push(i);
  }
  return salida;
}

