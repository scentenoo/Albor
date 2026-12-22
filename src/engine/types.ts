// =============================================================================
// Albor — contratos entre módulos (motor, datos, IA, interfaz, pruebas).
// Primer borrador: 2026-12-21. Versión de formato 2: 2026-12-21 (generación de
// mapas, Jugador.inicio, API de hex/aleatorio/niebla). Revisión de la etapa 2
// (2026-12-21, formato sigue en 2): DefTerreno.aspecto y ApiHex.pixelAHex.
// Versión de formato 3: 2026-12-21 (etapa 3, turnos y ciudades): vida de los
// asentamientos, eventos nuevos, previsión con fuerzas, reglas de economía y
// combate, ApiRendimiento (src/engine/rendimiento.ts).
// Versión de formato 4: 2026-12-21 (etapa 4, investigación y pueblos):
// Jugador.inspiraciones, evento 'inspiracion', aparición por listas de terrenos o
// recursos, Efectos nuevos, DefPueblo con origen/colores/nombres alternos,
// ArchivoPueblo y ApiInvestigacion (src/engine/investigacion.ts).
// Versión de formato 5: 2026-12-21 (etapa 4c, caminos, puertos y asentamientos):
// Casilla.camino, Ciudad.conectada, acción 'construir-camino', eventos de caminos
// y conexión, DefEdificio.puerto, reglas de caminos y río; los asentamientos
// libres se toman entrando (sin vida, sin 'sumar-asentamiento', no se atacan).
// Etapa 4d (2026-12-21, formato sigue en 5): caminos por niveles (NivelCamino,
// reglas.caminos.niveles, ApiCaminos.nivelCamino); movimiento en 12 fracciones por punto.
// Versión de formato 6: 2026-12-22 (etapa 5, rivales y victorias): Dificultad con
// 'normal', 3 personalidades, ConfigJugador.personalidad, aviso de guerra y tregua en
// RelacionDiplomatica, Jugador.conocidos y .cercaDeGanar, acción 'avisar-guerra',
// eventos públicos, ProgresoVia.cerca, ApiIA (decidirTurno), ApiDiplomacia,
// ApiVictorias, ApiEventos, DefPersonalidad y reglas de diplomacia/victorias/IA.
// Etapa 6 (2026-12-22, formato sigue en 6): ResultadoAccion y ApiIA.jugarTurno devuelven
// SoloLectura<EstadoJuego>; ApiGuardado (serializar/cargarPartida), ApiCronica, RazonDecisiva.
// Explicación completa y historial en docs/contratos.md.
//
// Este archivo SOLO declara tipos: no tiene lógica ni imports (sin DOM ni Three).
// Al compilar a JavaScript desaparece entero; sirve para que TypeScript revise
// que todos los módulos hablen el mismo idioma.
//
// Guía rápida viniendo de Python:
// - `interface X { a: number }`  ≈ un TypedDict / dataclass solo con campos.
// - `type A = 'x' | 'y'`          ≈ Literal['x', 'y'] (unión de strings).
// - `T | null`                    ≈ Optional[T]. En el ESTADO usamos null, nunca
//                                    campos opcionales (`a?:`) ni undefined, porque
//                                    JSON.stringify borra los undefined.
// - `Record<K, V>`                ≈ dict[K, V] (un objeto JS plano: sobrevive a JSON).
// - `T[]`                         ≈ list[T].
// - `readonly`                    ≈ el campo no se puede reasignar (como frozen=True).
// - "Unión discriminada": varias interfaces con un campo común (`tipo`) cuyo valor
//   literal dice cuál es. Al hacer `switch (accion.tipo)` TypeScript sabe qué
//   campos existen en cada caso (parecido a match/case con clases distintas).
// =============================================================================

// -----------------------------------------------------------------------------
// 1. Identificadores (alias de string: documentan la intención, no impiden
//    mezclar un IdCiudad con un IdUnidad; eso lo vigilan las pruebas).
// -----------------------------------------------------------------------------

/** "j0", "j1", … El orden de turnos está en EstadoJuego.ordenJugadores. */
export type IdJugador = string;
/** "c1", "c2", … generado con EstadoJuego.contadores.ciudad. */
export type IdCiudad = string;
/** "u1", "u2", … generado con EstadoJuego.contadores.unidad. */
export type IdUnidad = string;
/** "origen" por ahora; la era espacial sumará planetas. */
export type IdMundo = string;
/** Ids de datos (src/data): kebab-case sin tildes, únicos en todo src/data. */
export type IdTecnologia = string;
export type IdPueblo = string;
export type IdTerreno = string;
export type IdRecurso = string;
export type IdMejora = string;
export type IdEdificio = string;
export type IdTipoUnidad = string;
/** "a1", "a2", … asentamiento libre; lo crea el generador del mapa. */
export type IdAsentamiento = string;

// -----------------------------------------------------------------------------
// 2. Geometría y valores básicos
// -----------------------------------------------------------------------------

/** Coordenada hexagonal axial. La tercera coordenada cúbica es s = -q - r. */
export interface Hex {
  readonly q: number;
  readonly r: number;
}

/** Un punto concreto: qué mundo y qué casilla. */
export interface Lugar {
  readonly mundo: IdMundo;
  readonly hex: Hex;
}

/**
 * Estado del generador aleatorio (mulberry32): un entero sin signo de 32 bits.
 * El motor lo lee, saca un número y guarda el estado nuevo en el EstadoJuego
 * que devuelve. Nunca se usa Math.random.
 */
export type EstadoAleatorio = number;

/** Lo que rinde algo por turno. Comida es local de la ciudad; el resto, global. */
export interface Rendimiento {
  comida: number;
  oro: number;
  ciencia: number;
  cultura: number;
}
/** Para los datos JSON: se puede omitir lo que vale 0. (Partial ≈ todos opcionales.) */
export type RendimientoParcial = Partial<Rendimiento>;

/** Las cuatro eras del MVP. Futura: 'estrellas' (era espacial). */
export type Era = 'aldeas' | 'caminos' | 'velas' | 'engranajes';

/**
 * Etapa 4d (formato 5, sin cambio de forma). Nivel de un camino: no se guarda en el
 * estado, se deriva de las tecnologías del dueño de la casilla (caminos.ts → nivelCamino).
 * El orden lo da ReglasGenerales.caminos.niveles (el primero es el más bajo).
 * Futuros posibles: 'autopista', 'maglev'… (es una unión ampliable).
 */
export type NivelCamino = 'tierra' | 'piedra' | 'tren';

/**
 * Costo de UN paso por camino, en fracciones de punto (12 fracciones = 1 punto de
 * movimiento; 12 = mcm de 2, 3 y 4, así mitad, tercio y cuarto son enteros).
 * - 'terreno': fracciones × costo de entrar al terreno (con 'movimiento-terreno' si aplica).
 * - 'fijo': esas fracciones por paso, sin importar el terreno (el tren).
 * (Unión discriminada por `tipo`, como Accion; ≈ dos dataclasses distintas en Python.)
 */
export type CostoPasoCamino =
  | { tipo: 'terreno'; fracciones: number }
  | { tipo: 'fijo'; fracciones: number };

/** Un nivel de camino en reglas.json (ReglasGenerales.caminos.niveles). */
export interface DefNivelCamino {
  nivel: NivelCamino;
  /** Tecnología que lo da. null solo en el primero (todo camino tiene al menos ese nivel). */
  tecnologia: IdTecnologia | null;
  costo: CostoPasoCamino;
}

/** Tamaños del MVP. Futuro: 'grande' (32×32). */
export type TamanoMapa = 'pequeno' | 'mediano';

/**
 * Formato 6: tres dificultades. Cambian SOLO cómo juega la IA (errores a propósito,
 * frenar al líder); ninguna da bonos (P5-2). Futuras: 'experta' (con ventajas).
 */
export type Dificultad = 'facil' | 'normal' | 'dificil';

/**
 * Formato 6: tres personalidades (P5-3). Son juegos de pesos de la IA (datos en
 * src/data/personalidades.json). Futuras: 'mercader' | 'sabia' | 'mistica' | 'prudente'…
 */
export type Personalidad = 'guerrera' | 'constructora' | 'exploradora';

/**
 * Formato 6. Lo que la IA puntúa; cada personalidad da un peso a cada factor
 * (DefPersonalidad.pesos). Ampliable (futuros: 'comerciar', 'espiar'…).
 */
export type FactorIA =
  | 'atacar'
  | 'defender'
  | 'comprar-militar'
  | 'fundar'
  | 'tomar-asentamiento'
  | 'explorar'
  | 'edificios'
  | 'mejoras'
  | 'caminos'
  | 'puerto'
  | 'horizonte'
  | 'investigar'
  | 'frenar-lider';

/** Caminos de ciudad del MVP. Futuros: 'mercado' | 'santuario' | 'embajada'. */
export type Especializacion = 'forja' | 'academia';

/** Vías de victoria. Solo las MVP se pueden activar en ConfigPartida. */
export type ViaVictoriaMVP = 'dominio' | 'ciencia' | 'puntuacion';
export type ViaVictoriaFutura = 'economia' | 'cultura' | 'diplomacia';
export type ViaVictoria = ViaVictoriaMVP | ViaVictoriaFutura;

/**
 * Formato 6: el MVP usa 'paz', 'guerra' y 'tregua' (tras firmar la paz, reglas.diplomacia.
 * turnosTregua turnos sin poder declarar guerra; luego vuelve sola a 'paz'). 'alianza' reservada.
 */
export type EstadoDiplomatico = 'guerra' | 'paz' | 'tregua' | 'alianza';

/** Radio del territorio de una ciudad: 1 al fundar, la cultura lo sube a 2 y 3. */
export type RadioTerritorio = 1 | 2 | 3;

/** 0 = nunca visto, 1 = visto antes (se recuerda el terreno), 2 = visible ahora. */
export type EstadoNiebla = 0 | 1 | 2;

// (Formato 5: se quitó ViaSumarAsentamiento. Un asentamiento libre se toma entrando
//  con una unidad de tierra; ver docs/contratos.md, "Caminos, puertos y asentamientos".)

/**
 * Banda de altura que decide el generador para cada casilla (de más baja a más alta).
 * - 'agua-profunda': agua sin ninguna casilla de tierra vecina (océano).
 * - 'costa': agua con al menos una casilla de tierra vecina.
 * - 'llano' | 'colina' | 'montana': tierra.
 * Ampliable (futura: 'cumbre-helada', 'crater'…).
 */
export type BandaAltura = 'agua-profunda' | 'costa' | 'llano' | 'colina' | 'montana';

/** Clima de una casilla de tierra, según temperatura y humedad. Ampliable. */
export type Clima = 'frio' | 'templado' | 'seco' | 'humedo';

/** Punto en el plano (píxeles o unidades de mundo 3D). Lo usan hexAPixel y pixelAHex. */
export interface Punto2D {
  readonly x: number;
  readonly y: number;
}

// -----------------------------------------------------------------------------
// 3. Estado del juego (todo JSON puro: objetos planos, arrays, números,
//    strings, booleanos y null. Nada de Map, Set, clases, funciones ni undefined)
// -----------------------------------------------------------------------------

