# Diseño del juego de estrategia por turnos

Versión del 21 de diciembre de 2026. Documento de diseño para construir el juego; la versión editable vive en Claude Docs.

## Concepto y nombre

Un juego de estrategia por turnos para iPad, de partidas de alrededor de una hora que siempre tienen final, y con pantalla limpia, donde cada pueblo crece desde una aldea hasta una civilización y puede ganar de seis formas distintas. Mantiene lo que te gustó del género (turnos rápidos, mapa por casillas, figuras simples) y ataca tus tres quejas:

| Lo que te faltó | Cómo lo resuelve este diseño |
| --- | --- |
| Sentir que avanzas | Progreso visible cada turno: ciudades que se especializan, unidades que suben de rango, eras que cambian el mapa, y una crónica con gráficas de tu partida |
| Un árbol de investigación pequeño | Un árbol propio por pueblo, de 45 a 50 tecnologías en 4 eras, con ramas que solo aparecen según tu terreno y tus recursos |
| Solo ganar por dominación | Seis condiciones de victoria, y después de ganar hay un epílogo con final, retos y un sistema de legado |

Es un juego propio: mapa de hexágonos, pueblos inventados, nombres, unidades y arte nuestros. Del género toma solo las ideas generales (turnos, exploración, expansión, combate).

### Nombres propuestos

1. **Albor**: el amanecer de una civilización. Corto, fácil de recordar y suena bien en español. Es mi favorito.
2. **Raíces**: pone el foco en crecer desde el terreno, que es la idea central del árbol de investigación.
3. **Cauce**: el camino que cada pueblo abre, como un río. Encaja con las ramas que dependen del lugar.

Para una app que instalas tú mismo no hace falta registrar el nombre. Si algún día la publicas, hay que revisar que no esté tomado en la App Store.

### Los seis pueblos iniciales

Cada pueblo nace en un bioma y empieza con una ventaja pequeña, para que la primera decisión de investigación ya sea distinta en cada partida.

| Pueblo | Bioma de origen | Ventaja inicial |
| --- | --- | --- |
| Kauri | Selva y bosque húmedo | Empiezan con Recolección; la madera rinde más |
| Tarqa | Montañas y colinas | Empiezan con Minería; ven más lejos desde las alturas |
| Avelí | Costa e islas | Empiezan con Pesca; sus barcas salen desde el turno 1 |
| Sahrun | Desierto y oasis | Empiezan con Trueque; las rutas comerciales dan más oro |
| Brumales | Tundra y pantano | Empiezan con Rituales; generan más cultura |
| Ivará | Llanuras y ríos | Empiezan con Agricultura; sus ciudades crecen más rápido |

## Bucle de un turno

Un turno dura entre 20 segundos y 2 minutos, y siempre termina con algo que creció. El orden es fijo, para que en el iPad se juegue con pocos toques:

1. **Ingresos:** cada ciudad aporta oro, ciencia, cultura y comida. Arriba solo hay una línea con 3 números (oro, ciencia, cultura) y cuánto subieron; nada más en los bordes.
2. **Eventos:** se resuelven hallazgos, mensajes de otros pueblos, crisis o crecimiento de una ciudad. Cada evento pide como máximo una decisión.
3. **Decisiones:** elegir investigación cuando termina la anterior, gastar oro en unidades, mejoras o edificios, y gastar cultura en costumbres.
4. **Movimiento y combate:** cada unidad mueve y actúa. Antes de atacar se ve el resultado exacto previsto (daño hecho y recibido), sin azar.
5. **Fin de turno:** juegan los rivales y se ve un resumen corto de lo que hicieron, si lo viste.

Tres recursos son globales y uno es local:

| Recurso | Dónde se acumula | Para qué sirve |
| --- | --- | --- |
| Oro | Tesoro del pueblo | Comprar unidades, mejoras y edificios al instante |
| Ciencia | Barra de la investigación actual | Avanzar en el árbol; no se gasta en otra cosa |
| Cultura | Reserva de cultura | Costumbres (políticas), expandir fronteras, influir en asentamientos |
| Comida | Cada ciudad | Hacer crecer la población de esa ciudad |

Separar la ciencia del oro es clave: investigar ya no compite con comprar tropas, así que siempre estás avanzando en el árbol aunque estés en guerra.

## Mapa, terreno y recursos

El mapa es de hexágonos, generado al azar con una semilla que se puede repetir. Cada casilla tiene un terreno, puede tener un recurso y puede tener una mejora.

