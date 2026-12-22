// crearPartida: valida la config, genera el mapa y arma el estado del turno 1 (formato 6).
// docs/contratos.md: "Generación del mapa", "Partida de 1 jugador" y "Unidades iniciales".
import { enteroAleatorio, rngDesdeSemilla } from './aleatorio.ts';
import { revisarAparicionEInspiracion } from './aparicion.ts';
import { revisarConocidos } from './diplomacia.ts';
import { agregarUnidad, esNaval, experienciaInicial, movimientoMaximo, sirveParaBarcoNuevo, sirveParaUnidadNueva } from './comun.ts';
import { generarMundo } from './generador.ts';
import { hexesEnRadio } from './hex.ts';
import { conVuelta } from './nombres.ts';
import { MUNDO_ORIGEN, redondear, tiene, type Datos } from './util.ts';
import { sumarVision } from './vision.ts';
import type {
  ConfigPartida,
  DefPueblo,
  Dificultad,
  EstadoJuego,
  Hex,
  IdJugador,
  Jugador,
  Personalidad,
  RelacionDiplomatica,
  SoloLectura,
  ViaVictoriaMVP,
} from './types.ts';

/** Versión del formato del estado que produce este motor (docs/contratos.md). */
export const VERSION_FORMATO = 6;

// Listas cerradas del contrato (para validar la config que llega desde la UI o el simulador).
const DIFICULTADES: readonly Dificultad[] = ['facil', 'normal', 'dificil'];
// Orden fijo del sorteo de personalidades (contrato): índice 0, 1, 2 del generador aparte.
const PERSONALIDADES: readonly Personalidad[] = ['guerrera', 'constructora', 'exploradora'];
const VIAS_MVP: readonly ViaVictoriaMVP[] = ['dominio', 'ciencia', 'puntuacion'];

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
  // Desde formato 3: de 1 (partida solo) a 1 + rivales jugadores.
  const maximo = 1 + reglasTam.rivales;
  if (jugadores.length < 1 || jugadores.length > maximo) {
    throw new Error(
      `El mapa ${tamano} admite de 1 a ${maximo} jugadores (1 + ${reglasTam.rivales} rivales) y llegaron ${jugadores.length}.`,
    );
  }
  jugadores.forEach((j, k) => {
    if (typeof j !== 'object' || j === null) throw new Error(`El jugador ${k} de la configuración no es un objeto.`);
    if (typeof j.pueblo !== 'string' || !tiene(datos.pueblos, j.pueblo)) {
      throw new Error(`El jugador ${k} pide el pueblo '${String(j.pueblo)}', que no existe en los datos.`);
    }
    if (typeof j.esHumano !== 'boolean') throw new Error(`El jugador ${k} debe decir esHumano: true o false.`);
    // Formato 6. Sin el campo (undefined, configs viejas) cuenta como null.
    const personalidad: unknown = j.personalidad ?? null;
    if (j.esHumano && personalidad !== null) throw new Error(`El jugador ${k} es humano: su personalidad debe ser null.`);
    if (personalidad !== null && !PERSONALIDADES.includes(personalidad as Personalidad)) {
      throw new Error(`El jugador ${k} pide la personalidad '${String(personalidad)}', que no existe.`);
    }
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

/** Mezcla un color "#rrggbb" con blanco (fraccion > 0) o negro (fraccion < 0). Solo decorativo. */
function variarColor(color: string, fraccion: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (m === null) return color;
  const n = parseInt(m[1]!, 16);
  const canales = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const destino = fraccion > 0 ? 255 : 0;
    return redondear(c + (destino - c) * Math.abs(fraccion));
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
  personalidad: Personalidad | null,
  vuelta: number,
  inicio: Hex,
): Jugador {
  // Pueblos repetidos (contrato, propuesta c1): la vez k ≥ 1 usa nombresAlternos[k − 1] /
  // coloresAlternos[k − 1]; si faltan, "Tarqa II" y un color variado por el motor.
  const nombre = vuelta === 0 ? pueblo.nombre : (pueblo.nombresAlternos?.[vuelta - 1] ?? conVuelta(pueblo.nombre, vuelta));
  const color = vuelta === 0 ? pueblo.color : (pueblo.coloresAlternos?.[vuelta - 1] ?? colorDeVuelta(pueblo.color, vuelta));
  // tecnologiaInicial y luego tecnologiaOrigen, cada una solo si existe en los datos. La de origen
  // (rama de terreno) también queda aparecida, sin evento.
  const conocidas: string[] = [];
  const aparecidas: string[] = [];
  if (tiene(datos.tecnologias, pueblo.tecnologiaInicial)) conocidas.push(pueblo.tecnologiaInicial);
  const origen = pueblo.tecnologiaOrigen;
  if (origen !== undefined && tiene(datos.tecnologias, origen) && !conocidas.includes(origen)) {
    conocidas.push(origen);
    if (datos.tecnologias[origen]!.capa === 'terreno') aparecidas.push(origen);
  }
  return {
    id,
    nombre,
    pueblo: pueblo.id,
    color,
    esHumano,
    dificultad: esHumano ? null : dificultad,
    personalidad: esHumano ? null : personalidad,
    oro: datos.reglas.oroInicial,
    cultura: datos.reglas.culturaInicial,
    ultimoIngreso: { comida: 0, oro: 0, ciencia: 0, cultura: 0 },
    investigacionActual: null,
    progresoInvestigacion: 0,
    tecnologiasConocidas: conocidas,
    tecnologiasAparecidas: aparecidas,
    inspiraciones: [],
    inicio: { mundo: MUNDO_ORIGEN, hex: { q: inicio.q, r: inicio.r } },
    capitalOriginal: null,
    eliminado: false,
    // Formato 6: crearPartida llena los conocidos iniciales (sin eventos) al final.
    conocidos: [],
    cercaDeGanar: [],
  };
}

/**
 * Personalidad de cada asiento (contrato, "Rivales y dificultad", (A)): humano null; rival con la
 * elegida, o si es null, sorteada con un generador APARTE g = rngDesdeSemilla((semilla ^ 0x5bd1e995) >>> 0)
 * (enteroAleatorio(g, 0, 2) por cada rival sin personalidad, en el orden de config.jugadores).
 * Así estado.rng no cambia y el mapa de una semilla sigue siendo el mismo.
 */
function personalidadesDeRivales(config: ConfigPartida): (Personalidad | null)[] {
  // `^` es XOR de 32 bits y `>>> 0` lo deja sin signo (como en Python: (semilla ^ 0x5bd1e995) & 0xffffffff).
  let g = rngDesdeSemilla((config.semilla ^ 0x5bd1e995) >>> 0);
  return config.jugadores.map((j) => {
    if (j.esHumano) return null;
    const elegida = j.personalidad ?? null;
    if (elegida !== null) return elegida;
    const s = enteroAleatorio(g, 0, PERSONALIDADES.length - 1);
    g = s.rng;
    return PERSONALIDADES[s.valor]!;
  });
}

// ---------------------------------------------------------------------------
// crearPartida
// ---------------------------------------------------------------------------

export function crearPartida(datos: Datos, config: ConfigPartida): EstadoJuego {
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

  const personalidades = personalidadesDeRivales(config);
  const jugadores: Record<IdJugador, Jugador> = {};
  const vecesPueblo: Record<string, number> = {};
  ids.forEach((id, k) => {
    const pueblo = pueblos[k]!;
    const vuelta = vecesPueblo[pueblo.id] ?? 0; // `??` ≈ "si es None/undefined usa 0"
    vecesPueblo[pueblo.id] = vuelta + 1;
    jugadores[id] = crearJugador(datos, id, pueblo, config.jugadores[k]!.esHumano, config.dificultad, personalidades[k]!, vuelta, inicios[k]!);
  });

  // Todas las parejas empiezan en paz. Clave "jA|jB" con A antes que B en ordenJugadores.
  const diplomacia: Record<string, RelacionDiplomatica> = {};
  for (let a = 0; a < ids.length; a++) {
    for (let b = a + 1; b < ids.length; b++) {
      diplomacia[`${ids[a]!}|${ids[b]!}`] = { estado: 'paz', desdeTurno: 1, pazPropuestaPor: null, avisoGuerraPor: null, avisoDesdeTurno: null };
    }
  }

  const estado: EstadoJuego = {
    versionFormato: VERSION_FORMATO,
    versionDatos: datos.version,
    // Copia propia de la config (que el estado no comparta arrays con quien llamó).
    config: {
      semilla: config.semilla,
      tamano: config.tamano,
      jugadores: config.jugadores.map((j) => ({ pueblo: j.pueblo, esHumano: j.esHumano, personalidad: j.personalidad ?? null })),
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
    unidades: {},
    contadores: { ciudad: 1, unidad: 1 },
    diplomacia,
    cronica: { turnos: [], hitos: [] },
    victorias: [],
    final: { estado: 'en-curso' },
  };

  // Unidades iniciales: cada tipo, en orden, a la primera casilla de hexesEnRadio(inicio, max(ancho, alto))
  // que cumpla su regla: tierra llano/colina sin vestigio, asentamiento ni otra unidad; los barcos
  // ('naval'), agua transitable sin unidad (formato 4).
  ids.forEach((id, k) => {
    const inicio = inicios[k]!;
    for (const tipo of pueblos[k]!.unidadesIniciales) {
      const barco = esNaval(datos, tipo);
      const h = hexesEnRadio(inicio, Math.max(mundo.ancho, mundo.alto)).find((c) =>
        barco ? sirveParaBarcoNuevo(datos, estado, mundo, c) : sirveParaUnidadNueva(datos, estado, mundo, c, id),
      );
      if (h === undefined) throw new Error(`No hay lugar para la unidad inicial '${tipo}' de ${id}.`);
      const exp = experienciaInicial(datos, estado, id, null);
      // Llegan con movimiento completo (con 'movimiento-extra' si su pueblo lo tiene).
      agregarUnidad(datos, estado, tipo, id, MUNDO_ORIGEN, h, movimientoMaximo(datos, estado, id, tipo), exp);
    }
  });

  // Niebla inicial (radioVisionInicial, ya puesta por el generador) + lo que ven las unidades.
  sumarVision(datos, estado);
  // Aparición de ramas e inspiración con lo que ya se ve, sin eventos (contrato, formato 4).
  revisarAparicionEInspiracion(datos, estado, null);
  // Formato 6: quién ya se ve con quién desde el inicio (sin eventos: crearPartida no los devuelve).
  revisarConocidos(estado, null);
  return estado;
}