export interface EstadoJuego {
  /**
   * Versión del formato de guardado (actual: 6). Sube SOLO cuando cambia la
   * forma de EstadoJuego (lo que se guarda). Cambios en DatosJuego o en las
   * firmas de funciones no la suben (para los datos está versionDatos).
   * cargarPartida rechaza todo guardado con otro número (sin migraciones en el MVP).
   */
  versionFormato: number;
  /** DatosJuego.version con que se creó la partida (avisar si no coincide). */
  versionDatos: string;
  /** Copia de la configuración con que se creó la partida. */
  config: ConfigPartida;
  semilla: number;
  rng: EstadoAleatorio;
  /** Empieza en 1. Sube cuando el último de ordenJugadores termina su turno. */
  turno: number;
  limiteTurnos: number;
  tamano: TamanoMapa;
  /** Orden fijo de turno. Iterar jugadores SIEMPRE con este array. */
  ordenJugadores: IdJugador[];
  /** A quién le toca ahora (los turnos son uno tras otro, no simultáneos). */
  jugadorActivo: IdJugador;
  jugadores: Record<IdJugador, Jugador>;
  /** Un mundo por ahora ("origen"). */
  mundos: Record<IdMundo, Mundo>;
  ciudades: Record<IdCiudad, Ciudad>;
  unidades: Record<IdUnidad, Unidad>;
  /** Próximo número para cada tipo de id. Ej.: unidad = 7 → la próxima es "u7". */
  contadores: { ciudad: number; unidad: number };
  /** Clave = par de ids ordenado y unido con "|", ej. "j0|j2". Un registro por par. */
  diplomacia: Record<string, RelacionDiplomatica>;
  cronica: Cronica;
  /** Todas las victorias logradas, en orden (la primera define al ganador). */
  victorias: VictoriaLograda[];
  final: EstadoFinal;
}

export interface Jugador {
  id: IdJugador;
  /** Nombre visible del líder o pueblo ("Tarqa", "Tarqa del Norte" si se repite). */
  nombre: string;
  pueblo: IdPueblo;
  /** Color "#rrggbb". Va aparte del pueblo porque en mediano se repiten pueblos. */
  color: string;
  esHumano: boolean;
  /** null para el humano. */
  dificultad: Dificultad | null;
  /** null para el humano. */
  personalidad: Personalidad | null;
  /** Tesoro. */
  oro: number;
  /** Reserva de cultura. */
  cultura: number;
  /** Lo que entró el último turno (para mostrar "+12" junto a cada número). */
  ultimoIngreso: Rendimiento;
  investigacionActual: IdTecnologia | null;
  /** Ciencia acumulada en la barra; si no hay investigación, se guarda aquí. */
  progresoInvestigacion: number;
  tecnologiasConocidas: IdTecnologia[];
  /**
   * Ramas de terreno (capa 'terreno') que ya aparecieron, en el orden en que
   * aparecieron (por ver su bioma o recurso, o por DefPueblo.tecnologiaOrigen).
   * Nunca tiene tecnologías de tronco ni propias (esas se ven siempre).
   */
  tecnologiasAparecidas: IdTecnologia[];
  /**
   * Nuevo en formato 4. Tecnologías con inspiración ganada (cuestan
   * reglas.descuentoInspiracion menos), en el orden en que se ganaron. Se gana al
   * controlar su recurso DefTecnologia.inspiracion y no se pierde (contratos.md,
   * "Investigación y pueblos"). Queda en la lista aunque luego se aprenda.
   */
  inspiraciones: IdTecnologia[];
  /**
   * Casilla de inicio que eligió el generador (tierra transitable de banda
   * 'llano' o 'colina', nunca montaña; con terreno de origen cerca). Ahí aparecen las unidades iniciales y se centra la cámara y la
   * niebla inicial. No cambia en toda la partida. (Nuevo en formato 2.)
   */
  inicio: Lugar;
  /**
   * La capital con que empezó (cuenta para Dominio aunque cambie de dueño). Es la
   * primera ciudad que fundó o tomó (formato 5: un asentamiento libre se toma
   * entrando). Una ciudad capturada a otro jugador NUNCA pasa a serlo.
   */
  capitalOriginal: IdCiudad | null;
  /** Sin ciudades ni unidades: ya no juega, pero sigue en la crónica. */
  eliminado: boolean;
  /**
   * Nuevo en formato 6. Pueblos que ya conoció (vio con niebla 2 una unidad o ciudad
   * suya), en el orden en que los conoció. No se pierde. La diplomacia solo se hace con
   * conocidos y el panel de victorias muestra "?" para los demás (P5-10).
   */
  conocidos: IdJugador[];
  /**
   * Nuevo en formato 6. Vías en que ya se anunció "está cerca de ganar" (evento
   * 'cerca-de-ganar', una sola vez por vía y partida), en orden.
   */
  cercaDeGanar: ViaVictoriaMVP[];
}

export interface Mundo {
  id: IdMundo;
  nombre: string;
  /** Futuro: 'planeta'. */
  clase: 'origen';
  ancho: number;
  alto: number;
  /**
   * Array plano de ancho*alto casillas (no Record "q,r": es más compacto en JSON
   * y más rápido). Forma rectangular en filas, como "odd-r":
   *   fila = r (0..alto-1), columna = q + floor(r/2) (0..ancho-1)
   *   indice = fila * ancho + columna
   * El motor da funciones indiceDeHex / hexDeIndice; nadie calcula a mano.
   */
  casillas: Casilla[];
  /** Niebla por jugador: mismo índice que `casillas`. */
  niebla: Record<IdJugador, EstadoNiebla[]>;
}

export interface Casilla {
  /** Se repite la coordenada para no tener que recalcularla al dibujar. */
  hex: Hex;
  terreno: IdTerreno;
  /** Pasa un río por la casilla (en el MVP es un sí/no, no por bordes). */
  rio: boolean;
  recurso: IdRecurso | null;
  mejora: IdMejora | null;
  /** Invariante: si ciudadDuena != null, dueno == ciudades[ciudadDuena].dueno. */
  dueno: IdJugador | null;
  ciudadDuena: IdCiudad | null;
  vestigio: Vestigio | null;
  asentamiento: AsentamientoLibre | null;
  /**
   * Nuevo en formato 5. Hay un camino construido (acción 'construir-camino'). Solo
   * en tierra. El centro de una ciudad cuenta como camino aunque esto sea false
   * (usar caminos.ts → tieneCamino, no este campo a solas). No se borra nunca.
   */
  camino: boolean;
}

/** Ruinas: se recogen al entrar con una unidad. */
export interface Vestigio {
  tipo: 'oro' | 'ciencia' | 'unidad';
}

/**
 * Pueblo neutral. Formato 5: se toma con solo entrar a su casilla con una unidad de
 * tierra de cualquier clase (se vuelve ciudad de ese jugador). No se ataca y ya no
 * tiene vida (el campo `vida` del formato 3 se quitó).
 */
export interface AsentamientoLibre {
  id: IdAsentamiento;
  nombre: string;
  poblacion: number;
}

export interface Ciudad {
  id: IdCiudad;
  nombre: string;
  dueno: IdJugador;
  /** Quién la fundó (o null si vino de un asentamiento libre). */
  fundador: IdJugador | null;
  esCapitalOriginal: boolean;
  mundo: IdMundo;
  posicion: Hex;
  poblacion: number;
  /** Comida acumulada hacia el próximo habitante. */
  comida: number;
  /** El motor lo mantiene igual al nivel que da la población (reglas.poblacionPorNivel). */
  nivel: number;
  radioTerritorio: RadioTerritorio;
  edificios: IdEdificio[];
  /** Se elige al llegar a nivel 3; es permanente. null = aún no eligió. */
  especializacion: Especializacion | null;
  /** Etapas del Proyecto Horizonte construidas aquí (solo en Academias). */
  etapasHorizonte: number;
  /** Vida de la ciudad (máximo: vidaMaxCiudad de rendimiento.ts). En 0 se puede capturar. */
  vida: number;
  /**
   * Compras hechas este turno en esta ciudad (límite: reglas.comprasPorCiudadPorTurno).
   * Cuentan unidades y edificios; las mejoras solo si reglas.mejorasCuentanComoCompra.
   * Vuelve a 0 al cerrar el turno del dueño.
   */
  comprasEsteTurno: number;
  /**
   * Nuevo en formato 5. Está unida a la capital de su dueño por caminos y/o puertos
   * (algoritmo en contratos.md, "Conexión con la capital") y por eso rinde
   * reglas.caminos.oroPorCiudadConectada más. La capital misma: false. El motor lo
   * recalcula después de cada acción aceptada; al cambiar de dueño vuelve a false.
   */
  conectada: boolean;
}

export interface Unidad {
  id: IdUnidad;
  tipo: IdTipoUnidad;
  dueno: IdJugador;
  mundo: IdMundo;
  posicion: Hex;
  /** 0..reglas.vidaUnidad. */
  vida: number;
  /** Puntos de movimiento que le quedan este turno (vuelve a DefUnidad.movimiento al cerrar el turno del dueño). */
  movimientosRestantes: number;
  /** Ya atacó este turno (atacar también deja movimientosRestantes en 0). */
  haActuado: boolean;
  experiencia: number;
  /** 0 = recluta. Sube con experiencia (reglas.experienciaPorRango). */
  rango: number;
}

export interface RelacionDiplomatica {
  estado: EstadoDiplomatico;
  /** Turno en que empezó el estado actual. */
  desdeTurno: number;
  /**
   * Quién propuso paz y aún espera respuesta (null = nadie). Si el otro termina su
   * turno sin responder, cuenta como rechazo (contratos.md, "Diplomacia").
   */
  pazPropuestaPor: IdJugador | null;
  /**
   * Nuevo en formato 6. Quién avisó que va a declarar la guerra ('avisar-guerra') y
   * en qué turno (los dos null si no hay aviso vigente). La IA solo puede declarar
   * con un aviso suyo de un turno anterior (P5-6); el humano declara sin aviso.
   */
  avisoGuerraPor: IdJugador | null;
  avisoDesdeTurno: number | null;
}

export interface Cronica {
  /**
   * Una foto por turno completo (al cerrar cada ronda), en orden; si la partida termina a
   * media ronda, una última foto de ese turno. Nunca dos con el mismo `turno` (etapa 6).
   */
  turnos: RegistroTurno[];
  /**
   * Momentos clave para el resumen final, en orden. Qué tipos entran: contratos.md,
   * "Crónica" (etapa 6 suma guerra-declarada, paz-firmada, cerca-de-ganar y la compra
   * de una etapa del Horizonte). Son TODOS los de la partida: la UI filtra con momentosClave.
   */
  hitos: Evento[];
}

export interface RegistroTurno {
  turno: number;
  porJugador: Record<IdJugador, EstadisticasJugador>;
}

export interface EstadisticasJugador {
  poblacion: number;
  /** Ciencia, oro y cultura que rindió ese turno. */
  ciencia: number;
  oro: number;
  cultura: number;
  /** Oro en el tesoro al cerrar el turno. */
  tesoro: number;
  /** Casillas con dueno == jugador. */
  territorio: number;
  /** Suma de fuerza × vida/vidaMax de sus unidades militares, redondeada a 1 decimal (redondear(S×10)/10). */
  fuerzaMilitar: number;
  ciudades: number;
  tecnologias: number;
  puntos: number;
}

export interface VictoriaLograda {
  jugador: IdJugador;
  via: ViaVictoria;
  turno: number;
}