**Tamaños:** de 16×16 (partida corta, 2 rivales) a 48×48 (partida larga, hasta 9 rivales). El MVP llega a 32×32.

**Terrenos:** pradera, bosque, selva, colinas, montaña, desierto, tundra, pantano, costa, océano y ríos. El terreno cambia el movimiento, la defensa y qué mejoras se pueden construir.

| Tipo de recurso | Ejemplos | Qué hace |
| --- | --- | --- |
| Básico | Trigo, frutos, peces, madera, piedra | Comida o producción con una mejora simple |
| Estratégico | Hierro, caballos, salitre, carbón | Permite ciertas unidades y edificios; sin él no se construyen |
| De lujo | Especias, sal, tintes, gemas, seda | Da estabilidad a las ciudades y vale mucho en el comercio |
| Natural único | Géiser, cráter, árbol milenario, arrecife gigante | Uno por mapa; da un bono grande a quien lo controle |

**Niebla y exploración:** el mapa empieza cubierto. Explorar revela **vestigios** (ruinas con oro, ciencia o una unidad) y **asentamientos libres**, que puedes sumar a tu pueblo por conquista, comercio o influencia cultural.

**El terreno decide la investigación:** ver o controlar un recurso abre o abarata tecnologías concretas. Esto se explica en la sección del árbol.

## Ciudades y crecimiento

Las ciudades son el motor de todo y suben de nivel con su población. Se fundan con **colonos** o se ganan sumando asentamientos libres.

- **Territorio:** la ciudad controla las casillas a 1 de distancia; la cultura lo amplía a 2 y luego a 3.
- **Mejoras en casillas:** granja, mina, aserradero, pesquería, pastizal, cantera. Se compran con oro y se ven en el mapa.
- **Edificios dentro de la ciudad:** mercado, biblioteca, templo, cuartel, puerto, muralla, entre otros.
- **Población:** la comida llena una barra; al llenarse, la ciudad gana un habitante y produce más.
- **Estabilidad:** cada ciudad nueva y cada guerra la bajan; lujos, templos y costumbres la suben. Con estabilidad baja la ciudad rinde menos y, en extremo, se rebela. Esto evita que expandirse sin límite sea siempre lo mejor.

**Especialización (el centro del sentido de avance):** al llegar a nivel 3, cada ciudad elige un camino permanente, y en los niveles 5 y 7 mejora ese camino.

| Camino | Rinde más en | Ayuda a ganar por |
| --- | --- | --- |
| Forja | Producción y unidades | Dominio |
| Academia | Ciencia | Ciencia |
| Mercado | Oro y rutas comerciales | Economía |
| Santuario | Cultura e influencia | Cultura |
| Embajada | Influencia diplomática y votos | Diplomacia |

Así, el mapa termina mostrando qué clase de civilización construiste, y cada ciudad nueva es una decisión de verdad.

## Árbol de investigación: uno propio por pueblo

Cada pueblo tiene su propio árbol, armado según sus habilidades, sus recursos y su terreno de origen. Para que eso sea construible y balanceable, el árbol de cada pueblo tiene tres capas, y solo la del medio es única:

| Capa | Tecnologías | Quién la tiene | Para qué |
| --- | --- | --- | --- |
| Tronco común | 16 (4 por era) | Todos los pueblos | Lo básico que todos necesitan: fundar, caminos, escritura, leyes. Es la base para balancear |
| Árbol propio | 12 a 14 | Solo ese pueblo | Su identidad: unidades, edificios y bonos que nadie más tiene |
| Ramas de terreno | 18 en total | Cualquiera, según dónde esté | Aparecen al ver o controlar un bioma o recurso. Si los Kauri llegan al mar, pueden aprender pesca |

Un pueblo tiene entre 45 y 50 tecnologías a su alcance, mucho más que el árbol corto del juego que conoces. Con 6 pueblos hay unas 118 en total. En una partida normal de una hora investigas unas 30 a 35: el árbol grande da caminos distintos cada vez, no alarga la partida.

### Cuatro eras

Era de las Aldeas, Era de los Caminos, Era de las Velas y Era de los Engranajes. Pasar de era cambia el aspecto de tus ciudades y unidades en el mapa, que es otra señal visible de avance.

### Cómo el terreno y los recursos deciden el camino

