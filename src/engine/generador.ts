// Generador del mapa "origen" (docs/contratos.md, "Generación del mapa", pasos 1–9).
// Todo el azar sale del rng que se recibe; la función devuelve el rng avanzado.
// Los números de reglas salen de datos.reglas.generacion y datos.reglasPorTamano; los terrenos se
// eligen solo por `DefTerreno.generacion` (aquí no hay ningún id de terreno escrito a mano).
//
// Las únicas constantes propias son las del método de ruido (forma de las manchas de altura,
// clima y humedad). El contrato deja ese método a motor; no son costos ni rendimientos.
import { aleatorio, enteroAleatorio } from './aleatorio.ts';
import { distancia, hexAPixel, hexDeIndice, hexesEnRadio, indiceDeHex, vecinosEnMapa } from './hex.ts';
import { nombreDeLista } from './nombres.ts';
import { nieblaInicial } from './niebla.ts';
import type {
  BandaAltura,
  Casilla,
  Clima,
  DatosJuego,
  DefRecurso,
  DefTerreno,
  DimensionesMapa,
  EstadoAleatorio,
  Hex,
  IdJugador,
  IdRecurso,
  IdTerreno,
  Mundo,
  Punto2D,
  SoloLectura,
  TamanoMapa,
  Vestigio,
} from './types.ts';

// ---------------------------------------------------------------------------
// Constantes del método de ruido (no son reglas del juego)
// ---------------------------------------------------------------------------

/**
 * Ruido de valor por octavas: una red de números al azar cada `escala` unidades (radio de
 * casilla = 1) que se interpola suave. Las octavas grandes hacen continentes; las chicas, detalle.
 */
const OCTAVAS: readonly { readonly escala: number; readonly peso: number }[] = [
  { escala: 8, peso: 0.55 },
  { escala: 4, peso: 0.3 },
  { escala: 2, peso: 0.15 },
];
/** Cuánto baja la altura cerca del borde (así el borde tiende a ser mar, como una mesa). */
const PESO_BORDE = 0.3;
/** Ancho de esa caída, como fracción de la mitad del mapa (0..1). */
const ANCHO_BORDE = 0.35;
/** Cuánto pesa la latitud en la temperatura (el resto es ruido). */
const PESO_LATITUD = 0.7;

/** Orden fijo de los premios de vestigio (no se usa el orden de claves del objeto). */
const TIPOS_VESTIGIO: readonly Vestigio['tipo'][] = ['oro', 'ciencia', 'unidad'];
const BANDAS: readonly BandaAltura[] = ['agua-profunda', 'costa', 'llano', 'colina', 'montana'];
/** Bandas donde puede estar una casilla de inicio. */
const BANDAS_INICIO: readonly BandaAltura[] = ['llano', 'colina'];

function esBandaDeInicio(t: SoloLectura<DefTerreno>): boolean {
  const banda = t.generacion?.banda; // `?.` ≈ "si generacion es None, da undefined sin fallar"
  return banda !== undefined && BANDAS_INICIO.includes(banda);
}

// ---------------------------------------------------------------------------
// Entrada y salida
// ---------------------------------------------------------------------------

export interface JugadorParaMapa {
  readonly id: IdJugador;
  /** DefPueblo.terrenosOrigen (vacío = cualquier tierra). */
  readonly terrenosOrigen: readonly IdTerreno[];
}

export interface MapaGenerado {
  mundo: Mundo;
  /** Uno por jugador, en el mismo orden recibido. */
  inicios: Hex[];
  rng: EstadoAleatorio;
}

type Datos = SoloLectura<DatosJuego>;
type Terreno = SoloLectura<DefTerreno>;
type Recurso = SoloLectura<DefRecurso>;

/** Lo que no cambia entre intentos: datos ya ordenados y tablas precalculadas. */
interface Contexto {
  readonly datos: Datos;
  readonly tamano: TamanoMapa;
  readonly dim: DimensionesMapa;
  readonly total: number;
  readonly jugadores: readonly JugadorParaMapa[];
  /** Candidatos por banda y clima (clave "banda|clima"; el agua usa "banda|"). */
  readonly candidatos: ReadonlyMap<string, readonly Terreno[]>;
  /** Recursos que se reparten, ordenados por id. */
  readonly recursos: readonly Recurso[];
}

/**
 * Genera el mundo "origen". Reintenta (sin reiniciar el rng) hasta
 * reglas.generacion.intentosGeneracion veces; si ninguno sirve, lanza Error en español.
 */