/**
 * Unión discriminada por `estado`:
 * - 'en-curso': nadie ganó aún.
 * - 'ganada': alguien ganó y se sigue jugando hasta el límite (más victorias = medallas).
 * - 'terminada': no se aceptan más acciones (límite de turnos, o victoria con
 *   config.seguirTrasVictoria = false). Si se llegó al límite sin ganador,
 *   gana por 'puntuacion' quien tenga más puntos.
 */
export type EstadoFinal =
  | { estado: 'en-curso' }
  | { estado: 'ganada'; ganador: IdJugador; via: ViaVictoria; turno: number }
  | { estado: 'terminada'; ganador: IdJugador; via: ViaVictoria; turno: number };

// -----------------------------------------------------------------------------
// 4. Configuración de partida
// -----------------------------------------------------------------------------

export interface ConfigJugador {
  pueblo: IdPueblo;
  esHumano: boolean;
  /**
   * Nuevo en formato 6. null en el humano (obligatorio). En un rival: la personalidad
   * elegida, o null = la sortea el motor con un generador aparte derivado de la semilla
   * (no toca estado.rng; contratos.md, "Rivales y dificultad").
   */
  personalidad: Personalidad | null;
}

export interface ConfigPartida {
  /** Entero 0..2^32-1. Misma semilla + mismas acciones = misma partida. */
  semilla: number;
  tamano: TamanoMapa;
  /**
   * El primero suele ser el humano. Largo entre 1 y 1 + reglasPorTamano[tamano].rivales
   * (desde la etapa 3 se permite jugar con menos rivales, o solo: partida de 1 jugador).
   * Formato 6: el número de rivales es jugadores.length − (humanos). La UI ofrece de
   * reglasPorTamano.rivalesMinimo a .rivales (P5-1: 1–2 en pequeño, 2–4 en mediano);
   * el motor acepta 0 para pruebas. Sin humanos = partida de IA contra IA (simulador).
   */
  jugadores: ConfigJugador[];
  /** Dificultad de todos los rivales (formato 6: 'facil' | 'normal' | 'dificil'). */
  dificultad: Dificultad;
  victoriasActivas: ViaVictoriaMVP[];
  /** true en partidas normales; el simulador puede usar false para cortar antes. */
  seguirTrasVictoria: boolean;
}

// -----------------------------------------------------------------------------
// 5. Acciones: la ÚNICA forma de cambiar el estado (UI, IA y pruebas por igual)
// -----------------------------------------------------------------------------

export interface AccionBase {
  /** Quién la hace. Debe ser EstadoJuego.jugadorActivo, si no → error. */
  jugador: IdJugador;
}

export interface AccionMoverUnidad extends AccionBase {
  tipo: 'mover-unidad';
  unidad: IdUnidad;
  /**
   * El motor busca el camino más corto (determinista). Entrar recoge vestigios.
   * Formato 5: si el destino es un asentamiento libre (unidad de tierra), lo toma.
   */
  destino: Hex;
}
export interface AccionAtacar extends AccionBase {
  tipo: 'atacar';
  unidad: IdUnidad;
  /** Casilla con unidad enemiga o ciudad enemiga. Formato 5: los asentamientos libres no se atacan. */
  objetivo: Hex;
}
export interface AccionFundarCiudad extends AccionBase {
  tipo: 'fundar-ciudad';
  /** Unidad con puedeFundar; se consume. El nombre sale de DefPueblo.nombresCiudades. */
  unidad: IdUnidad;
}
export interface AccionComprarUnidad extends AccionBase {
  tipo: 'comprar-unidad';
  ciudad: IdCiudad;
  tipoUnidad: IdTipoUnidad;
}
export interface AccionComprarEdificio extends AccionBase {
  tipo: 'comprar-edificio';
  ciudad: IdCiudad;
  edificio: IdEdificio;
}
export interface AccionComprarMejora extends AccionBase {
  tipo: 'comprar-mejora';
  /** Casilla dentro de tu territorio, en el mundo indicado. */
  lugar: Lugar;
  mejora: IdMejora;
}
/** Nuevo en formato 5. Compra un camino (costo fijo reglas.caminos.costoOro) en una casilla de tierra de tu territorio. */
export interface AccionConstruirCamino extends AccionBase {
  tipo: 'construir-camino';
  lugar: Lugar;
}
export interface AccionComprarEtapaHorizonte extends AccionBase {
  tipo: 'comprar-etapa-horizonte';
  /** Debe ser una ciudad Academia tuya. */
  ciudad: IdCiudad;
}
export interface AccionInvestigar extends AccionBase {
  tipo: 'investigar';
  tecnologia: IdTecnologia;
}
export interface AccionEspecializar extends AccionBase {
  tipo: 'especializar';
  ciudad: IdCiudad;
  especializacion: Especializacion;
}
export interface AccionExpandirFrontera extends AccionBase {
  tipo: 'expandir-frontera';
  /** Gasta cultura para subir el radio de la ciudad en 1. */
  ciudad: IdCiudad;
}
/**
 * Nuevo en formato 6. Aviso público de que se declarará la guerra ("Tarqa mira tus
 * fronteras con recelo"). Solo en 'paz'; la IA lo manda al menos un turno antes de declarar.
 */
export interface AccionAvisarGuerra extends AccionBase {
  tipo: 'avisar-guerra';
  contra: IdJugador;
}
/** Solo desde 'paz' (no en tregua). La IA necesita un aviso suyo vigente de un turno anterior. */
export interface AccionDeclararGuerra extends AccionBase {
  tipo: 'declarar-guerra';
  contra: IdJugador;
}
export interface AccionProponerPaz extends AccionBase {
  tipo: 'proponer-paz';
  a: IdJugador;
}
export interface AccionResponderPaz extends AccionBase {
  tipo: 'responder-paz';
  /** Quién la propuso. */
  de: IdJugador;
  acepta: boolean;
}
// (Formato 5: se quitó AccionSumarAsentamiento; el asentamiento se toma con 'mover-unidad'.)
export interface AccionTerminarTurno extends AccionBase {
  tipo: 'terminar-turno';
}

/** Unión discriminada: `switch (accion.tipo)` cubre todos los casos. */
export type Accion =
  | AccionMoverUnidad
  | AccionAtacar
  | AccionFundarCiudad
  | AccionComprarUnidad
  | AccionComprarEdificio
  | AccionComprarMejora
  | AccionConstruirCamino
  | AccionComprarEtapaHorizonte
  | AccionInvestigar
  | AccionEspecializar
  | AccionExpandirFrontera
  | AccionAvisarGuerra
  | AccionDeclararGuerra
  | AccionProponerPaz
  | AccionResponderPaz
  | AccionTerminarTurno;

/** El texto de cada `tipo` posible ('mover-unidad' | 'atacar' | …). */
export type TipoAccion = Accion['tipo'];

// -----------------------------------------------------------------------------
// 6. Resultados y eventos
// -----------------------------------------------------------------------------

/**
 * Unión discriminada por `ok` (como devolver (True, estado) o (False, motivo)).
 * Etapa 6 (I): `estado` es SoloLectura porque comparte partes con el de entrada (copia
 * ligera): tsc marca cualquier escritura. Quien necesite cambiarlo copia con structuredClone.
 */
export type ResultadoAccion =
  | { ok: true; estado: SoloLectura<EstadoJuego>; eventos: Evento[] }
  | { ok: false; motivo: string }; // motivo en español, listo para mostrar

export interface EventoBase {
  turno: number;
  /** A quién le concierne principalmente (null = a todos). */
  jugador: IdJugador | null;
  /** Dónde pasó, para filtrar por niebla ("solo ves lo que pasó en tu vista"). */
  lugar: Lugar | null;
}

/** Eventos para avisos, resumen de rivales y crónica. Ampliable. */
export type Evento = EventoBase &
  (
    // Formato 3: 'turno-iniciado' ya no lleva el ingreso; los ingresos van en 'ingresos'.
    | { tipo: 'turno-iniciado' }
    | { tipo: 'ingresos'; ingreso: Rendimiento }
    | { tipo: 'unidad-movida'; unidad: IdUnidad; camino: Hex[] }
    | { tipo: 'ciudad-especializada'; ciudad: IdCiudad; especializacion: Especializacion }
    | { tipo: 'ciudad-fundada'; ciudad: IdCiudad }
    | { tipo: 'ciudad-crecio'; ciudad: IdCiudad; poblacion: number }
    | { tipo: 'ciudad-subio-nivel'; ciudad: IdCiudad; nivel: number; puedeEspecializar: boolean }
    | { tipo: 'ciudad-capturada'; ciudad: IdCiudad; deJugador: IdJugador }
    | { tipo: 'frontera-expandida'; ciudad: IdCiudad; radio: RadioTerritorio }
    | { tipo: 'combate'; atacante: IdUnidad; prevision: PrevisionCombatePosible }
    | { tipo: 'unidad-destruida'; unidad: IdUnidad; tipoUnidad: IdTipoUnidad; dueno: IdJugador }
    | { tipo: 'unidad-subio-rango'; unidad: IdUnidad; rango: number }
    | { tipo: 'compra'; que: 'unidad' | 'edificio' | 'mejora' | 'etapa-horizonte'; id: string; costo: number }
    | { tipo: 'tecnologia-completada'; tecnologia: IdTecnologia }
    | { tipo: 'tecnologia-aparecida'; tecnologia: IdTecnologia }
    // Formato 4: inspiración ganada (lugar = la casilla de ese recurso de menor índice).
    | { tipo: 'inspiracion'; tecnologia: IdTecnologia; recurso: IdRecurso }
    | { tipo: 'vestigio-encontrado'; vestigio: Vestigio; premio: string }
    // Formato 5: se emite al TOMAR un asentamiento entrando (ya no se suma ni se vence).
    | { tipo: 'asentamiento-sumado'; asentamiento: IdAsentamiento; ciudad: IdCiudad }
    // Formato 5: caminos y conexión con la capital (lugar = casilla del camino / de la ciudad).
    | { tipo: 'camino-construido'; costo: number }
    | { tipo: 'ciudad-conectada'; ciudad: IdCiudad }
    | { tipo: 'ciudad-desconectada'; ciudad: IdCiudad }
    // Formato 6: diplomacia (quién ve cada uno: ApiEventos.eventoVisiblePara).
    | { tipo: 'guerra-avisada'; por: IdJugador; contra: IdJugador }
    | { tipo: 'guerra-declarada'; por: IdJugador; contra: IdJugador }
    | { tipo: 'paz-propuesta'; por: IdJugador; a: IdJugador }
    /** Al firmar empieza la tregua. */
    | { tipo: 'paz-firmada'; entre: [IdJugador, IdJugador] }
    /** `automatica` = el que la recibió terminó su turno sin responder. */
    | { tipo: 'paz-rechazada'; por: IdJugador; a: IdJugador; automatica: boolean }
    | { tipo: 'tregua-terminada'; entre: [IdJugador, IdJugador] }
    /** Formato 6: `jugador` conoció a `otro` (los dos reciben uno). */
    | { tipo: 'jugador-conocido'; otro: IdJugador }
    /** Formato 6: pasó el umbral de una vía (público; una vez por jugador y vía). */
    | { tipo: 'cerca-de-ganar'; quien: IdJugador; via: ViaVictoriaMVP; progreso: ProgresoVia }
    | { tipo: 'jugador-eliminado'; eliminado: IdJugador }
    | { tipo: 'victoria'; victoria: VictoriaLograda }
    | { tipo: 'partida-terminada'; final: EstadoFinal }
  );