1. **Aparecer:** las ramas de terreno solo se muestran cuando has visto el bioma o el recurso. El árbol crece mientras exploras.
2. **Inspiración:** controlar el recurso de una tecnología la abarata un 30 %. Tener hierro en tu territorio hace barata la Fundición.
3. **Requisitos reales:** algunas tecnologías piden un recurso estratégico conectado. Sin caballos no hay caballería, aunque tengas la tecnología previa.
4. **Doctrinas:** al cerrar cada era eliges 1 de 2 caminos que se excluyen (por ejemplo, Ciudades libres o Corona central). No se puede tener todo, y eso hace que cada partida sea distinta.
5. **Consejero:** propone 3 tecnologías y dice por qué (“tienes 3 casillas de hierro cerca y un rival al lado”). Resuelve el problema de no saber qué camino conviene, sin decidir por ti.

### Ejemplo: los árboles propios de los 3 pueblos del MVP

Cada árbol propio termina en una **tecnología cumbre**, un proyecto grande que empuja hacia la victoria que mejor le va a ese pueblo, aunque puede ganar por cualquiera.

| Era | Tarqa (montaña) | Avelí (costa) | Kauri (selva) |
| --- | --- | --- | --- |
| Aldeas | Terrazas, Vigías de altura, Canteros | Redes, Canoas de balancín, Salinas | Herbolaria, Senderos ocultos, Tallado |
| Caminos | Bronce fundido, Puentes colgantes, Guardia de paso | Faros, Astilleros, Nácar | Remedios, Cerbatanas, Aldeas en los árboles |
| Velas | Acero templado, Fortalezas de roca, Minas profundas | Rutas de las mareas, Flota mercante, Cartas estelares | Jardines medicinales, Guardianes del bosque, Tintes |
| Engranajes | Hornos altos, Túneles, La Gran Forja (cumbre) | Puertos libres, Casco de hierro, El Gran Faro (cumbre) | Farmacopea, Biblioteca viva, El Árbol del Consejo (cumbre) |

La Gran Forja empuja al dominio, El Gran Faro a la economía y El Árbol del Consejo a la cultura. Cada árbol propio trae 2 o 3 unidades únicas y 2 edificios únicos.

### El costo de un árbol por pueblo, y cómo escalar

**Lo que ganas:** cada pueblo se juega distinto, quieres repetir con otro y el terreno de origen pesa desde el turno 1.

**Lo que cuesta:** cada pueblo nuevo son unas 14 tecnologías, 2 o 3 unidades y 2 edificios que hay que diseñar, dibujar y balancear. Con 6 árboles totalmente distintos, balancear sería muy lento; por eso el tronco común es la mitad del árbol.

**Cómo se escala sin romperlo:**

- Todo el árbol vive en archivos de datos (un archivo por pueblo), no en el código. Agregar un pueblo es llenar una plantilla.
- Cada árbol propio sigue la misma forma: 3 o 4 tecnologías por era y una cumbre. Así se comparan entre pueblos.
- El balance se prueba con simulaciones: la IA juega cientos de partidas contra sí misma y se mide la tasa de victoria de cada pueblo, en qué turno gana y por qué vía. Si un pueblo gana mucho más del 1/6 esperado, se ajusta. Aquí tu estadística vale oro.
- El MVP sale con 3 pueblos completos; los otros 3 entran uno por uno después, cada uno con su ronda de simulaciones.

## Condiciones de victoria

Hay seis formas de ganar, y se pueden activar o apagar al crear la partida. Un panel muestra en todo momento qué tan cerca está cada pueblo de cada victoria, así siempre sabes a quién frenar.

| Victoria | Cómo se gana | Qué la frena |
| --- | --- | --- |
| Dominio | Controlar todas las capitales originales (no hace falta borrar a todos) | Murallas, alianzas defensivas, terreno de montaña |
| Ciencia | Terminar el Proyecto Horizonte: 4 etapas construidas en ciudades Academia | Que te capturen una Academia; espionaje rival |
| Economía | Tener 3 rutas comerciales activas con otros pueblos y una reserva de oro alta durante 10 turnos seguidos | Bloqueos navales, guerras que cortan rutas |
| Cultura | Que tu influencia sea la mayor en el 60 % de las ciudades del mundo | Templos y costumbres rivales, fronteras cerradas |
| Diplomacia | Ganar 2 votaciones de liderazgo en el Concilio de los Pueblos, que se forma en la Era de las Velas | Que los rivales se alíen y voten en contra |
| Puntuación | Tener más puntos al llegar al turno límite | Nada: es la victoria por defecto en partidas cortas |