export function generarMundo(
  datos: Datos,
  tamano: TamanoMapa,
  jugadores: readonly JugadorParaMapa[],
  rngInicial: EstadoAleatorio,
): MapaGenerado {
  const ctx = prepararContexto(datos, tamano, jugadores);
  const intentos = datos.reglas.generacion.intentosGeneracion;
  let rng = rngInicial;
  let ultimoMotivo = '';
  for (let intento = 1; intento <= intentos; intento++) {
    const r = intentarMapa(ctx, rng);
    rng = r.rng;
    if (r.ok) {
      const g = datos.reglas.generacion;
      const niebla: Record<IdJugador, Mundo['niebla'][string]> = {};
      jugadores.forEach((j, k) => {
        niebla[j.id] = nieblaInicial(ctx.dim, r.inicios[k]!, g.radioVisionInicial);
      });
      const mundo: Mundo = {
        id: 'origen',
        nombre: 'Origen',
        clase: 'origen',
        ancho: ctx.dim.ancho,
        alto: ctx.dim.alto,
        casillas: r.casillas,
        niebla,
      };
      return { mundo, inicios: r.inicios, rng };
    }
    ultimoMotivo = r.motivo;
  }
  throw new Error(
    `No se pudo generar un mapa ${tamano} válido en ${intentos} intentos. Último motivo: ${ultimoMotivo}`,
  );
}

// ---------------------------------------------------------------------------
// Preparación y validación de datos
// ---------------------------------------------------------------------------