export type TipoEvento = Evento['tipo'];

/** Lo que pasará exactamente si la unidad ataca (sin azar). */
export interface PrevisionCombatePosible {
  posible: true;
  /** Qué hay en la casilla objetivo. */
  /** Formato 5: sin 'asentamiento' (los asentamientos libres se toman entrando). */
  objetivo: { clase: 'unidad'; unidad: IdUnidad } | { clase: 'ciudad'; ciudad: IdCiudad };
  /** Fuerzas ya con todos los bonos (rango, heridas, terreno…), redondeadas a 1 decimal. Nuevo en formato 3. */
  fuerzaAtacante: number;
  fuerzaDefensor: number;
  danoHecho: number;
  danoRecibido: number;
  vidaFinalAtacante: number;
  vidaFinalDefensor: number;
  muereAtacante: boolean;
  /** Muere la unidad defensora, o la ciudad queda en 0 y se captura. */
  muereDefensor: boolean;
  /** Ataque a distancia: el atacante no recibe daño. */
  aDistancia: boolean;
  /** El atacante entra a la casilla objetivo tras ganar (cuerpo a cuerpo). Nuevo en formato 3. */
  atacanteAvanza: boolean;
}
export type PrevisionCombate = PrevisionCombatePosible | { posible: false; motivo: string };

export interface SugerenciaInvestigacion {
  tecnologia: IdTecnologia;
  /** Frase corta: "tienes 3 casillas de hierro cerca y un rival al lado". */
  motivo: string;
  /** Mayor = más recomendada (sirve para ordenar y para pruebas). */
  puntaje: number;
}

export interface ProgresoVia {
  /** 0 a 1 (1 = ya cumplida). Para puntuación: puntos / puntos del líder. */
  fraccion: number;
  /** Texto corto: "2 de 3 capitales", "1 de 2 etapas". */
  detalle: string;
  /**
   * Nuevo en la etapa 5. Dominio y Puntuación: pasa el umbral reglas.victorias.umbralCerca;
   * Ciencia: etapas ≥ max(1, meta − 1), le falta a lo sumo una (regla exacta por vía en
   * contratos.md, "Victorias"). Es lo que dispara 'cerca-de-ganar'.
   */
  cerca: boolean;
}

/** Por jugador, solo las vías activas en la partida. */
export type ProgresoVictorias = Record<IdJugador, Partial<Record<ViaVictoriaMVP, ProgresoVia>>>;

// -----------------------------------------------------------------------------
// 7. API pública del motor (solo firmas; la implementa `motor` en src/engine)
// -----------------------------------------------------------------------------

/**
 * Inmutabilidad profunda: SoloLectura<EstadoJuego> no deja cambiar ningún campo,
 * ni dentro de arrays u objetos anidados. Así TypeScript impide que la UI, el
 * render o la IA modifiquen el estado a mano. (Tipo recursivo; no hace falta
 * entenderlo para usarlo.)
 */
export type SoloLectura<T> = T extends (infer U)[]
  ? ReadonlyArray<SoloLectura<U>>
  : T extends object
    ? { readonly [K in keyof T]: SoloLectura<T[K]> }
    : T;

/**
 * Cómo recibe el motor los datos: se cargan UNA vez (los JSON de src/data
 * armados en un DatosJuego) y se pasan a crearMotor. El objeto Motor que
 * devuelve "recuerda" los datos (una closure), así las funciones quedan con la
 * firma corta (estado, accion). Los datos no van dentro del EstadoJuego para
 * que el guardado sea pequeño; el estado guarda versionDatos para comprobar.
 */
export type CrearMotor = (datos: SoloLectura<DatosJuego>) => Motor;

export interface Motor {
  readonly datos: SoloLectura<DatosJuego>;
  /** Arma el mapa con la semilla y deja el turno 1 listo. Lanza Error (en español) si la config no es válida. */
  crearPartida(config: ConfigPartida): EstadoJuego;
  /**
   * Nunca modifica `estado`: devuelve uno nuevo. Mismo estado + misma acción = mismo resultado.
   * El estado devuelto COMPARTE partes con el de entrada (casillas: hex/vestigio/asentamiento;
   * registros de crónica), como copy.copy de Python: los dos son de solo lectura para todos.
   * Quien quiera cambiar algo a mano hace antes structuredClone (≈ copy.deepcopy). Ver contratos.md.
   */
  aplicarAccion(estado: SoloLectura<EstadoJuego>, accion: Accion): ResultadoAccion;
  /** Todas las acciones que aplicarAccion aceptaría ahora para ese jugador (vacío si no es su turno). */
  accionesValidas(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): Accion[];
  /** Usa la misma cuenta que 'atacar': lo previsto es lo que pasa. */
  preverCombate(estado: SoloLectura<EstadoJuego>, atacante: IdUnidad, objetivo: Hex): PrevisionCombate;
  /**
   * El consejero: hasta 3 tecnologías investigables (o la que está en curso), de
   * mayor a menor puntaje. Fórmula fija en contratos.md ("El consejero"). Solo usa
   * lo que el jugador puede saber (nada con niebla 0). [] si está eliminado.
   */
  sugerirInvestigacion(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): SugerenciaInvestigacion[];
  progresoVictorias(estado: SoloLectura<EstadoJuego>): ProgresoVictorias;
  /** Puntos de Puntuación del jugador ahora mismo (crónica, panel, simulador y final al límite). Desde la etapa 3. */
  puntos(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): number;
}

// -----------------------------------------------------------------------------
// 8. API de la IA rival (la implementa `ia-rivales` en src/engine/ai)
// -----------------------------------------------------------------------------

/** Formato 6. Opciones de la IA (no van al estado: pueden ser opcionales). */
export interface OpcionesIA {
  /** Tope de acciones por turno antes de mandar 'terminar-turno' (por defecto 300). */
  maxAcciones?: number;
  /** true = devuelve también `razones` (para depurar y para pruebas). */
  conRazones?: boolean;
}

/** Lo que devuelve un turno de la IA. */
export interface TurnoIA {
  /**
   * Acciones en orden; la última es 'terminar-turno', SALVO que una acción termine la
   * partida (final.estado 'terminada'): entonces la lista acaba en esa acción, sin
   * 'terminar-turno' (el motor lo rechazaría). Garantía: aplicadas una
   * tras otra con motor.aplicarAccion desde el mismo estado, TODAS dan ok: true.
   */
  acciones: Accion[];
  /** Mismo largo que `acciones` si opciones.conRazones (frase corta y puntaje); si no, []. */
  razones: { motivo: string; puntaje: number }[];
}

/**
 * Formato 6. Lo que exporta src/engine/ai/index.ts. Funciones puras y deterministas:
 * - Solo usan el motor (`accionesValidas`, `aplicarAccion` sobre copias para planear,
 *   `preverCombate`, `sugerirInvestigacion`, `progresoVictorias`, `puntos`), las funciones
 *   de solo lectura de src/engine (investigacion.ts → infoTecnologia, caminos.ts,
 *   rendimiento.ts, hex.ts, diplomacia.ts, victorias.ts → costoEtapaHorizonte) y motor.datos.
 *   Nunca editan el estado: lo reciben y lo devuelven como SoloLectura (etapa 6, (I)).
 * - Azar (errores en 'facil'/'normal'): un mulberry32 LOCAL sembrado con
 *   semillaIA = (estado.rng ^ Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(estado.turno, 0x85ebca6b)) >>> 0,
 *   con n = índice del jugador en ordenJugadores. No toca estado.rng. Nunca Math.random ni Date.now.
 * - Niebla: no usan nada de casillas con niebla 0 para ese jugador (sí pueden elegir un
 *   destino de accionesValidas que esté ahí: "explorar"); unidades ajenas solo con niebla 2.
 *   Datos públicos sí: puntos, progresoVictorias, diplomacia, eventos públicos.
 * - Presupuesto: < 0,5 s por rival y turno en mediano (Node). Se logra limitando
 *   candidatos (no midiendo el reloj).
 */
export interface ApiIA {
  /** Decide el turno completo de `jugador` (debe ser estado.jugadorActivo y no humano; si no, Error). */
  decidirTurno(motor: Motor, estado: SoloLectura<EstadoJuego>, jugador: IdJugador, opciones?: OpcionesIA): TurnoIA;
  /**
   * Atajo: decidirTurno + aplicar todo. `eventos` = los de cada acción, en orden.
   * Lanza Error si alguna acción da ok: false (sería un error de la IA).
   */
  jugarTurno(
    motor: Motor,
    estado: SoloLectura<EstadoJuego>,
    jugador: IdJugador,
    opciones?: OpcionesIA,
  ): { estado: SoloLectura<EstadoJuego>; acciones: Accion[]; eventos: Evento[] };
}

// -----------------------------------------------------------------------------
// 9. Tipos de los datos (src/data/*.json). Aquí SÍ hay campos opcionales (`?`):
//    en un JSON se puede omitir la clave. El motor pone el valor por defecto.
// -----------------------------------------------------------------------------

/** Todo el contenido del juego, armado una vez al iniciar desde src/data. */
export interface DatosJuego {
  /** Ej. "mvp-1". Se copia a EstadoJuego.versionDatos. */
  version: string;
  terrenos: Record<IdTerreno, DefTerreno>;
  recursos: Record<IdRecurso, DefRecurso>;
  mejoras: Record<IdMejora, DefMejora>;
  edificios: Record<IdEdificio, DefEdificio>;
  unidades: Record<IdTipoUnidad, DefUnidad>;
  tecnologias: Record<IdTecnologia, DefTecnologia>;
  pueblos: Record<IdPueblo, DefPueblo>;
  /**
   * Partial (≈ todas las claves opcionales): en la etapa 1 todavía no hay
   * especializaciones. Desde la etapa 3 la prueba de datos exige 'forja' y
   * 'academia'; el motor da { ok: false } si falta la que se pide.
   */
  especializaciones: Partial<Record<Especializacion, DefEspecializacion>>;
  eras: DefEra[];
  /** Formato 6. Las 3 personalidades de la IA (src/data/personalidades.json). */
  personalidades: Record<Personalidad, DefPersonalidad>;
  reglas: ReglasGenerales;
  reglasPorTamano: Record<TamanoMapa, ReglasPorTamano>;
}

export interface DefTerreno {
  id: IdTerreno;
  nombre: string;
  /** Puntos de movimiento para entrar. */
  costoMovimiento: number;
  /** Bono de defensa en %, ej. 25. */
  defensa: number;
  rendimiento: RendimientoParcial;
  esAgua: boolean;
  /** false = no se puede entrar. (En el MVP todos son transitables; la montaña cuesta 3.) */
  transitable: boolean;
  /** Ver desde aquí suma visión (Tarqa en alturas lo amplía con un Efecto). */
  vistaExtra?: number;
  /**
   * Peso relativo frente a los otros terrenos que compiten por la misma casilla
   * (misma banda y clima). Ej.: llano templado con pradera 3 y bosque 2 → 60 % / 40 %.
   */
  frecuencia: number;
  /**
   * Dónde lo pone el generador de mapas. Sin este campo el generador NUNCA lo
   * pone (sirve para terrenos que solo aparecen por otras vías en el futuro).
   */
  generacion?: GeneracionTerreno;
  /**
   * Cómo se ve en la maqueta 3D (nuevo en la etapa 2). Omitido = el render usa
   * el valor por defecto de su `generacion.banda` (tabla en docs/contratos.md).
   */
  aspecto?: AspectoTerreno;
}