Las tecnologías cumbre de cada pueblo empujan hacia una victoria, pero todas las vías están abiertas para todos. La partida se vuelve una carrera a varias bandas: atacar a quien va a ganar por cultura es tan válido como construir tu propia Academia.

Las metas se ajustan al tamaño del mapa para que cualquier victoria se pueda lograr antes del límite de turnos. En un mapa pequeño, por ejemplo, el Proyecto Horizonte tiene 2 etapas y la reserva de oro dura 5 turnos.

## Después de ganar

Ganar no cierra la partida: te muestra lo que lograste y te da algo nuevo que perseguir.

1. **Crónica de la partida:** al ganar se abre un resumen con gráficas turno a turno (población, ciencia, oro, territorio y fuerza militar de cada pueblo), los momentos clave y en qué turno se decidió todo. Es tu historia en datos.
2. **Seguir jugando, con final:** el mundo continúa hasta el límite de turnos y cada otra victoria que consigas suma una medalla. Al llegar al límite, la partida cierra con la crónica; nunca queda abierta para siempre.
3. **Epílogo de crisis (opcional):** 15 turnos finales con sequías, plagas, rebeliones de ciudades inestables, coaliciones de rivales en tu contra y un pueblo invasor desde el borde del mapa. Sobrevivir suma puntos de legado, y en el turno 15 la partida termina.
4. **Legado (progreso entre partidas):** cada victoria y cada epílogo superado da puntos de legado que desbloquean pueblos, líderes, tamaños de mapa, reglas especiales y niveles de dificultad más altos que el máximo actual.
5. **Retos:** mapas con semilla fija y una condición rara (“gana por cultura sin fundar más de 3 ciudades”), para repetir y mejorar tu propio récord.

Esto responde directo a tu queja: el final de una partida es el comienzo de la siguiente meta, y cada partida deja algo desbloqueado.

## Diplomacia e IA rival

La diplomacia es simple de usar y tiene memoria. Se abre tocando la capital de otro pueblo, no desde un menú aparte.

- **Estados:** guerra, tregua, paz y alianza. Romper un acuerdo baja tu confianza con todos los pueblos, no solo con el traicionado.
- **Acuerdos:** ruta comercial, intercambio de tecnología (solo del tronco común y de terreno, nunca del árbol propio), fronteras abiertas, alianza defensiva y voto en el Concilio.
- **Confianza (0 a 100):** cada rival recuerda lo que hiciste y dice por qué te acepta o te rechaza una propuesta.

**Personalidad de cada líder rival:** conquistador, mercader, sabio, místico, expansionista o prudente. La personalidad decide hacia qué victoria va y cómo reacciona a ti.

**Cómo piensa la IA:** cada turno puntúa sus posibles acciones (atacar, fundar, investigar, comerciar, defender) según su personalidad, sus amenazas cercanas y qué tan cerca está cada pueblo de ganar. Si alguien va a ganar, los demás se coordinan para frenarlo.

**Dificultad:** en los niveles bajos la IA comete errores a propósito; en los altos juega mejor y, solo en el máximo, recibe ventajas de recursos. Así la dificultad alta se siente inteligente y no tramposa.

**Turnos rápidos:** los rivales juegan en segundos y solo ves lo que pasó dentro de tu vista, para que esperar nunca alargue la partida.

## Estilo visual, pantalla limpia y partidas con final

La profundidad está en las decisiones, no en la cantidad de menús ni en la duración. Esa es la regla que resuelve la tensión entre “más árbol y más victorias” y “limpio y con final”.

### Pantalla limpia

1. **El mapa ocupa toda la pantalla.** Nada fijo en los costados.
2. **Arriba, una sola línea** con oro, ciencia y cultura. Abajo a la derecha, un botón grande de terminar turno.
3. **Tocar para ver:** al tocar una ciudad, unidad o casilla aparece una tarjeta pequeña junto a ella con lo que puedes hacer ahí. Se cierra al tocar fuera.
4. **Sin pestañas.** El árbol de investigación se abre a pantalla completa al tocar el número de ciencia; la diplomacia, al tocar la capital rival. Son las únicas dos pantallas aparte.
5. **Un aviso a la vez,** abajo al centro, y solo si pide una decisión.

### Partidas con final

| Tamaño del mapa | Límite de turnos | Duración aproximada |
| --- | --- | --- |
| Pequeño (16×16, 2 rivales) | 40 | 30 a 40 min, partida rápida |
| Mediano (24×24, 4 rivales) | 60 | Cerca de 1 hora, partida normal |
| Grande (32×32, 6 rivales) | 80 | 1 h 30 a 2 h |