/** Claves de un Record ordenadas (orden de texto simple, igual en Node y Safari). */
function clavesOrdenadas(obj: object): string[] {
  return Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function fraccionValida(x: number): boolean {
  return Number.isFinite(x) && x >= 0 && x <= 1;
}

function prepararContexto(datos: Datos, tamano: TamanoMapa, jugadores: readonly JugadorParaMapa[]): Contexto {
  const t = datos.reglasPorTamano[tamano];
  const g = datos.reglas.generacion;
  if (!Number.isInteger(t.ancho) || !Number.isInteger(t.alto) || t.ancho < 2 || t.alto < 2) {
    throw new Error(`Tamaño de mapa inválido en reglasPorTamano.${tamano}: ${t.ancho}×${t.alto}.`);
  }
  const fracciones = { fraccionAgua: g.fraccionAgua, fraccionMontana: g.fraccionMontana, fraccionColina: g.fraccionColina,
    fraccionFrio: g.fraccionFrio, fraccionSeco: g.fraccionSeco, fraccionHumedo: g.fraccionHumedo, densidadRecursos: g.densidadRecursos };
  for (const [nombre, valor] of Object.entries(fracciones)) {
    if (!fraccionValida(valor)) throw new Error(`reglas.generacion.${nombre} debe estar entre 0 y 1 (vale ${valor}).`);
  }
  if (!Number.isInteger(g.intentosGeneracion) || g.intentosGeneracion < 1) {
    throw new Error(`reglas.generacion.intentosGeneracion debe ser un entero ≥ 1 (vale ${g.intentosGeneracion}).`);
  }
  if (t.asentamientosLibres > 0 && g.nombresAsentamientos.length === 0) {
    throw new Error('reglas.generacion.nombresAsentamientos está vacío y el mapa pide asentamientos libres.');
  }
  if (t.vestigios > 0 && TIPOS_VESTIGIO.every((tipo) => !(g.pesosVestigio[tipo] > 0))) {
    throw new Error('reglas.generacion.pesosVestigio no tiene ningún peso mayor que 0.');
  }

  // Terrenos que genera el mapa, en orden de id.
  const generables = clavesOrdenadas(datos.terrenos)
    .map((id) => datos.terrenos[id]!)
    .filter((d) => d.generacion !== undefined);
  const climas: readonly Clima[] = ['frio', 'templado', 'seco', 'humedo'];
  const candidatos = new Map<string, readonly Terreno[]>();
  for (const banda of BANDAS) {
    const deBanda = generables.filter((d) => d.generacion!.banda === banda && d.frecuencia > 0);
    if (deBanda.length === 0) {
      throw new Error(`Ningún terreno de los datos sale en la banda '${banda}' (falta generacion.banda o frecuencia > 0).`);
    }
    if (banda === 'agua-profunda' || banda === 'costa') {
      candidatos.set(`${banda}|`, deBanda);
    } else {
      for (const clima of climas) {
        const conClima = deBanda.filter((d) => d.generacion!.climas === undefined || d.generacion!.climas.includes(clima));
        // Si ninguno calza con el clima, entre todos los de la banda (contrato, paso 4).
        candidatos.set(`${banda}|${clima}`, conClima.length > 0 ? conClima : deBanda);
      }
    }
  }

  const recursos = clavesOrdenadas(datos.recursos)
    .map((id) => datos.recursos[id]!)
    .filter((r) => r.categoria !== 'natural-unico' && r.frecuencia > 0 && r.terrenos.length > 0);

  return {
    datos,
    tamano,
    dim: { ancho: t.ancho, alto: t.alto },
    total: t.ancho * t.alto,
    jugadores,
    candidatos,
    recursos,
  };
}

// ---------------------------------------------------------------------------
// Utilidades de azar y orden
// ---------------------------------------------------------------------------

/** Elige uno con probabilidad proporcional a su peso. Requiere al menos un peso > 0. */
function elegirPonderado<T>(
  rng: EstadoAleatorio,
  opciones: readonly T[],
  peso: (x: T) => number,
): { elegido: T; rng: EstadoAleatorio } {
  let total = 0;
  for (const o of opciones) total += Math.max(0, peso(o));
  const s = aleatorio(rng);
  const objetivo = s.valor * total;
  let acumulado = 0;
  let ultimoValido: T | undefined;
  for (const o of opciones) {
    const p = Math.max(0, peso(o));
    if (p <= 0) continue;
    ultimoValido = o;
    acumulado += p;
    if (objetivo < acumulado) return { elegido: o, rng: s.rng };
  }
  // Solo se llega aquí por redondeo (objetivo ≈ total): se queda el último con peso.
  if (ultimoValido === undefined) throw new Error('Sorteo ponderado sin ninguna opción con peso.');
  return { elegido: ultimoValido, rng: s.rng };
}

/** Elige uno al azar con la misma probabilidad. */
function elegirUniforme<T>(rng: EstadoAleatorio, opciones: readonly T[]): { elegido: T; rng: EstadoAleatorio } {
  const s = enteroAleatorio(rng, 0, opciones.length - 1);
  return { elegido: opciones[s.valor]!, rng: s.rng };
}

/**
 * Índices ordenados por `clave` (ascendente o descendente); empate → índice menor primero
 * (así la "fracción más baja/alta" es determinista, como pide ReglasGeneracion).
 */
function ordenarPor(indices: readonly number[], clave: readonly number[], ascendente: boolean): number[] {
  return [...indices].sort((a, b) => {
    const d = ascendente ? clave[a]! - clave[b]! : clave[b]! - clave[a]!;
    return d !== 0 ? d : a - b;
  });
}

function cantidad(fraccion: number, n: number): number {
  return Math.min(n, Math.max(0, Math.round(fraccion * n)));
}

// ---------------------------------------------------------------------------
// Paso 1: ruido
// ---------------------------------------------------------------------------

function suave(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Lleva los valores a 0..1 (mínimo → 0, máximo → 1). */
function normalizar(valores: number[]): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (const v of valores) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const rango = max - min;
  return valores.map((v) => (rango > 0 ? (v - min) / rango : 0.5));
}

/** Ruido de valor suave en cada punto, 0..1. Consume rng para llenar las redes. */
function campoRuido(rngInicial: EstadoAleatorio, puntos: readonly Punto2D[]): { valores: number[]; rng: EstadoAleatorio } {
  let rng = rngInicial;
  let maxX = 0;
  let maxY = 0;
  for (const p of puntos) {
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const valores = new Array<number>(puntos.length).fill(0);
  for (const oct of OCTAVAS) {
    const columnas = Math.floor(maxX / oct.escala) + 2;
    const filas = Math.floor(maxY / oct.escala) + 2;
    const red: number[] = [];
    for (let k = 0; k < columnas * filas; k++) {
      const s = aleatorio(rng);
      red.push(s.valor);
      rng = s.rng;
    }
    puntos.forEach((p, i) => {
      const gx = p.x / oct.escala;
      const gy = p.y / oct.escala;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = suave(gx - x0);
      const ty = suave(gy - y0);
      const v = (x: number, y: number): number => red[y * columnas + x]!;
      const arriba = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * tx;
      const abajo = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * tx;
      valores[i] = valores[i]! + oct.peso * (arriba + (abajo - arriba) * ty);
    });
  }
  return { valores: normalizar(valores), rng };
}

// ---------------------------------------------------------------------------
// Un intento completo (pasos 1–8)
// ---------------------------------------------------------------------------

type ResultadoIntento =
  | { ok: true; casillas: Casilla[]; inicios: Hex[]; rng: EstadoAleatorio }
  | { ok: false; motivo: string; rng: EstadoAleatorio };

function intentarMapa(ctx: Contexto, rngInicial: EstadoAleatorio): ResultadoIntento {
  let rng = rngInicial;
  const { datos, dim, total } = ctx;
  const g = datos.reglas.generacion;
  const t = datos.reglasPorTamano[ctx.tamano];
  const todos = Array.from({ length: total }, (_, i) => i); // ≈ list(range(total))
  const hexes = todos.map((i) => hexDeIndice(dim, i));
  const columnaDe = (i: number): number => i % dim.ancho;
  const filaDe = (i: number): number => Math.floor(i / dim.ancho);

  // --- Paso 1: altura, temperatura y humedad (0..1) ---
  const puntos = hexes.map((h) => hexAPixel(h, 1));
  const rAltura = campoRuido(rng, puntos);
  rng = rAltura.rng;
  const rTemp = campoRuido(rng, puntos);
  rng = rTemp.rng;
  const rHumedad = campoRuido(rng, puntos);
  rng = rHumedad.rng;
  const altura = todos.map((i) => {
    const u = columnaDe(i) / (dim.ancho - 1);
    const v = filaDe(i) / (dim.alto - 1);
    const haciaCentro = Math.min(u, 1 - u, v, 1 - v) * 2; // 0 en el borde, 1 en el centro
    const borde = suave(Math.min(1, haciaCentro / ANCHO_BORDE));
    return (1 - PESO_BORDE) * rAltura.valores[i]! + PESO_BORDE * borde;
  });
  const temperatura = todos.map((i) => {
    const v = filaDe(i) / (dim.alto - 1);
    const latitud = 1 - Math.abs(2 * v - 1); // 0 en la fila 0 y la última, 1 en el medio
    return PESO_LATITUD * latitud + (1 - PESO_LATITUD) * rTemp.valores[i]!;
  });
  const humedad = rHumedad.valores;

  // --- Paso 2: bandas de altura por orden ---
  const banda = new Array<BandaAltura>(total).fill('llano');
  const porAltura = ordenarPor(todos, altura, true);
  const nAgua = cantidad(g.fraccionAgua, total);
  const esAguaBanda = new Array<boolean>(total).fill(false);
  for (const i of porAltura.slice(0, nAgua)) esAguaBanda[i] = true;
  const tierra = todos.filter((i) => !esAguaBanda[i]);
  if (tierra.length === 0) return { ok: false, motivo: 'el mapa quedó sin tierra', rng };
  for (const i of todos) {
    if (!esAguaBanda[i]) continue;
    const tocaTierra = vecinosEnMapa(dim, hexes[i]!).some((h) => !esAguaBanda[indiceDeHex(dim, h)!]);
    banda[i] = tocaTierra ? 'costa' : 'agua-profunda';
  }
  const tierraPorAltura = ordenarPor(tierra, altura, false);
  const nMontana = cantidad(g.fraccionMontana, tierra.length);
  const nColina = Math.min(tierra.length - nMontana, cantidad(g.fraccionColina, tierra.length));
  tierraPorAltura.forEach((i, k) => {
    banda[i] = k < nMontana ? 'montana' : k < nMontana + nColina ? 'colina' : 'llano';
  });

  // --- Paso 3: clima de la tierra por orden ---
  const clima = new Array<Clima>(total).fill('templado');
  const nFrio = cantidad(g.fraccionFrio, tierra.length);
  const porFrio = ordenarPor(tierra, temperatura, true);
  const frias = new Set(porFrio.slice(0, nFrio)); // Set solo para calcular; no va al estado
  for (const i of frias) clima[i] = 'frio';
  const restantes = tierra.filter((i) => !frias.has(i));
  const nSeco = Math.min(restantes.length, cantidad(g.fraccionSeco, tierra.length));
  const porSequedad = ordenarPor(restantes, humedad, true);
  const secas = new Set(porSequedad.slice(0, nSeco));
  for (const i of secas) clima[i] = 'seco';
  const sinSeco = restantes.filter((i) => !secas.has(i));
  const nHumedo = Math.min(sinSeco.length, cantidad(g.fraccionHumedo, tierra.length));
  for (const i of ordenarPor(sinSeco, humedad, false).slice(0, nHumedo)) clima[i] = 'humedo';

  // --- Paso 4: terreno por banda + clima, con frecuencia como peso ---
  const terreno: Terreno[] = [];
  for (const i of todos) {
    const b = banda[i]!;
    const clave = esAguaBanda[i] ? `${b}|` : `${b}|${clima[i]!}`;
    const r = elegirPonderado(rng, ctx.candidatos.get(clave)!, (d) => d.frecuencia);
    rng = r.rng;
    terreno.push(r.elegido);
  }
  const esTierra = (i: number): boolean => !terreno[i]!.esAgua;
  const esTierraTransitable = (i: number): boolean => esTierra(i) && terreno[i]!.transitable;
  const indicesVecinos = (i: number): number[] => vecinosEnMapa(dim, hexes[i]!).map((h) => indiceDeHex(dim, h)!);

  // --- Paso 5: ríos ---
  const rio = new Array<boolean>(total).fill(false);
  for (let intento = 0; intento < t.rios; intento++) {
    const nacientes = todos.filter((i) => esTierra(i) && !rio[i] && (banda[i] === 'colina' || banda[i] === 'montana'));
    if (nacientes.length === 0) break;
    const e = elegirUniforme(rng, nacientes);
    rng = e.rng;
    const camino = [e.elegido];
    const enCamino = new Set(camino);
    while (camino.length < g.largoMaximoRio) {
      const actual = camino[camino.length - 1]!;
      const vec = indicesVecinos(actual);
      // Termina al tocar agua u otro río.
      if (vec.some((j) => !esTierra(j) || rio[j])) break;
      // Baja a la vecina más baja (empate: la primera en el orden de `vecinos`).
      let siguiente: number | null = null;
      for (const j of vec) {
        if (enCamino.has(j)) continue;
        if (siguiente === null || altura[j]! < altura[siguiente]!) siguiente = j;
      }
      if (siguiente === null) break;
      camino.push(siguiente);
      enCamino.add(siguiente);
    }
    if (camino.length >= g.largoMinimoRio) for (const i of camino) rio[i] = true;
  }

  // --- Paso 6: inicios ---
  const inicios: number[] = [];
  const m = g.margenBordeInicio;
  for (const jug of ctx.jugadores) {
    const origen = new Set(jug.terrenosOrigen);
    const cuentaOrigen = (i: number): number => {
      let n = 0;
      for (const h of hexesEnRadio(hexes[i]!, g.radioOrigen)) {
        const j = indiceDeHex(dim, h);
        if (j === null) continue;
        // Lista vacía = cualquier tierra. Con lista, cuenta toda casilla con ese terreno, también de
        // agua (formato 4: Avelí tiene terrenosOrigen ["costa"] para que su canoa tenga dónde nacer).
        if (origen.size === 0 ? esTierra(j) : origen.has(terreno[j]!.id)) n++;
      }
      return n;
    };
    const todosValidos = todos.filter(
      (i) =>
        esTierraTransitable(i) &&
        // Regla del integrador (21 dic): el inicio no puede ser montaña; su terreno debe ser
        // de banda 'llano' o 'colina' según DefTerreno.generacion (pendiente en contratos.md).
        esBandaDeInicio(terreno[i]!) &&
        columnaDe(i) >= m && columnaDe(i) <= dim.ancho - 1 - m &&
        filaDe(i) >= m && filaDe(i) <= dim.alto - 1 - m &&
        inicios.every((o) => distancia(hexes[i]!, hexes[o]!) >= t.distanciaMinimaInicios) &&
        cuentaOrigen(i) >= g.minimoCasillasOrigen,
    );
    // Regla del integrador (21 dic, etapa 4c): si terrenosOrigen tiene un terreno de agua, el inicio
    // debe tocar agua (radio 1), para que la capital pueda comprar un puerto (pide agua en su
    // territorio). Si ninguno la cumple, se usan los de antes (resguardo: no se rompe la generación).
    const pideAgua = jug.terrenosOrigen.some((id) => Object.hasOwn(ctx.datos.terrenos, id) && ctx.datos.terrenos[id]!.esAgua);
    const tocaAgua = (i: number): boolean =>
      vecinosEnMapa(dim, hexes[i]!).some((h) => {
        const j = indiceDeHex(dim, h);
        return j !== null && terreno[j]!.esAgua;
      });
    const conAgua = pideAgua ? todosValidos.filter(tocaAgua) : todosValidos;
    const validos = conAgua.length > 0 ? conAgua : todosValidos;
    if (validos.length === 0) return { ok: false, motivo: `no hay casilla de inicio válida para ${jug.id}`, rng };
    // Para dejar espacio a los que faltan: de los inicios posibles, la mitad más lejana a los ya puestos.
    let opciones = validos;
    if (inicios.length > 0) {
      const lejania = todos.map((i) => Math.min(...inicios.map((o) => distancia(hexes[i]!, hexes[o]!))));
      opciones = ordenarPor(validos, lejania, false).slice(0, Math.ceil(validos.length / 2));
    }
    const e = elegirUniforme(rng, opciones);
    rng = e.rng;
    inicios.push(e.elegido);
  }
  const esInicio = new Set(inicios);
  const lejosDeInicios = (i: number, d: number): boolean => inicios.every((o) => distancia(hexes[i]!, hexes[o]!) >= d);

  // --- Paso 7: asentamientos libres y vestigios ---
  const asentamientos: number[] = [];
  for (let k = 0; k < t.asentamientosLibres; k++) {
    const validos = todos.filter(
      (i) =>
        esTierraTransitable(i) &&
        !esInicio.has(i) &&
        lejosDeInicios(i, g.distanciaInicioAsentamiento) &&
        asentamientos.every((a) => distancia(hexes[i]!, hexes[a]!) >= g.distanciaEntreAsentamientos),
    );
    if (validos.length === 0) {
      return { ok: false, motivo: `solo cupieron ${k} de ${t.asentamientosLibres} asentamientos libres`, rng };
    }
    const e = elegirUniforme(rng, validos);
    rng = e.rng;
    asentamientos.push(e.elegido);
  }
  const esAsentamiento = new Set(asentamientos);
  const vestigios = new Map<number, Vestigio['tipo']>();
  for (let k = 0; k < t.vestigios; k++) {
    const validos = todos.filter(
      (i) =>
        esTierraTransitable(i) &&
        !esInicio.has(i) &&
        !esAsentamiento.has(i) &&
        !vestigios.has(i) &&
        lejosDeInicios(i, g.distanciaInicioVestigio),
    );
    if (validos.length === 0) return { ok: false, motivo: `solo cupieron ${k} de ${t.vestigios} vestigios`, rng };
    const e = elegirUniforme(rng, validos);
    rng = e.rng;
    const tipo = elegirPonderado(rng, TIPOS_VESTIGIO, (x) => g.pesosVestigio[x]);
    rng = tipo.rng;
    vestigios.set(e.elegido, tipo.elegido);
  }

  // --- Paso 8: recursos ---
  const recurso = new Array<IdRecurso | null>(total).fill(null);
  for (const i of todos) {
    if (esInicio.has(i) || esAsentamiento.has(i) || vestigios.has(i)) continue;
    const posibles = ctx.recursos.filter((r) => r.terrenos.includes(terreno[i]!.id));
    if (posibles.length === 0) continue;
    const s = aleatorio(rng);
    rng = s.rng;
    if (s.valor >= g.densidadRecursos) continue;
    const e = elegirPonderado(rng, posibles, (r) => r.frecuencia);
    rng = e.rng;
    recurso[i] = e.elegido.id;
  }

  // --- Armar las casillas ---
  const casillas: Casilla[] = todos.map((i) => {
    const posAsentamiento = asentamientos.indexOf(i);
    const tipoVestigio = vestigios.get(i);
    return {
      hex: hexes[i]!,
      terreno: terreno[i]!.id,
      rio: rio[i]! && esTierra(i),
      recurso: recurso[i]!,
      mejora: null,
      dueno: null,
      ciudadDuena: null,
      vestigio: tipoVestigio === undefined ? null : { tipo: tipoVestigio },
      asentamiento:
        posAsentamiento < 0
          ? null
          : {
              id: `a${posAsentamiento + 1}`,
              nombre: nombreDeLista(g.nombresAsentamientos, posAsentamiento),
              poblacion: g.poblacionAsentamiento,
              // Formato 5: sin vida (los asentamientos ya no se atacan, se toman entrando).
            },
      // Formato 5: ningún camino al generar (se compran con 'construir-camino').
      camino: false,
    };
  });
  return { ok: true, casillas, inicios: inicios.map((i) => hexes[i]!), rng };
}