/** Color y altura de la casilla en el mapa 3D. Solo lo lee el render; el motor lo ignora. */
export interface AspectoTerreno {
  /** Color plano de la cara de arriba, "#rrggbb" en minúsculas (ej. "#8fb35a"). */
  color: string;
  /**
   * Altura de la cara de arriba respecto del nivel del mar, medida en radios de
   * casilla (el mismo `tamano` de hexAPixel): altura 3D = relieve × tamano.
   * 0 = nivel del mar (ahí va el plano del agua). Rango permitido: -0.5 a 1.5.
   * Agua ≤ 0 (el fondo; se ve a través del agua), tierra > 0.
   */
  relieve: number;
}

/**
 * Dónde puede salir un terreno. El generador calcula para cada casilla su
 * banda de altura y (si es tierra) su clima; luego elige, con `frecuencia`
 * como peso, entre los terrenos cuya `banda` coincide y cuyo `climas` incluye
 * el clima de la casilla. Si ninguno calza con el clima, elige entre todos los
 * de esa banda. Si una banda no tiene ningún terreno, crearPartida lanza Error.
 */
export interface GeneracionTerreno {
  banda: BandaAltura;
  /**
   * Climas donde puede salir. Omitido = en cualquier clima (lo normal para
   * colinas, montaña, costa y océano). En agua se ignora: el agua no tiene clima.
   */
  climas?: Clima[];
}

/** 'natural-unico' queda reservado (uno por mapa, versión futura). */
export type CategoriaRecurso = 'basico' | 'estrategico' | 'lujo' | 'natural-unico';

export interface DefRecurso {
  id: IdRecurso;
  nombre: string;
  categoria: CategoriaRecurso;
  /** En qué terrenos puede salir. */
  terrenos: IdTerreno[];
  /** Mejora que lo aprovecha. */
  mejora?: IdMejora;
  /** Lo que suma a la casilla con su mejora puesta. */
  rendimiento: RendimientoParcial;
  frecuencia: number;
}

export interface DefMejora {
  id: IdMejora;
  nombre: string;
  costoOro: number;
  terrenos: IdTerreno[];
  rendimiento: RendimientoParcial;
  requiereTecnologia?: IdTecnologia;
}

export interface DefEdificio {
  id: IdEdificio;
  nombre: string;
  costoOro: number;
  rendimiento?: RendimientoParcial;
  efectos?: Efecto[];
  requiereTecnologia?: IdTecnologia;
  /** Recurso estratégico que debe estar en el territorio de la ciudad. */
  requiereRecurso?: IdRecurso;
  /** Solo en ciudades con esta especialización. */
  especializacion?: Especializacion;
  nivelMinimoCiudad?: number;
  /** Si está, es un edificio único de ese pueblo. */
  pueblo?: IdPueblo;
  /**
   * Formato 5. true = es un puerto: solo se compra si la ciudad tiene agua en su
   * territorio; permite comprar barcos ('naval') en esa ciudad y la une por mar con
   * las otras ciudades con puerto del mismo dueño (conexión con la capital).
   */
  puerto?: boolean;
}

/** Ampliable (futuras: 'espia', 'nave'…). */
export type ClaseUnidad = 'civil' | 'exploracion' | 'cuerpo-a-cuerpo' | 'distancia' | 'montada' | 'naval';

export interface DefUnidad {
  id: IdTipoUnidad;
  nombre: string;
  clase: ClaseUnidad;
  era: Era;
  costoOro: number;
  /** Fuerza cuerpo a cuerpo y de defensa. ≥ 1 en todas las del MVP (colono y explorador atacan con fuerza baja). */
  fuerza: number;
  /** Solo clase 'distancia' (y barcos 'naval' que disparan). */
  fuerzaDistancia?: number;
  alcance?: number;
  movimiento: number;
  vision: number;
  /** Colonos. */
  puedeFundar?: boolean;
  requiereTecnologia?: IdTecnologia;
  requiereRecurso?: IdRecurso;
  /** Si está, es unidad única de ese pueblo. */
  pueblo?: IdPueblo;
  /** Unidad común que esta reemplaza para su pueblo. */
  reemplaza?: IdTipoUnidad;
  // Clase 'naval' (etapa 4): solo se mueve por agua, se compra en ciudades con agua en
  // su territorio y nunca captura (contratos.md, "Barcos"). Formato 5: además la ciudad
  // debe tener un edificio con `puerto: true` (las unidades iniciales no lo piden).
}

export type CapaTecnologia = 'tronco' | 'propia' | 'terreno';

/**
 * Cuándo aparece una rama de terreno en el árbol. Unión discriminada por `tipo`.
 * Formato 4: listas. Basta con haber visto UNA casilla (niebla ≥ 1, o sea vista
 * alguna vez) con alguno de esos terrenos / recursos. Futura: 'terreno-controlado'.
 */
export type CondicionAparicion =
  | { tipo: 'terreno-visto'; terrenos: IdTerreno[] }
  | { tipo: 'recurso-visto'; recursos: IdRecurso[] };

export interface DefTecnologia {
  id: IdTecnologia;
  nombre: string;
  era: Era;
  capa: CapaTecnologia;
  /** Obligatorio en capa 'propia'; prohibido en 'tronco' y 'terreno'. */
  pueblo?: IdPueblo;
  /** Ciencia necesaria (antes de la inspiración). */
  costo: number;
  requisitos: IdTecnologia[];
  /** Obligatorio en capa 'terreno' (y solo ahí): no se muestra hasta cumplirse. */
  apareceCon?: CondicionAparicion;
  /** Controlar este recurso (una casilla de tu territorio) la abarata para siempre (reglas.descuentoInspiracion). Cualquier capa. */
  inspiracion?: IdRecurso;
  /**
   * Recurso 'estrategico' que hay que controlar al ELEGIRLA (investigar). Solo en
   * capa 'terreno': el tronco y el árbol propio nunca lo piden, así toda partida
   * puede llegar a su cumbre.
   */
  requiereRecurso?: IdRecurso;
  /** Tecnología cumbre del árbol propio (una por pueblo, era 'engranajes', = DefPueblo.cumbre). */
  esCumbre?: boolean;
  /** Vía a la que empuja la cumbre (puede ser futura, ej. Avelí → 'economia'). */
  empujaVictoria?: ViaVictoria;
  desbloquea: {
    unidades?: IdTipoUnidad[];
    edificios?: IdEdificio[];
    mejoras?: IdMejora[];
    efectos?: Efecto[];
  };
  descripcion: string;
}

export interface DefPueblo {
  id: IdPueblo;
  nombre: string;
  /**
   * Terrenos donde prefiere nacer (el generador de mapas los usa). Pueden ser de agua
   * (p. ej. ["costa"]): cuenta cualquier casilla con esos terrenos. Vacía = cualquier tierra.
   */
  terrenosOrigen: IdTerreno[];
  /** Color "#rrggbb" en minúsculas de la primera vez que sale el pueblo en la partida. */
  color: string;
  /**
   * Etapa 4. Colores para cuando el pueblo se repite: la vez k (k ≥ 1) usa
   * coloresAlternos[k − 1]; si falta, el motor aclara u oscurece `color`.
   */
  coloresAlternos?: string[];
  /** Etapa 4. Nombres para cuando se repite ("Tarqa del Norte"); si falta, "Tarqa II". */
  nombresAlternos?: string[];
  /**
   * Para el arte hecho con código; los valores los define interfaz-arte.
   * `emblema` (etapa 4): forma de la bandera del pueblo; omitido = bandera simple.
   */
  aspecto: { techo: string; detalleUnidad: string; emblema?: string };
  /** Tecnología del tronco con que empiezan todos (la que no tiene requisitos). */
  tecnologiaInicial: IdTecnologia;
  /**
   * Etapa 4. Rama de terreno con que empieza este pueblo (Tarqa: Minería): conocida
   * y aparecida desde el turno 1, sin costo. Debe ser capa 'terreno'.
   */
  tecnologiaOrigen?: IdTecnologia;
  ventaja: { descripcion: string; efectos: Efecto[] };
  /** Pueden incluir unidades 'naval' (van al agua más cercana; contratos.md, "Barcos"). */
  unidadesIniciales: IdTipoUnidad[];
  unidadesUnicas: IdTipoUnidad[];
  edificiosUnicos: IdEdificio[];
  /** Id de su tecnología cumbre (capa 'propia', esCumbre). */
  cumbre: IdTecnologia;
  nombresCiudades: string[];
  /** Etapa 4. true = pueblo de pruebas ("plantilla"): la UI no lo ofrece y no se le pide árbol propio ni cumbre real. */
  soloPruebas?: boolean;
  /**
   * Etapa 5. Líder que habla en la tarjeta de diplomacia (P5-4). Las frases son de la
   * personalidad (DefPersonalidad.frases); `{lider}` se reemplaza por este nombre.
   * Omitido = se usa el nombre del jugador. La prueba de datos lo exige en los 3 pueblos reales.
   */
  lider?: { nombre: string; titulo: string };
}

/** Frases de un líder según su personalidad (P5-4, P5-7). Marcas: {lider}, {pueblo}, {otro}. */
export interface FrasesPersonalidad {
  /** Al conocerse ("Soy {lider}. Los de {pueblo} respetamos la fuerza."). */
  saludo: string;
  /** Al avisar guerra ("{pueblo} mira tus fronteras con recelo"). */
  aviso: string;
  declara: string;
  /** Acepta la paz porque va perdiendo / porque la guerra ya duró mucho. */
  aceptaPazPerdiendo: string;
  aceptaPazCansancio: string;
  rechazaPaz: string;
  /** Propone paz ella. */
  proponePaz: string;
}

/** Formato 6. Una personalidad de la IA (src/data/personalidades.json). Pesos, no código. */
export interface DefPersonalidad {
  id: Personalidad;
  /** Nombre visible ("Guerrera"); los finales los elige datos-pueblos. */
  nombre: string;
  descripcion: string;
  /** Forma del emblema en la tarjeta de diplomacia (lo dibuja interfaz-arte). */
  emblema: string;
  /** Multiplicador de cada factor (1 = normal, 0 = nunca, 2 = el doble). Deben estar los 13. */
  pesos: Record<FactorIA, number>;
  guerra: {
    /** Avisa guerra a un vecino si su fuerza cerca del frente ≥ ventajaParaAvisar × la del otro (ej. 1.3). */
    ventajaParaAvisar: number;
    /** Acepta la paz tras estos turnos en guerra aunque vaya ganando (P5-7: 10). */
    turnosParaAceptarPaz: number;
  };
  /** Oro que intenta guardar sin gastar (para no quedarse en 0). */
  reservaOro: number;
  frases: FrasesPersonalidad;
}