Toda partida termina: si nadie gana antes, al llegar al límite gana quien tenga más puntos y la crónica cierra el juego. Lo que mantiene el ritmo: pocos recursos (3 globales y la comida dentro de cada ciudad), compras instantáneas con oro en vez de colas de producción, metas de victoria ajustadas al mapa y rivales que juegan en segundos. La partida se guarda sola, así que una hora se puede jugar en dos ratos.

### Estilo visual

Figuras simples low-poly, como te gustaron, pero con look propio de **maqueta de mesa**: casillas hexagonales con altura real (las montañas suben, el agua se mueve), luz suave de atardecer y bordes del mapa que caen como una mesa.

- **Pueblos fáciles de distinguir:** cada uno tiene un color, una forma de techo y un detalle en sus unidades (sombrero, capa, escudo). Se reconocen de lejos sin leer nada.
- **Las eras se ven:** las chozas pasan a casas de piedra, luego a puertos y talleres; las unidades cambian de equipo.
- **Arte hecho con código:** árboles, montañas, casas y unidades se arman con formas básicas (conos, cubos, cilindros) y colores planos. No hace falta dibujante ni modelador 3D para empezar, y todo se ve coherente.

## Primera versión jugable y lo que viene después

La primera versión (MVP) tiene que ser una partida completa y divertida de principio a fin, aunque con menos contenido. Todo lo demás se suma encima sin rehacer nada.

| Parte | Primera versión | Después |
| --- | --- | --- |
| Pueblos | 3: Tarqa, Avelí, Kauri | Sahrun, Brumales, Ivará, y más por legado |
| Árbol | Tronco común (16), 3 árboles propios, 9 tecnologías de terreno | Las 18 de terreno, doctrinas, árboles de los pueblos nuevos |
| Victorias | Dominio, Ciencia, Puntuación | Economía, Cultura, Diplomacia con el Concilio |
| Mapa | Pequeño y mediano | Grande, recursos naturales únicos, retos con semilla |
| Ciudades | Niveles, mejoras, especialización Forja y Academia | Mercado, Santuario, Embajada, estabilidad completa |
| Rivales | 1 personalidad, 2 dificultades, guerra y paz | 6 personalidades, confianza, acuerdos, 5 dificultades |
| Después de ganar | Crónica con gráficas básicas, seguir jugando | Epílogo de crisis, legado, medallas |
| Arte | Formas básicas hechas con código | Animaciones, cambios por era, sonido |

### Una era futura: el espacio

La meta más grande de una civilización, explorar y dominar otros planetas, llega en una versión futura como una quinta era: la **Era de las Estrellas**. No entra en la primera versión, pero el diseño le deja la puerta abierta desde ya.

- **Cómo se llega:** terminar el Proyecto Horizonte (la victoria por Ciencia) deja de ser el final y se vuelve el lanzamiento. Quien lo complete primero abre la era espacial para el mundo entero.
- **Qué cambia:** aparece un segundo mapa, el sistema estelar, con varios planetas. Cada planeta es un mapa pequeño de hexágonos con su propio terreno y recursos que no existen en tu mundo de origen.
- **Qué se hace allá:** explorar con sondas, fundar colonias, defenderlas y disputar planetas con los rivales que también lleguen.
- **Nuevas formas de ganar:** dominar el sistema (controlar la mayoría de los planetas) o completar una gran obra científica más allá de él.
- **Árboles propios:** cada pueblo gana una rama espacial que sigue su identidad; por ejemplo, los Avelí con naves de carga y los Tarqa con minería de asteroides.

Para que esto no obligue a rehacer nada, desde la primera versión el motor guarda cada mapa como un “mundo” separado y los árboles viven en archivos de datos, así que agregar la quinta era es sumar un mundo y nuevas ramas.

### Cómo se construye

