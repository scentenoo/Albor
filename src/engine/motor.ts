// API pública del motor: `crearMotor(datos)` devuelve un objeto Motor que "recuerda" los datos
// (una closure, como una función interna de Python que usa variables de la función de afuera).
// Etapa 1: solo crearPartida está completo; lo demás avisa en qué etapa llega.
import { rngDesdeSemilla } from './aleatorio.ts';
import { generarMundo } from './generador.ts';
import { hexesEnRadio, igualHex, indiceDeHex } from './hex.ts';
import { conVuelta } from './nombres.ts';
import type {
  ConfigPartida,
  CrearMotor,
  DatosJuego,
  DefPueblo,
  Dificultad,
  EstadoJuego,
  Hex,
  IdJugador,
  Jugador,
  Motor,
  Mundo,
  RelacionDiplomatica,
  SoloLectura,
  Unidad,
  ViaVictoriaMVP,
} from './types.ts';

/** Versión del formato del estado que produce este motor (docs/contratos.md). */
const VERSION_FORMATO = 2;
const MUNDO_ORIGEN = 'origen';

// Listas cerradas del contrato (para validar la config que llega desde la UI o el simulador).
const DIFICULTADES: readonly Dificultad[] = ['facil', 'dificil'];
const VIAS_MVP: readonly ViaVictoriaMVP[] = ['dominio', 'ciencia', 'puntuacion'];

type Datos = SoloLectura<DatosJuego>;

function pendiente(etapa: number): never {
  throw new Error(`Pendiente: etapa ${etapa}`);
}

/** `Object.hasOwn` en un Record de datos: evita que "constructor" o "toString" cuenten como ids. */
function tiene(obj: object, clave: string): boolean {
  return Object.hasOwn(obj, clave);
}

// ---------------------------------------------------------------------------
// Validación de la configuración (Error en español: es un error de programación)
// ---------------------------------------------------------------------------

function validarConfig(datos: Datos, config: ConfigPartida): void {
  if (typeof config !== 'object' || config === null) throw new Error('La configuración de partida no es un objeto.');
  const { semilla, tamano, jugadores, dificultad, victoriasActivas, seguirTrasVictoria } = config;
  if (!Number.isInteger(semilla) || semilla < 0 || semilla > 0xffffffff) {
    throw new Error(`La semilla debe ser un entero entre 0 y 4294967295 (llegó ${String(semilla)}).`);
  }
  if (typeof tamano !== 'string' || !tiene(datos.reglasPorTamano, tamano)) {
    throw new Error(`Tamaño de mapa desconocido: '${String(tamano)}'.`);
  }
  const reglasTam = datos.reglasPorTamano[tamano];
  if (!Array.isArray(jugadores)) throw new Error('config.jugadores debe ser una lista.');
  const esperados = 1 + reglasTam.rivales;
  if (jugadores.length !== esperados) {
    throw new Error(
      `El mapa ${tamano} es para ${esperados} jugadores (1 + ${reglasTam.rivales} rivales) y llegaron ${jugadores.length}.`,
    );
  }
  jugadores.forEach((j, k) => {
    if (typeof j !== 'object' || j === null) throw new Error(`El jugador ${k} de la configuración no es un objeto.`);
    if (typeof j.pueblo !== 'string' || !tiene(datos.pueblos, j.pueblo)) {
      throw new Error(`El jugador ${k} pide el pueblo '${String(j.pueblo)}', que no existe en los datos.`);
    }
    if (typeof j.esHumano !== 'boolean') throw new Error(`El jugador ${k} debe decir esHumano: true o false.`);
    const pueblo = datos.pueblos[j.pueblo]!;
    for (const t of pueblo.terrenosOrigen) {
      if (!tiene(datos.terrenos, t)) throw new Error(`El pueblo '${pueblo.id}' tiene el terreno de origen '${t}', que no existe.`);
    }
    for (const u of pueblo.unidadesIniciales) {
      if (!tiene(datos.unidades, u)) throw new Error(`El pueblo '${pueblo.id}' empieza con la unidad '${u}', que no existe.`);
    }
  });
  if (!DIFICULTADES.includes(dificultad)) throw new Error(`Dificultad desconocida: '${String(dificultad)}'.`);
  if (!Array.isArray(victoriasActivas)) throw new Error('config.victoriasActivas debe ser una lista.');
  victoriasActivas.forEach((v, k) => {
    if (!VIAS_MVP.includes(v)) throw new Error(`Vía de victoria no disponible en el MVP: '${String(v)}'.`);
    if (victoriasActivas.indexOf(v) !== k) throw new Error(`La vía de victoria '${v}' está repetida.`);
  });
  if (typeof seguirTrasVictoria !== 'boolean') throw new Error('config.seguirTrasVictoria debe ser true o false.');
}