/** Formato 6. Cómo juega cada dificultad (reglas.ia). Sin bonos de recursos (P5-2). */
export interface DefDificultadIA {
  /** 0..1. Probabilidad de NO elegir la mejor acción en cada decisión (elige entre las 2.ª y 3.ª). */
  probError: number;
  /** Frena al que está cerca de ganar (subir el peso 'frenar-lider' contra él). */
  frenaLider: boolean;
  /** Se pone de acuerdo con las otras IA: todas avisan y declaran al líder cerca de ganar. */
  coordina: boolean;
}

/**
 * Etapa 4. Forma de cada archivo src/data/pueblos/<id>.json: el pueblo con TODO lo
 * suyo (árbol propio, unidades y edificios únicos). index.ts los junta en DatosJuego.
 * Agregar un pueblo = llenar un archivo con esta forma.
 */
export interface ArchivoPueblo {
  pueblo: DefPueblo;
  /** Sus 12 tecnologías propias (capa 'propia', pueblo = este). */
  tecnologias: Record<IdTecnologia, DefTecnologia>;
  /** Sus unidades únicas (DefUnidad.pueblo = este). */
  unidades: Record<IdTipoUnidad, DefUnidad>;
  /** Sus edificios únicos (DefEdificio.pueblo = este). */
  edificios: Record<IdEdificio, DefEdificio>;
}

export interface DefEra {
  id: Era;
  nombre: string;
  orden: number;
}

/** Cómo mejora cada camino en los niveles 3, 5 y 7. */
export interface DefEspecializacion {
  id: Especializacion;
  nombre: string;
  descripcion: string;
  niveles: { nivel: number; efectos: Efecto[] }[];
}

/**
 * Efectos genéricos que usan ventajas de pueblo, edificios, tecnologías y
 * especializaciones. Unión discriminada ampliable: el motor solo tiene que
 * saber aplicar cada `tipo` una vez.
 */
export type Efecto =
  | { tipo: 'rendimiento-ciudad'; extra: RendimientoParcial }
  | { tipo: 'rendimiento-terreno'; terreno: IdTerreno; extra: RendimientoParcial }
  | { tipo: 'rendimiento-recurso'; recurso: IdRecurso; extra: RendimientoParcial }
  | { tipo: 'porcentaje-rendimiento'; recurso: keyof Rendimiento; porcentaje: number }
  | { tipo: 'vision-extra'; terrenos: IdTerreno[]; extra: number }
  | { tipo: 'defensa-ciudad'; extra: number }
  | { tipo: 'fuerza-unidades'; clase?: ClaseUnidad; extra: number }
  | { tipo: 'descuento-compra'; que: 'unidad' | 'edificio' | 'mejora'; porcentaje: number }
  | { tipo: 'experiencia-inicial'; extra: number }
  // --- Nuevos en la etapa 4 (solo de jugador: no valen en edificios ni especializaciones) ---
  /** Entrar a esos terrenos cuesta `costo` (si es menor que el del terreno) a sus unidades de tierra. */
  | { tipo: 'movimiento-terreno'; terrenos: IdTerreno[]; costo: number }
  /** Sus unidades defienden con +porcentaje % parados en esos terrenos (se suma a la defensa del terreno). */
  | { tipo: 'defensa-terreno'; terrenos: IdTerreno[]; porcentaje: number }
  /** Puntos de movimiento extra para sus unidades de esa clase (o todas). */
  | { tipo: 'movimiento-extra'; clase?: ClaseUnidad; extra: number }
  /** Vida extra que curan sus unidades al cerrar el turno (si curan). */
  | { tipo: 'curacion-extra'; extra: number }
  /** Puntos de Puntuación extra (las cumbres). */
  | { tipo: 'puntos'; extra: number };
// (Formato 4: se quitó 'unidad-naval-inicial'; los barcos iniciales van en DefPueblo.unidadesIniciales.)

export interface ReglasPorTamano {
  ancho: number;
  alto: number;
  limiteTurnos: number;
  /** Máximo de rivales y valor por defecto de la UI. */
  rivales: number;
  /** Formato 6. Mínimo de rivales que ofrece la UI (P5-1: 1 en pequeño, 2 en mediano). El motor acepta 0. */
  rivalesMinimo: number;
  /** Etapas del Proyecto Horizonte para ganar por Ciencia. */
  etapasHorizonte: number;
  /**
   * (I, 22 dic) Opcional. Costo de oro de cada etapa del Horizonte en ESTE tamaño; si está,
   * reemplaza entero a reglas.horizonte.costoOroPorEtapa (no se mezclan). Mismas reglas:
   * enteros ≥ 1 que no bajan; largo ≥ etapasHorizonte y ≤ reglas.horizonte.etapas.length
   * (los nombres siguen saliendo de reglas.horizonte.etapas). Es un dato, no va en el estado.
   * El `?` (como `Optional` en Python) significa que el campo puede faltar en el JSON.
   */
  costoOroPorEtapaHorizonte?: number[];
  /** Distancia hex mínima entre dos casillas de inicio (ej. 6 en pequeño). */
  distanciaMinimaInicios: number;
  /** Cuántas ruinas pone el generador (cantidad exacta, si caben). */
  vestigios: number;
  /** Cuántos asentamientos libres pone el generador (cantidad exacta, si caben). */
  asentamientosLibres: number;
  /** Cuántos ríos intenta trazar el generador. */
  rios: number;
}

/**
 * Números del generador de mapas que no dependen del tamaño. Las "fracciones"
 * van de 0 a 1 y se cumplen por ORDEN (como percentiles), no por umbral: con
 * fraccionAgua 0.35, el 35 % de casillas más bajas es agua, sea cual sea el ruido.
 * Empates: gana el índice de casilla menor (así es determinista).
 */
export interface ReglasGeneracion {
  /** Fracción de casillas que son agua (costa + agua profunda). Ej. 0.35. */
  fraccionAgua: number;
  /** De las casillas de TIERRA, fracción más alta que es montaña. Ej. 0.08. */
  fraccionMontana: number;
  /** De las de tierra, la fracción siguiente (bajo la montaña) que es colina. Ej. 0.15. */
  fraccionColina: number;
  /**
   * Clima, también por orden entre las casillas de tierra: primero la fracción
   * más fría es 'frio' (la temperatura baja hacia el borde de arriba y el de
   * abajo); del resto, la más seca es 'seco' y la más húmeda es 'humedo'; lo
   * demás, 'templado'. Fracciones sobre el total de tierra; suman ≤ 1.
   */
  fraccionFrio: number;
  fraccionSeco: number;
  fraccionHumedo: number;
  /**
   * Probabilidad (por casilla, con rng) de que una casilla sin inicio, vestigio ni
   * asentamiento, que admite al menos un recurso (DefRecurso.terrenos), reciba uno.
   * No es una cantidad exacta. Ej. 0.12.
   * Se elige con DefRecurso.frecuencia como peso. 'natural-unico' se ignora en el MVP.
   */
  densidadRecursos: number;
  /** Largo máximo de un río en casillas (nace en colina/montaña y baja hasta el agua). */
  largoMaximoRio: number;
  /** Un río de menos casillas se descarta (no cuenta para reglasPorTamano.rios). */
  largoMinimoRio: number;
  /**
   * Terreno de origen: entre la casilla de inicio y las que están a distancia
   * ≤ radioOrigen, al menos minimoCasillasOrigen deben tener un terreno de
   * DefPueblo.terrenosOrigen (si esa lista está vacía, cualquier tierra sirve).
   * La casilla de inicio siempre es tierra transitable de banda 'llano' o 'colina'.
   */
  radioOrigen: number;
  minimoCasillasOrigen: number;
  /** Distancia mínima del inicio al borde del mapa (en filas/columnas). Ej. 2. */
  margenBordeInicio: number;
  /** Distancia hex mínima de un inicio a cualquier vestigio. Ej. 3. */
  distanciaInicioVestigio: number;
  /** Distancia hex mínima de un inicio a cualquier asentamiento libre. Ej. 4. */
  distanciaInicioAsentamiento: number;
  /** Distancia hex mínima entre dos asentamientos libres. Ej. 4. */
  distanciaEntreAsentamientos: number;
  /** Peso relativo de cada premio de vestigio (ej. { oro: 2, ciencia: 2, unidad: 1 }). */
  pesosVestigio: Record<Vestigio['tipo'], number>;
  /** Población con que nace cada asentamiento libre. */
  poblacionAsentamiento: number;
  /** Nombres para los asentamientos; si se acaban, se repiten con " II", " III"… */
  nombresAsentamientos: string[];
  /** Al crear la partida, cada jugador ve (niebla 2) todo a esta distancia de su inicio. */
  radioVisionInicial: number;
  /**
   * Si un mapa no cumple todo (inicios, origen, distancias), el generador
   * vuelve a empezar SIN reiniciar rng (sigue la misma secuencia: determinista).
   * Tras este número de intentos, crearPartida lanza Error. Ej. 50.
   */
  intentosGeneracion: number;
}

/** Números del combate determinista (fórmula en docs/contratos.md → "Combate"). */
export interface ReglasCombate {
  /** Daño cuando las dos fuerzas son iguales (ej. 30). */
  danoBase: number;
  /** Diferencia de fuerza que duplica el daño hecho y lo divide entre 2 el recibido (ej. 25). */
  escala: number;
  /** 0..1. Cuánto baja la fuerza con la vida: fuerza × (1 − penalizacion × (1 − vida/vidaMax)). 0 = no baja. */
  penalizacionHeridas: number;
  /** % de fuerza que suma cada rango (ej. 10 → rango 2 = +20 %). */
  bonoPorRango: number;
  /** Fuerza de una ciudad: base + porPoblacion × población + efectos 'defensa-ciudad'. */
  fuerzaCiudadBase: number;
  fuerzaCiudadPorPoblacion: number;
  /** Experiencia que gana quien ataca, y el defensor que sobrevive. */
  experienciaAtacar: number;
  experienciaDefender: number;
  /** Vida con que queda una ciudad recién capturada, como fracción de su máximo (ej. 0.5). */
  fraccionVidaTrasCaptura: number;
}