- **Primero en la web:** el juego se hace en TypeScript con Three.js, una librería para dibujar en 3D en el navegador. Corre en el Safari del iPad y en tu PC, se publica gratis como página (por ejemplo en GitHub Pages) y se agrega a la pantalla de inicio del iPad como si fuera una app.
- **El motor del juego va aparte de la pantalla:** las reglas (mapa, turnos, combate, investigación, IA) son un módulo sin dibujo. En tu PC corre con Node para probarlo y simular miles de partidas.
- **Después, la app del iPad:** una app mínima en Swift que lleva el juego web adentro, a pantalla completa, así que no se reescribe nada. Se compila e instala desde WSL con [xtool](https://github.com/xtool-org/xtool), que necesita el archivo de Xcode y un Apple ID. Con un Apple ID gratis hay que reinstalarla cada 7 días.
- **Riesgo conocido del paso a app:** hay quien reporta que la conexión USB entre WSL y el aparato no le funcionó; la salida es generar el archivo .ipa e instalarlo con una herramienta de Windows ([experiencia en WSL](https://zenn.dev/mnonamer/articles/ios-dev-on-wsl-with-xtool?locale=en)). Si ese paso se complica, la versión web en la pantalla de inicio sigue sirviendo.

## Cronograma

Empieza el 22 de diciembre de 2026 con la versión web, que queda jugable el 11 de abril de 2027; la app del iPad sigue del 12 al 25 de abril. El ritmo es de unas 7 horas por semana (1 a 1,5 horas al día, 5 días), con libres el 24, 25 y 31 de diciembre y el 1 de enero, sin chocar con las semanas fuertes de la tienda.

| Etapa | Fechas |
| --- | --- |
| Etapa 0: preparar la web | 22 dic – 28 dic 2026 |
| 1. Motor del juego | 29 dic 2026 – 10 ene 2027 |
| 2. Mapa en pantalla | 11 ene – 24 ene 2027 |
| 3. Turnos y ciudades | 25 ene – 14 feb 2027 |
| 4. Investigación y pueblos | 15 feb – 7 mar 2027 |
| 5. Rivales y victorias | 8 mar – 28 mar 2027 |
| 6. Pulir y crónica | 29 mar – 11 abr 2027 |
| **Versión web jugable (hito)** | **11 abr 2027** |
| 7. Pasar a app del iPad | 12 abr – 25 abr 2027 |
| (Tienda en línea: pruebas de anuncios, semanas fuertes) | 11 ene – 31 ene 2027 |

1. **Etapa 0, preparar la web (22 al 28 dic):** Node, TypeScript y Three.js en tu PC; una página con un hexágono en 3D publicada, abierta en el Safari del iPad y agregada a la pantalla de inicio.
2. **Motor del juego (29 dic al 10 ene):** TypeScript pensado desde Python; mapa hexagonal generado con semilla, terrenos y recursos, probado en la consola con Node.
3. **Mapa en pantalla (11 al 24 ene):** el mapa en 3D con formas simples en el navegador, mover y acercar con los dedos en el iPad, tocar una casilla y ver su tarjeta.
4. **Turnos y ciudades (25 ene al 14 feb):** unidades que se mueven y pelean con resultado previsto, fundar y hacer crecer ciudades, comprar con oro, terminar turno.
5. **Investigación y pueblos (15 feb al 7 mar):** el tronco común, los 3 árboles propios y 9 tecnologías de terreno, todo en archivos de datos; el consejero que sugiere 3 opciones.
6. **Rivales y victorias (8 al 28 mar):** la IA que puntúa acciones, guerra y paz, las victorias de la primera versión y simulaciones para balancear los 3 pueblos.
7. **Pulir y crónica (29 mar al 11 abr):** crónica con gráficas, guardado automático, límite de turnos ajustado para que la partida normal dure cerca de una hora, y una partida completa de prueba en el iPad.
8. **Pasar a app del iPad (12 al 25 abr):** xtool en WSL y una app de Swift que lleva el juego adentro, instalada en el iPad.

Si el semestre 2027-1 empieza antes de abril, las etapas 5 a 8 se estiran al mismo ritmo de horas; la fecha se ajusta, el orden no. La versión 2 (más pueblos, las otras victorias, el epílogo de crisis, el legado y, más adelante, la era espacial) se planea al terminar la primera, por bloques de un mes.

## Decisiones tomadas

| Tema | Decisión | Estado |
| --- | --- | --- |
| Plataforma | Primero web (Safari del iPad y PC), después app del iPad con el juego web adentro | Decidido por Samir |
| Duración | Partida normal de cerca de una hora (60 turnos); siempre tiene final | Decidido por Samir |
| Era espacial | Versión futura, se abre con el Proyecto Horizonte | Decidido por Samir |
| Pueblos de la primera versión | Tarqa, Avelí y Kauri | Provisional, se puede cambiar |
| Segunda victoria de la primera versión | Ciencia (además de Dominio y Puntuación) | Provisional, se puede cambiar |
