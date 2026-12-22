// Números de la IA rival que NO dependen de la personalidad (los pesos por personalidad están en
// src/data/personalidades.json y la tabla de dificultad en reglas.json → ia). Todo junto aquí para
// ajustarlo sin tocar la lógica. `as const` ≈ un dict "congelado": TypeScript conoce cada valor.
//
// Cómo se usa: cada acción candidata recibe uno o más aportes { factor, valor }; su puntaje es
// Σ valor × pesos[factor] de la personalidad. Los VALORES de abajo son el "valor" antes del peso.

export const IA = {
  /** Tope de acciones por turno (OpcionesIA.maxAcciones por defecto, contrato). */
  maxAcciones: 300,
  /** Por unidad se guardan a lo sumo estos destinos (los que más valen), contrato "≈ 12". */
  destinosPorUnidad: 12,
  /** Una candidata con puntaje ≤ esto no se hace (mejor terminar el turno). */
  puntajeMinimo: 0.5,
  /** Veces por turno que vuelve a pedir accionesValidas completa (presupuesto de tiempo). */
  refrescosPorTurno: 1,
  /** Caminos por turno (contrato: tope 2). */
  caminosPorTurno: 2,
  /** Lo que debe ganar un movimiento para hacerse (evita pasos sin sentido y ahorra tiempo). */
  costoMoverse: 1.5,
  /** Movimientos por unidad y turno (evita que vaya y vuelva). */
  movimientosPorUnidad: 1,

  // --- Diplomacia (valores altos: se hace antes que lo demás, como pide el orden del contrato) ---
  valorDiplomacia: 200,
  /** Distancia a la que una ciudad ajena cuenta como "vecina" para pensar en guerra. */
  distanciaVecino: 9,
  /** Fuerza mínima propia cerca del frente para avisar guerra (≈ 3 guerreros sanos). */
  fuerzaMinimaGuerra: 34,
  /** Turno mínimo para avisar guerra a un vecino (no aplica al frenar al líder), × 1 / peso 'atacar'. */
  turnoMinimoGuerra: 10,
  /** Propone paz si su fuerza es menor que esta fracción de la del otro. */
  fraccionPerdiendo: 0.7,
  /** Propone la paz solo cada tantos turnos de guerra (para no insistir cada turno). */
  cadaCuantoPaz: 3,
  /** Al frenar al líder sin coordinar, alcanza con esta fracción de la fuerza del otro. */
  ventajaFrenar: 1.0,

  // --- Combate ---
  valorDano: 0.6,
  valorDanoRecibido: 0.5,
  valorMatar: 25,
  valorCapturarCiudad: 140,
  valorCapturarCapital: 260,
  valorPerderUnidad: 40,

  // --- Campaña (campana.ts): una ciudad objetivo, reunir y luego asaltar ---
  campana: {
    /** Desde este peso de 'atacar' la personalidad prepara guerras en paz (hoy: la guerrera, 2.0). */
    pesoAgresiva: 1.5,
    /** Las no agresivas preparan guerra solo si su fuerza total ≥ esto × la del vecino cerca del frente. */
    ventajaDebil: 2.5,
    /** En paz, solo ciudades a ≤ esto de una ciudad propia. */
    distanciaMaxPreparar: 12,
    /** Costo de elegir ciudad: distancia + pesoFuerzaRival × (fuerza de él / mía) + pesoVida × vida/vidaMax + … */
    pesoFuerzaRival: 4,
    pesoVida: 3,
    pesoPoblacion: 0.3,
    /** Las capitales originales "están más cerca" en esta cantidad (Dominio pide todas). */
    bonoCapital: 3,
    bonoLider: 3,
    /** Resta al costo por cada 12 de fuerza propia ya reunida junto a esa ciudad (con tope). */
    pesoReunida: 1.5,
    topeReunida: 6,
    /** Suma al costo por cada 12 de fuerza enemiga visible junto a esa ciudad (mismo tope). */
    pesoDefensaLocal: 1.0,
    /** Resta al costo si el dueño de la ciudad ya está en guerra con un tercero. */
    bonoOcupado: 2,
    /** Bono a comprar unidades de distancia en campaña si son menos de fraccionDistancia del ejército. */
    bonoDistancia: 3,
    fraccionDistancia: 0.4,
    /** Agresiva sin ciudad ajena conocida: valor por casilla que se acerca a la niebla (× 'atacar'). */
    valorBuscar: 1.5,
    /** Radio en que se cuenta la fuerza reunida (propia y enemiga) alrededor del objetivo. */
    radioReunion: 3,
    /** Fuerza mínima reunida (Σ fuerza × vida/100) para asaltar una ciudad sana (≈ 3 guerreros). */
    fuerzaAsalto: 36,
    /** Asalta si lo reunido ≥ esto × (fuerza enemiga visible alrededor + fuerzaCiudad). */
    ventajaAsalto: 1.0,
    /** Lo que "vale" una ciudad sana como defensora (200 de vida ≈ dos unidades). */
    fuerzaCiudad: 20,
    /** Distancia del objetivo a la que se espera hasta estar listos (en guerra) y en paz. */
    anilloReunion: 2,
    anilloPreparar: 3,
    /** En paz la marcha vale menos que en guerra (× esto). */
    factorPreparar: 0.7,
    /** Valor por casilla que se acerca al objetivo (× peso 'atacar'). */
    valorMarcha: 4,
    topeDistancia: 30,
    /** Castigo por casilla que se mete dentro del anillo antes de estar listos. */
    castigoAdelantarse: 8,
    /** Bono por quedar a la distancia ideal de ataque cuando ya están listos. */
    bonoPegado: 6,
    /** Militares extra que quiere comprar mientras haya campaña (× peso 'comprar-militar' / 2). */
    militaresExtra: 3,
    /** Bono al daño hecho a la ciudad objetivo (acerca la captura). */
    bonoDanoObjetivo: 0.5,
  },

  // --- Movimiento ---
  valorAcercarseObjetivo: 4,
  valorGuarnicion: 30,
  valorDefenderAmenaza: 12,
  valorAsentamiento: 90,
  valorVestigio: 35,
  valorExplorarCasilla: 1.2,
  valorAcercarseNiebla: 2,
  /** Radio en que se cuentan casillas por descubrir alrededor de un destino. */
  radioExplorar: 2,
  /** Distancia a una ciudad propia en que un enemigo visible es "amenaza". */
  radioAmenaza: 4,

  // --- Fundar ---
  valorFundar: 70,
  valorPrimeraCiudad: 1000,
  /** Radio que se mira para valorar un sitio de ciudad. */
  radioSitio: 2,
  /** Castigo por casilla de distancia del sitio a la capital (la exploradora usa la mitad). */
  castigoLejaniaSitio: 0.6,
  /** Un sitio vale la pena si su valor llega a esto. */
  sitioMinimo: 14,
  /** Ciudades que busca tener (× peso 'fundar'): pequeño y mediano. */
  ciudadesObjetivo: { pequeno: 4, mediano: 5 },
  /** Fracción del límite de turnos después de la cual ya no compra colonos. */
  finColonos: 0.6,

  // --- Compras ---
  valorColono: 60,
  valorMilitar: 40,
  valorExplorador: 35,
  valorBarco: 18,
  /** Militares por ciudad que quiere en paz (× peso 'comprar-militar'). */
  militaresPorCiudad: 1.2,
  /** Militares extra por cada guerra abierta. */
  militaresPorGuerra: 3,
  /** Exploradores que quiere al principio (× peso 'explorar'). */
  exploradores: 1,
  /** Fracción del límite hasta la que compra exploradores. */
  finExploradores: 0.35,
  /** Turnos que cuenta al valorar lo que rinde un edificio o mejora (lo que queda, con este tope). */
  horizonteRendimiento: 25,
  /** Valor de 1 punto de cada recurso por turno (para edificios y mejoras). */
  valorRecurso: { comida: 1.1, oro: 1.2, ciencia: 1.3, cultura: 0.8 },
  /** Escala de edificios y mejoras: valor = rinde × turnos / costo × esto. */
  escalaRendimiento: 18,
  valorPuerto: 20,
  valorMuralla: 15,
  valorCamino: 24,
  valorEtapaHorizonte: 400,
  /** Desde qué peso de 'horizonte' ahorra oro para la próxima etapa (fracción del costo que guarda). */
  ahorroHorizonte: [
    { pesoMinimo: 1.5, fraccion: 1 },
    { pesoMinimo: 1.0, fraccion: 0.6 },
  ],

  // --- Investigación y ciudad ---
  valorInvestigar: 50,
  valorEspecializar: 60,
  valorExpandir: 30,
} as const;