/** Números de reglas (los ajusta datos-pueblos; el motor no los escribe a mano). */
export interface ReglasGenerales {
  vidaUnidad: number;
  vidaCiudadBase: number;
  /** Oro y cultura con que empieza cada jugador (nuevo en etapa 3). */
  oroInicial: number;
  culturaInicial: number;
  /** Lo que suma un río a la casilla (decisión de Samir: { comida: 1 }). */
  rendimientoRio: RendimientoParcial;
  /** Lo que da cada ciudad por existir, aparte de sus casillas. */
  rendimientoCiudadBase: RendimientoParcial;
  /** Lo que da cada habitante, aparte de la casilla que trabaja. */
  rendimientoPorHabitante: RendimientoParcial;
  /** Población con que nace una ciudad fundada por un colono. */
  poblacionInicialCiudad: number;
  /** Distancia hex mínima entre la casilla de una ciudad nueva y cualquier ciudad o asentamiento libre. */
  distanciaMinimaCiudades: number;
  /** Una ciudad ve hasta radioTerritorio + visionCiudad. */
  visionCiudad: number;
  /** Vida que se recupera al cerrar el turno (unidad que no se movió ni actuó; ciudad siempre). Formato 5: sin `asentamiento`. */
  curacion: { unidad: number; unidadEnTerritorio: number; ciudad: number };
  /** true = la unidad comprada puede moverse el mismo turno; false = llega con 0 de movimiento. */
  unidadCompradaPuedeActuar: boolean;
  /** true = comprar una mejora gasta una compra de la ciudad dueña de la casilla. */
  mejorasCuentanComoCompra: boolean;
  /** Umbral de población para cada nivel: índice = nivel. */
  poblacionPorNivel: number[];
  /** Comida para crecer: base + porPoblacion × población actual. */
  comidaParaCrecer: { base: number; porPoblacion: number };
  /** Niveles en que se elige y mejora la especialización: [3, 5, 7]. */
  nivelesEspecializacion: number[];
  /** Cultura para subir el radio: índice = radio destino (2 o 3). */
  costoCulturaRadio: number[];
  /** 0.3 = 30 % más barata. */
  descuentoInspiracion: number;
  comprasPorCiudadPorTurno: number;
  premiosVestigio: { oro: number; ciencia: number; unidad: IdTipoUnidad };
  experienciaPorRango: number[];
  /** Números de la fórmula de combate (docs/contratos.md, "Combate"). */
  combate: ReglasCombate;
  /**
   * Proyecto Horizonte (victoria por Ciencia). Formato 6: con nombre y una etapa con
   * nombre por cada una (ver contratos.md, "Victorias"). costoOroPorEtapa[k] = costo de la
   * etapa k+1 del jugador (sin descuentos); largo ≥ el mayor reglasPorTamano.etapasHorizonte
   * que no traiga su propio costoOroPorEtapaHorizonte (ese, si está, manda en su tamaño).
   */
  horizonte: {
    tecnologiaRequerida: IdTecnologia;
    costoOroPorEtapa: number[];
    /** "Proyecto Horizonte". */
    nombre: string;
    descripcion: string;
    /** Un nombre por etapa, mismo largo que costoOroPorEtapa ("Observatorio de Mareas"…). */
    etapas: { nombre: string; descripcion: string }[];
  };
  /** Formato 6. Diplomacia (contratos.md, "Diplomacia"). */
  diplomacia: {
    /** Turnos de tregua al firmar la paz, contando el de la firma (P5-5: 5). */
    turnosTregua: number;
    /** Turnos que la IA espera entre avisar y poder declarar (P5-6: 1). */
    turnosAviso: number;
    /** El aviso sirve hasta este número de turnos después de darlo; luego se borra (propuesta: 3). */
    vigenciaAviso: number;
  };
  /** Formato 6. Victorias. */
  victorias: {
    /** 0..1. "Cerca de ganar" en Dominio y Puntuación (P5-11: 0.75). Ciencia no lo usa (meta − 1 etapas). */
    umbralCerca: number;
  };
  /** Formato 6. Cómo juega cada dificultad (P5-2). */
  ia: Record<Dificultad, DefDificultadIA>;
  puntos: {
    porPoblacion: number;
    porTecnologia: number;
    porCasilla: number;
    porEtapaHorizonte: number;
    porVictoria: number;
  };
  /** Números del generador de mapas (nuevo en formato 2). */
  generacion: ReglasGeneracion;
  /** Formato 5. Caminos comprados con oro (contratos.md, "Caminos, puertos y asentamientos"). */
  caminos: {
    /** Tecnología que permite construirlos ("caminos-de-piedra"). */
    tecnologia: IdTecnologia;
    /** Oro por casilla, fijo (sin descuentos; no gasta compra de ciudad). Propuesta: 5. */
    costoOro: number;
    /** Oro extra por turno de cada ciudad con Ciudad.conectada (se suma antes de los porcentajes). Propuesta: 1. */
    oroPorCiudadConectada: number;
    /**
     * Etapa 4d. Niveles de menor a mayor: [tierra (null), piedra ("gremios-de-oficio"),
     * tren ("ruedas-dentadas")]. Costos propuestos (en 12 avos de punto): tierra terreno 6
     * (la mitad), piedra terreno 4 (un tercio), tren fijo 3 (un cuarto: 8 pasos con 2 de
     * movimiento). Reglas en contratos.md, "Caminos por niveles".
     */
    niveles: DefNivelCamino[];
  };
  /** Formato 5. Números del movimiento que no son del terreno. */
  movimiento: {
    /** Costo extra por entrar a una casilla con río desde una sin río, salvo que la de destino tenga camino (puente). Propuesta: 1. */
    extraRio: number;
  };
}

// -----------------------------------------------------------------------------
// 10. Funciones auxiliares públicas del motor (solo firmas). Las implementa
//     `motor`; render, UI, IA y pruebas las importan directo del archivo dicho.
//     Cada interfaz describe lo que exporta un archivo, así una prueba puede
//     comprobarlo con:  import * as hex from '../src/engine/hex.ts';
//                       const revisar: ApiHex = hex;   // tsc avisa si no calza
// -----------------------------------------------------------------------------

/** Lo único que hace falta del mundo para convertir coordenadas. Un Mundo sirve. */
export interface DimensionesMapa {
  readonly ancho: number;
  readonly alto: number;
}

/** Lo que exporta src/engine/hex.ts (geometría pura, sin estado ni datos). */
export interface ApiHex {
  /**
   * Las 6 vecinas en orden fijo: E (+1,0), NE (+1,-1), NO (0,-1), O (-1,0),
   * SO (-1,+1), SE (0,+1). NO filtra las que caen fuera del mapa.
   */
  vecinos(h: Hex): Hex[];
  /** Vecinas que están dentro del mapa, en el mismo orden que `vecinos`. */
  vecinosEnMapa(dim: DimensionesMapa, h: Hex): Hex[];
  /** Pasos hex entre a y b: (|dq| + |dr| + |ds|) / 2. */
  distancia(a: Hex, b: Hex): number;
  /**
   * Las casillas a distancia exacta `radio` (6 × radio casillas; radio 0 → [centro]).
   * Orden fijo: empieza en centro + radio×SO y avanza por E, NE, NO, O, SO, SE.
   * No filtra el mapa.
   */
  anillo(centro: Hex, radio: number): Hex[];
  /** Todas las casillas a distancia ≤ radio: anillo 0, 1, …, radio, en ese orden. No filtra el mapa. */
  hexesEnRadio(centro: Hex, radio: number): Hex[];
  /** a y b son la misma casilla. (=== compara objetos por referencia, no sirve.) */
  igualHex(a: Hex, b: Hex): boolean;
  /** true si la casilla cae dentro del rectángulo odd-r del mapa. */
  dentroDelMapa(dim: DimensionesMapa, h: Hex): boolean;
  /** Índice en Mundo.casillas / Mundo.niebla; null si cae fuera del mapa (≈ None). */
  indiceDeHex(dim: DimensionesMapa, h: Hex): number | null;
  /** Lo inverso. Lanza Error si el índice no está en 0..ancho*alto-1. */
  hexDeIndice(dim: DimensionesMapa, indice: number): Hex;
  /**
   * Centro de la casilla en el plano, hexágonos "con punta arriba" de radio
   * `tamano`: x = tamano·√3·(q + r/2), y = tamano·1.5·r. En 3D el render usa y como z.
   */
  hexAPixel(h: Hex, tamano: number): Punto2D;
  /**
   * Lo inverso de hexAPixel (nuevo en la etapa 2): qué casilla contiene el punto
   * `p` del plano. Convierte a coordenadas fraccionarias y redondea en cúbicas
   * (q, r, s = -q-r): redondea las tres y corrige la que más se movió para que
   * sumen 0. Garantías:
   * - pixelAHex(hexAPixel(h, t), t) es igual a h para todo h y todo t > 0.
   * - Cualquier punto dentro del hexágono de h (no en el borde) da h.
   * - Un punto justo en el borde entre 2 casillas (o un vértice de 3) da una
   *   de ellas, siempre la misma para el mismo punto (no hay azar).
   * - NO revisa el mapa: puede devolver una casilla fuera; quien llama usa
   *   indiceDeHex / dentroDelMapa. Nunca devuelve -0 (devuelve 0).
   */
  pixelAHex(p: Punto2D, tamano: number): Hex;
}

/** Resultado de sacar un número: el valor y el rng nuevo (≈ devolver una tupla en Python). */
export interface Sorteo {
  valor: number;
  rng: EstadoAleatorio;
}

/** Lo que exporta src/engine/aleatorio.ts (mulberry32 puro: no guarda nada por dentro). */
export interface ApiAleatorio {
  /** Convierte la semilla de ConfigPartida en el primer EstadoAleatorio. */
  rngDesdeSemilla(semilla: number): EstadoAleatorio;
  /** Número en [0, 1). */
  aleatorio(rng: EstadoAleatorio): Sorteo;
  /** Entero en [min, max], ambos incluidos. */
  enteroAleatorio(rng: EstadoAleatorio, min: number, max: number): Sorteo;
}

/** Lo que exporta src/engine/niebla.ts. */
export interface ApiNiebla {
  /**
   * Niebla de un jugador al crear la partida: 2 en hexesEnRadio(inicio, radio)
   * que caen dentro del mapa, 0 en el resto. Largo = ancho*alto.
   */
  nieblaInicial(dim: DimensionesMapa, inicio: Hex, radio: number): EstadoNiebla[];
  /** Qué ve `jugador` en `lugar` ahora (0 si el lugar cae fuera del mapa o el jugador no existe). */
  nivelNiebla(estado: SoloLectura<EstadoJuego>, jugador: IdJugador, lugar: Lugar): EstadoNiebla;
}

/** Lo que rinde una ciudad en un turno, con su desglose (para el motor y la tarjeta de ciudad). */
export interface RendimientoCiudad {
  /** Lo que entra al cerrar el turno del dueño: ya con porcentajes y redondeado (enteros ≥ 0). */
  total: Rendimiento;
  /** Casillas que trabaja: el centro primero y luego `poblacion` casillas elegidas solas (contratos.md). */
  casillasTrabajadas: Hex[];
  /** Comida que le falta para el próximo habitante (≥ 0). */
  comidaFaltante: number;
  /** Turnos para crecer con la comida de ahora (≥ 1, nunca 0); null si total.comida es 0. */
  turnosParaCrecer: number | null;
}

/**
 * Lo que exporta src/engine/rendimiento.ts (nuevo en la etapa 3). Funciones puras de
 * solo lectura: las usa el motor al cerrar el turno y la UI para las tarjetas, así la
 * tarjeta muestra exactamente lo que el motor cobrará.
 */