// ---------------------------------------------------------------------------
// Jugadores
// ---------------------------------------------------------------------------

/** Mezcla un color "#rrggbb" con blanco (fraccion > 0) o negro (fraccion < 0). */
function variarColor(color: string, fraccion: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (m === null) return color;
  const n = parseInt(m[1]!, 16);
  const canales = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const destino = fraccion > 0 ? 255 : 0;
    return Math.round(c + (destino - c) * Math.abs(fraccion));
  });
  return '#' + canales.map((c) => c.toString(16).padStart(2, '0')).join('');
}

/**
 * Color para la vez número `vuelta` que se repite un pueblo: 0 = su color; luego se alterna
 * más claro / más oscuro. (Provisional: ver propuesta de paleta en la bitácora.)
 */
function colorDeVuelta(color: string, vuelta: number): string {
  if (vuelta === 0) return color;
  const paso = Math.ceil(vuelta / 2) * 0.3;
  return variarColor(color, vuelta % 2 === 1 ? paso : -paso);
}

function crearJugador(
  datos: Datos,
  id: IdJugador,
  pueblo: SoloLectura<DefPueblo>,
  esHumano: boolean,
  dificultad: Dificultad,
  vuelta: number,
  inicio: Hex,
): Jugador {
  return {
    id,
    nombre: conVuelta(pueblo.nombre, vuelta),
    pueblo: pueblo.id,
    color: colorDeVuelta(pueblo.color, vuelta),
    esHumano,
    dificultad: esHumano ? null : dificultad,
    personalidad: esHumano ? null : 'equilibrada',
    oro: 0,
    cultura: 0,
    ultimoIngreso: { comida: 0, oro: 0, ciencia: 0, cultura: 0 },
    investigacionActual: null,
    progresoInvestigacion: 0,
    // Tolerancia de la etapa 1: solo si la tecnología ya existe en los datos.
    tecnologiasConocidas: tiene(datos.tecnologias, pueblo.tecnologiaInicial) ? [pueblo.tecnologiaInicial] : [],
    tecnologiasAparecidas: [],
    inicio: { mundo: MUNDO_ORIGEN, hex: { q: inicio.q, r: inicio.r } },
    capitalOriginal: null,
    eliminado: false,
  };
}

/**
 * Unidades iniciales: la primera en la casilla de inicio y las demás en la casilla libre más
 * cercana (orden de hexesEnRadio), en tierra transitable. En la etapa 1 la plantilla no trae.
 */
function crearUnidadesIniciales(
  datos: Datos,
  mundo: Mundo,
  dueno: IdJugador,
  pueblo: SoloLectura<DefPueblo>,
  inicio: Hex,
  ocupadas: Hex[],
  contador: number,
): { unidades: Unidad[]; contador: number } {
  const unidades: Unidad[] = [];
  let siguiente = contador;
  for (const tipo of pueblo.unidadesIniciales) {
    const def = datos.unidades[tipo]!;
    const lugar = hexesEnRadio(inicio, Math.max(mundo.ancho, mundo.alto)).find((h) => {
      const i = indiceDeHex(mundo, h);
      if (i === null) return false;
      const terreno = datos.terrenos[mundo.casillas[i]!.terreno]!;
      return !terreno.esAgua && terreno.transitable && !ocupadas.some((o) => igualHex(o, h));
    });
    if (lugar === undefined) throw new Error(`No hay lugar para la unidad inicial '${tipo}' de ${dueno}.`);
    ocupadas.push(lugar);
    unidades.push({
      id: `u${siguiente}`,
      tipo,
      dueno,
      mundo: MUNDO_ORIGEN,
      posicion: lugar,
      vida: datos.reglas.vidaUnidad,
      movimientosRestantes: def.movimiento,
      haActuado: false,
      experiencia: 0,
      rango: 0,
    });
    siguiente++;
  }
  return { unidades, contador: siguiente };
}