export interface ApiRendimiento {
  /** Efectos de alcance jugador: ventaja del pueblo + `desbloquea.efectos` de sus tecnologías conocidas, en ese orden. */
  efectosDeJugador(datos: SoloLectura<DatosJuego>, jugador: SoloLectura<Jugador>): SoloLectura<Efecto>[];
  /** Efectos de alcance ciudad: sus edificios (en orden de `edificios`) + su especialización en los niveles ya alcanzados. */
  efectosDeCiudad(datos: SoloLectura<DatosJuego>, ciudad: SoloLectura<Ciudad>): SoloLectura<Efecto>[];
  /**
   * Rendimiento de una casilla = terreno + recurso (solo si la casilla tiene la mejora
   * de ese recurso) + mejora + río (reglas.rendimientoRio) + efectos 'rendimiento-terreno'
   * y 'rendimiento-recurso' del jugador y de la ciudad. Sin porcentajes (van por ciudad).
   * Con jugador null y sin efectosCiudad: solo lo del mapa. Cada número ≥ 0.
   */
  rendimientoCasilla(
    datos: SoloLectura<DatosJuego>,
    casilla: SoloLectura<Casilla>,
    jugador?: SoloLectura<Jugador> | null,
    efectosCiudad?: readonly SoloLectura<Efecto>[],
  ): Rendimiento;
  /** Rinde la ciudad `ciudad` ahora mismo (Error si no existe). */
  rendimientoCiudad(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, ciudad: IdCiudad): RendimientoCiudad;
  /** Suma de `total` de todas sus ciudades (lo que irá a ultimoIngreso). */
  ingresoJugador(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, jugador: IdJugador): Rendimiento;
  /** Vida máxima de la ciudad (reglas.vidaCiudadBase en el MVP). */
  vidaMaxCiudad(datos: SoloLectura<DatosJuego>, ciudad: SoloLectura<Ciudad>): number;
  /**
   * Oro que cuesta ahora una compra para `jugador` en `ciudad`, con los descuentos
   * 'descuento-compra' del jugador y de la ciudad (suma de %, tope 90 %), redondeado.
   * `ciudad` null para mejoras en casillas sin ciudad dueña (no pasa en el MVP).
   * null si el id no existe en los datos.
   */
  costoCompra(
    datos: SoloLectura<DatosJuego>,
    estado: SoloLectura<EstadoJuego>,
    jugador: IdJugador,
    ciudad: IdCiudad | null,
    que: 'unidad' | 'edificio' | 'mejora',
    id: string,
  ): number | null;
}

/**
 * Etapa 4. En qué situación está una tecnología para un jugador:
 * - 'conocida': ya la sabe.
 * - 'en-curso': es su investigacionActual.
 * - 'investigable': `investigar` la aceptaría ahora (está en accionesValidas).
 * - 'bloqueada': está en su árbol pero le faltan requisitos o el recurso estratégico.
 * - 'oculta': rama de terreno que aún no apareció.
 * - 'ajena': árbol propio de otro pueblo.
 */
export type EstadoTecnologia = 'conocida' | 'en-curso' | 'investigable' | 'bloqueada' | 'oculta' | 'ajena';

/** Todo lo que la pantalla del árbol y el consejero necesitan de una tecnología. */
export interface InfoTecnologia {
  tecnologia: IdTecnologia;
  estado: EstadoTecnologia;
  /** DefTecnologia.costo. */
  costoBase: number;
  /** Lo que cuesta de verdad para este jugador (con inspiración si la ganó). */
  costo: number;
  inspirada: boolean;
  /** Requisitos que aún no conoce, en el orden de DefTecnologia.requisitos. */
  faltanRequisitos: IdTecnologia[];
  /** Recurso estratégico que le falta controlar (null si no pide o ya lo tiene). */
  faltaRecurso: IdRecurso | null;
  /** Para 'bloqueada' | 'oculta' | 'ajena' | 'conocida' | 'en-curso': el mismo motivo que daría `investigar`. null si es investigable. */
  motivo: string | null;
}

/**
 * Lo que exporta src/engine/investigacion.ts (nuevo en la etapa 4). Funciones puras
 * de solo lectura: el motor las usa en `investigar`, el cierre del turno y el
 * consejero; la UI, para la pantalla del árbol. Así lo que muestra la pantalla es
 * lo que el motor hará.
 */
export interface ApiInvestigacion {
  /**
   * Tecnologías que el jugador ve en su árbol: tronco + propias de su pueblo +
   * terreno aparecidas. Orden: era (DefEra.orden), capa (tronco, propia, terreno), id alfabético.
   */
  tecnologiasDelArbol(datos: SoloLectura<DatosJuego>, jugador: SoloLectura<Jugador>): IdTecnologia[];
  /** Ramas de terreno que aún no le aparecieron (para "Quedan N ramas por descubrir"). */
  ramasOcultas(datos: SoloLectura<DatosJuego>, jugador: SoloLectura<Jugador>): number;
  /** Situación de una tecnología para el jugador (Error si la tecnología o el jugador no existen). */
  infoTecnologia(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, jugador: IdJugador, tecnologia: IdTecnologia): InfoTecnologia;
  /** Costo real: con inspiración, redondear(costo × (100 − pct) / 100), pct = redondear(descuentoInspiracion × 100). */
  costoInvestigacion(datos: SoloLectura<DatosJuego>, jugador: SoloLectura<Jugador>, tecnologia: IdTecnologia): number;
  /** Cuántas casillas con dueno === jugador tienen ese recurso (todos los mundos; sin exigir mejora). */
  casillasConRecurso(estado: SoloLectura<EstadoJuego>, jugador: IdJugador, recurso: IdRecurso): number;
  /** Era del jugador = la de mayor DefEra.orden entre sus tecnologías conocidas ('aldeas' si no conoce ninguna). Solo cambia el aspecto. */
  eraDeJugador(datos: SoloLectura<DatosJuego>, jugador: SoloLectura<Jugador>): Era;
}

/**
 * Formato 5. Lo que exporta src/engine/caminos.ts. Funciones puras de solo lectura:
 * el motor las usa al moverse y al recalcular Ciudad.conectada; el render, para
 * dibujar caminos y puentes; la UI, para la tarjeta de casilla y de ciudad.
 */
export interface ApiCaminos {
  /** true si la casilla tiene Casilla.camino o es el centro de una ciudad (de cualquier dueño). false fuera del mapa. */
  tieneCamino(estado: SoloLectura<EstadoJuego>, lugar: Lugar): boolean;
  /** La ciudad tiene algún edificio con DefEdificio.puerto. */
  tienePuerto(datos: SoloLectura<DatosJuego>, ciudad: SoloLectura<Ciudad>): boolean;
  /**
   * Capital para la conexión: Jugador.capitalOriginal si hoy es suya; si no, su ciudad
   * de menor id numérico; null si no tiene ciudades.
   */
  capitalDe(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): IdCiudad | null;
  /**
   * Ciudades del jugador unidas a su capital (sin la capital), por id numérico. Algoritmo
   * exacto en contratos.md, "Conexión con la capital". Es lo que el motor copia a Ciudad.conectada.
   */
  ciudadesConectadas(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, jugador: IdJugador): IdCiudad[];
  /**
   * Etapa 4d. null si la casilla no tieneCamino (o está fuera del mapa). Si no: el nivel
   * más alto de reglas.caminos.niveles cuya tecnologia conoce Casilla.dueno (las de null
   * siempre). Casilla sin dueño (o dueño que ya no existe) → el primer nivel ('tierra').
   * Un tramo entre dos casillas usa el MENOR de los dos niveles (movimiento y dibujo).
   */
  nivelCamino(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, lugar: Lugar): NivelCamino | null;
}

// -----------------------------------------------------------------------------
// 11. Formato 6 (etapa 5): diplomacia, victorias y eventos visibles. Funciones
//     puras de solo lectura que implementa `motor`; las usan el motor, la IA y la UI.
// -----------------------------------------------------------------------------

/** Lo que exporta src/engine/diplomacia.ts. */
export interface ApiDiplomacia {
  /** "jA|jB" con A antes que B en ordenJugadores; null si son el mismo o alguno no existe. */
  claveDiplomacia(estado: SoloLectura<EstadoJuego>, a: IdJugador, b: IdJugador): string | null;
  /** La relación entre a y b (null si claveDiplomacia es null). */
  relacion(estado: SoloLectura<EstadoJuego>, a: IdJugador, b: IdJugador): SoloLectura<RelacionDiplomatica> | null;
  /** estado === 'guerra' (lo único que permite atacar). */
  enGuerra(estado: SoloLectura<EstadoJuego>, a: IdJugador, b: IdJugador): boolean;
  /** Turnos de tregua que quedan contando el actual (0 si no hay tregua). */
  turnosDeTregua(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, a: IdJugador, b: IdJugador): number;
}

/** Lo que exporta src/engine/victorias.ts (Motor.progresoVictorias llama a la de aquí). */
export interface ApiVictorias {
  progresoVictorias(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>): ProgresoVictorias;
  /** Capitales originales que controla y cuántas hay en la partida (ciudades con esCapitalOriginal). */
  capitalesControladas(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): { controla: number; total: number };
  /** Σ etapasHorizonte de las ciudades que hoy son suyas. */
  etapasHorizonteDe(estado: SoloLectura<EstadoJuego>, jugador: IdJugador): number;
}

/** Lo que exporta src/engine/eventos.ts. */
export interface ApiEventos {
  /**
   * Si `jugador` debe enterarse de `evento` (avisos, reproducción del turno rival,
   * resumen). Regla exacta en contratos.md, "Eventos públicos y avisos".
   */
  eventoVisiblePara(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, evento: SoloLectura<Evento>, jugador: IdJugador): boolean;
}

// -----------------------------------------------------------------------------
// 12. Etapa 6 (formato 6 sin cambio): crónica y guardado. Funciones puras que
//     implementa `motor`; las usa la UI (pantalla final y menú de inicio) y las
//     pruebas. El guardado en el navegador (localStorage) vive en src/ui; el motor
//     solo pasa el estado a texto y lo valida al volver (sin DOM).
// -----------------------------------------------------------------------------

/**
 * Resultado de cargarPartida (como ResultadoAccion: se mira `ok` antes de usar lo demás).
 * `aviso`: texto en español para mostrar aunque se cargue (p. ej. datos de otra versión), o null.
 * El estado es nuevo (sale de JSON.parse) y no comparte nada con nadie.
 */
export type ResultadoCarga =
  | { ok: true; estado: SoloLectura<EstadoJuego>; aviso: string | null }
  | { ok: false; motivo: string };

/** Lo que exporta src/engine/guardado.ts. */
export interface ApiGuardado {
  /** JSON.stringify(estado), sin espacios. Igual estado → igual texto (mismo orden de claves). */
  serializar(estado: SoloLectura<EstadoJuego>): string;
  /**
   * Lee un texto guardado y lo valida (reglas y mensajes en contratos.md, "Guardado").
   * Nunca lanza: todo error (JSON roto, otra versionFormato, ids que no existen) es ok: false.
   */
  cargarPartida(datos: SoloLectura<DatosJuego>, texto: string): ResultadoCarga;
}

/** Por qué la crónica dice que la partida "se decidió" en ese turno (la UI arma la frase). */
export type RazonDecisiva =
  /** Victoria por Puntuación: desde ese turno el ganador fue primero sin soltarlo. */
  | 'lider-desde'
  /** Dominio o Ciencia: el turno en que el ganador quedó "cerca de ganar" por esa vía. */
  | 'cerca-de-ganar'
  /** Sin nada antes: el turno de la victoria misma. */
  | 'victoria';

/** Lo que exporta src/engine/cronica.ts. */
export interface ApiCronica {
  /** null mientras final.estado === 'en-curso'. Regla exacta en contratos.md, "Crónica". */
  turnoDecisivo(estado: SoloLectura<EstadoJuego>): { turno: number; razon: RazonDecisiva } | null;
  /**
   * Hasta `max` (por defecto 12) hitos de cronica.hitos para la lista "Momentos clave", en orden
   * de turno: filtrados por lo que `jugador` puede saber (todo si la partida terminó) y, si
   * sobran, los de más prioridad. Regla exacta en contratos.md, "Crónica".
   */
  momentosClave(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, jugador: IdJugador, max?: number): SoloLectura<Evento>[];
}