// ---------------------------------------------------------------------------
// crearPartida
// ---------------------------------------------------------------------------

function crearPartida(datos: Datos, config: ConfigPartida): EstadoJuego {
  validarConfig(datos, config);
  const reglasTam = datos.reglasPorTamano[config.tamano];
  const ids = config.jugadores.map((_, k) => `j${k}`);
  const pueblos = config.jugadores.map((j) => datos.pueblos[j.pueblo]!);

  const generado = generarMundo(
    datos,
    config.tamano,
    ids.map((id, k) => ({ id, terrenosOrigen: pueblos[k]!.terrenosOrigen })),
    rngDesdeSemilla(config.semilla),
  );
  const { mundo, inicios } = generado;

  const jugadores: Record<IdJugador, Jugador> = {};
  const unidades: Record<string, Unidad> = {};
  const vecesPueblo: Record<string, number> = {};
  const ocupadas: Hex[] = [];
  let contadorUnidad = 1;
  ids.forEach((id, k) => {
    const pueblo = pueblos[k]!;
    const vuelta = vecesPueblo[pueblo.id] ?? 0; // `??` ≈ "si es None/undefined usa 0"
    vecesPueblo[pueblo.id] = vuelta + 1;
    jugadores[id] = crearJugador(datos, id, pueblo, config.jugadores[k]!.esHumano, config.dificultad, vuelta, inicios[k]!);
    const r = crearUnidadesIniciales(datos, mundo, id, pueblo, inicios[k]!, ocupadas, contadorUnidad);
    contadorUnidad = r.contador;
    for (const u of r.unidades) unidades[u.id] = u;
  });

  // Todas las parejas empiezan en paz. Clave "jA|jB" con A antes que B en ordenJugadores.
  const diplomacia: Record<string, RelacionDiplomatica> = {};
  for (let a = 0; a < ids.length; a++) {
    for (let b = a + 1; b < ids.length; b++) {
      diplomacia[`${ids[a]!}|${ids[b]!}`] = { estado: 'paz', desdeTurno: 1, pazPropuestaPor: null };
    }
  }

  return {
    versionFormato: VERSION_FORMATO,
    versionDatos: datos.version,
    // Copia propia de la config (que el estado no comparta arrays con quien llamó).
    config: {
      semilla: config.semilla,
      tamano: config.tamano,
      jugadores: config.jugadores.map((j) => ({ pueblo: j.pueblo, esHumano: j.esHumano })),
      dificultad: config.dificultad,
      victoriasActivas: [...config.victoriasActivas],
      seguirTrasVictoria: config.seguirTrasVictoria,
    },
    semilla: config.semilla,
    rng: generado.rng,
    turno: 1,
    limiteTurnos: reglasTam.limiteTurnos,
    tamano: config.tamano,
    ordenJugadores: ids,
    jugadorActivo: ids[0]!,
    jugadores,
    mundos: { [MUNDO_ORIGEN]: mundo },
    ciudades: {},
    unidades,
    contadores: { ciudad: 1, unidad: contadorUnidad },
    diplomacia,
    cronica: { turnos: [], hitos: [] },
    victorias: [],
    final: { estado: 'en-curso' },
  };
}

// ---------------------------------------------------------------------------
// El objeto Motor
// ---------------------------------------------------------------------------

export const crearMotor: CrearMotor = (datos) => {
  const motor: Motor = {
    datos,
    crearPartida: (config) => crearPartida(datos, config),
    aplicarAccion: () => pendiente(3),
    accionesValidas: () => pendiente(3),
    preverCombate: () => pendiente(3),
    sugerirInvestigacion: () => pendiente(4),
    progresoVictorias: () => pendiente(5),
    puntos: () => pendiente(5),
  };
  return motor;
};
