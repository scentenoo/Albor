# Contratos entre módulos

**Versión de formato actual: 6** (2026-12-22, etapa 5: rivales y victorias; ver "Rivales y victorias"; la etapa 6, "Pulir y crónica", no la sube). Explica `src/engine/types.ts`. Si este documento y el código no coinciden, **manda `types.ts`** y se
corrige este texto. Solo **arquitecto** cambia ambos, con OK del integrador.

## Flujo

```
  Toque en el iPad (UI)        IA rival (src/engine/ai)        Pruebas / simulador
            \                          |                           /
             +---------------> Accion (JSON) <--------------------+
                                       |
                                       v
                 motor.aplicarAccion(estado, accion)   <-- DatosJuego (src/data, cargado una vez)
                                       |
                    ResultadoAccion: { ok, estado nuevo, eventos } | { ok: false, motivo }
                                       |
                                       v
                                 EstadoJuego  --->  guardado: serializar / cargarPartida (motor) + localStorage (UI)
                                       |
                                       v
                  render (src/render) y UI (src/ui): SOLO LEEN y dibujan
```

## Invariantes (reglas que nadie rompe)

1. **El estado es JSON puro.** Solo objetos planos, arrays, números, strings, booleanos y `null`.
   Nada de `Map`, `Set`, clases, funciones, fechas ni `undefined`. Prueba: `JSON.parse(JSON.stringify(e))`
   es igual a `e` y la partida sigue igual.
2. **En el estado no hay campos opcionales:** lo que puede faltar es `T | null`. En los **datos**
   (`Def*`) sí hay `campo?:`, porque en un JSON escrito a mano se omite lo que no aplica.
3. **El motor nunca muta el estado que recibe.** `aplicarAccion` devuelve un estado nuevo. Los
   parámetros son `SoloLectura<EstadoJuego>`, así TypeScript marca error si alguien intenta escribir en ellos.
   **Desde el 22 dic el estado devuelto comparte partes con el de entrada** (copia ligera, ver
   "Estados que comparten partes" abajo): por eso el de entrada y el devuelto son **de solo lectura para
   todos**, no solo para el motor. Desde la etapa 6 **(I)** también el estado que devuelven `aplicarAccion` y
   `jugarTurno` es `SoloLectura<EstadoJuego>`: tsc marca a quien intente escribirlo.
4. **Solo las acciones cambian el estado.** La UI, la IA y las pruebas mandan `Accion`; nadie edita
   campos a mano. El render solo lee.

### Estados que comparten partes (copia ligera, 2026-12-22)

`aplicarAccion` ya no copia el estado entero (`structuredClone`): usa `clonarParaAccion` (`src/engine/util.ts`),
que copia todo **salvo lo grande**, que pasa compartido (el mismo objeto en memoria en los dos estados):
- cada `Casilla` se copia por encima (`{ ...c }`), pero su `hex`, `vestigio` y `asentamiento` son los
  mismos objetos que en el estado de entrada;
- la niebla se copia con `slice()` (arreglo nuevo de números);
- la crónica tiene arreglos nuevos, pero cada registro de turno es el mismo objeto.

Viniendo de Python: es como `copy.copy` en vez de `copy.deepcopy` para esas partes. Si alguien hace
`nuevo.mundos[0].casillas[5].vestigio.tipo = 'x'`, **también cambia el estado viejo** (y la partida
guardada, el deshacer, la comparación de la IA...). El JSON sigue igual que antes (mismo orden de claves).

Reglas para todos (UI, render, IA, pruebas, simulador, scripts):
1. **El estado de entrada y el devuelto son de solo lectura.** Nadie les asigna campos, ni hace `push`,
   `splice`, `sort`, `reverse`, `fill` ni `delete` sobre sus arreglos u objetos. Para ordenar: `[...arr].sort(...)`.
2. **Quien necesite cambiar algo copia antes, en profundidad**: `structuredClone(estado)` (≈ `copy.deepcopy`)
   y cambia solo la copia. Así lo hace `?vitrina` (`src/ui/vitrina.ts`) y así deben hacerlo las pruebas que
   arman situaciones a mano. Una copia por encima (`{ ...estado }`) **no basta**.
3. Cambiar a mano una copia solo se permite en pruebas y en `?vitrina`; en una partida real el estado
   cambia solo por acciones (invariante 4). Si esa copia se le pasa al motor, debe seguir cumpliendo la invariante 1.
4. El motor tampoco cambia por dentro `hex`, `vestigio`, `asentamiento` ni un registro de crónica ya
   escrito: cuando algo de eso cambia, lo **reemplaza** por un objeto nuevo en la copia (regla de motor).
5. Comprobación: `src/engine/copia-ligera.ts` (`comprobarCopiaLigera`, `congelarTodo`, `motorReferencia`)
   congela la entrada con `Object.freeze` recursivo y compara con `aplicarAccionReferencia` (copia entera).
   Una prueba de `tests/` que congele los estados con `congelarTodo` encuentra a quien escriba donde no debe.
5. **Determinismo.** Todo el azar sale de `estado.rng` (mulberry32). Misma `semilla` + mismas
   acciones = mismo estado, en Node y en Safari. Nunca `Math.random` ni `Date.now` en el motor ni la IA.
6. **Orden de iteración explícito.** Jugadores en el orden de `ordenJugadores`; ciudades y unidades
   ordenadas por la parte numérica del id ("c2" antes que "c10"). No depender del orden de las claves.
7. **Ids estables.** `"j0"`, `"c1"`, `"u1"`, `"a1"`; los de ciudad y unidad salen de `contadores`, nunca
   se reutilizan aunque la unidad muera. Los ids de datos son kebab-case sin tildes.
8. **Un mundo por ahora**, `"origen"`. Todo lo que tiene posición dice en qué mundo está.
9. **Combate sin azar.** `preverCombate` y la acción `atacar` usan la misma función.
10. **Toda partida termina** al llegar a `limiteTurnos`.
11. **Redundancias vigiladas:** `Casilla.dueno == ciudades[Casilla.ciudadDuena].dueno`;
    `Ciudad.nivel` es el que da su población; `Casilla.hex` coincide con su índice.
12. **Mapa generado válido** (desde formato 2): `Casilla.rio` solo en tierra; ninguna casilla tiene a la
    vez vestigio y asentamiento; no hay vestigio, asentamiento ni recurso en una casilla de inicio;
    los inicios cumplen las distancias y la regla de terreno de origen de `reglas.generacion`, y cada
    casilla de inicio es tierra transitable cuyo terreno tiene `generacion.banda` `'llano'` o `'colina'`
    (nunca montaña, aunque la montaña sea transitable).

## Tipos, quién los produce y quién los usa

| Tipo | Para qué | Produce | Consume |
| --- | --- | --- | --- |
| `Hex`, `Lugar` | Coordenada axial `{q, r}`; lugar = mundo + hex | motor | todos |
| `Id*` | Alias de string que documentan qué id es | motor (estado), datos (`Def*`) | todos |
| `EstadoJuego` | La partida entera; es lo que se guarda | motor | UI, render, IA, pruebas |
| `Jugador` | Tesoro, cultura, investigación, tecnologías, capital original | motor | UI, IA |
| `Mundo`, `Casilla` | Mapa como array plano + niebla por jugador | motor | render, UI, IA |
| `Ciudad`, `Unidad` | Lo que hay sobre el mapa | motor | render, UI, IA |
| `RelacionDiplomatica` | Guerra o paz por par de jugadores (`"j0\|j2"`) | motor | UI, IA |
| `Cronica`, `RegistroTurno` | Foto por turno para las gráficas + hitos | motor | UI (crónica), simulador |
| `ApiCronica` (`cronica.ts`) | Momentos clave y turno decisivo para la pantalla final (etapa 6) | motor | UI (crónica), pruebas |
| `ApiGuardado`, `ResultadoCarga` (`guardado.ts`) | Estado → texto y texto → estado validado (etapa 6) | motor | UI (`ui/guardado.ts`, menú de inicio), pruebas |
| `VictoriaLograda`, `EstadoFinal` | Medallas y si la partida sigue | motor | UI, simulador |
| `ConfigPartida` | Semilla, tamaño, pueblos, dificultad, victorias activas | UI, simulador | motor |
| `Accion` | Unión discriminada: lo único que cambia el estado | UI, IA, pruebas | motor |
| `ResultadoAccion`, `Evento` | Estado nuevo + qué pasó (avisos, resumen rival) | motor | UI, IA, pruebas |
| `PrevisionCombate` | Daño exacto antes de atacar | motor | UI (tarjeta), IA |
| `SugerenciaInvestigacion` | El consejero: 3 tecnologías con motivo | motor | UI (árbol), IA |
| `ProgresoVictorias` | Qué tan cerca está cada uno de cada vía | motor | UI (panel), IA |
| `Motor`, `CrearMotor` | La API pública | motor | UI, IA, simulador, pruebas |
| ~~`JugarTurnoIA`~~ → `ApiIA` (formato 6: `decidirTurno`, `jugarTurno`, `OpcionesIA`, `TurnoIA`) | Turno completo de un rival | IA (`src/engine/ai/index.ts`) | UI (tras terminar turno), simulador, pruebas |
| `ApiDiplomacia`, `ApiVictorias`, `ApiEventos` (formato 6) | Relación y tregua, progreso de victorias, qué evento ve cada jugador (`diplomacia.ts`, `victorias.ts`, `eventos.ts`) | motor | motor, IA, UI, pruebas |
| `DefPersonalidad`, `FactorIA`, `FrasesPersonalidad`, `DefDificultadIA` (formato 6) | Pesos y frases de cada personalidad; cómo juega cada dificultad | datos-pueblos (`personalidades.json`, `reglas.json`) | IA, UI (tarjeta de diplomacia) |
| `DatosJuego`, `Def*`, `Efecto`, `Reglas*` | Contenido y números del juego | datos-pueblos (JSON) | motor, UI (nombres, colores) |
| `SoloLectura<T>` | Versión de solo lectura profunda de un tipo | — | firmas de la API |
| `AspectoTerreno` (en `DefTerreno.aspecto?`) | Color y relieve de la casilla en 3D | datos-pueblos (`terrenos.json`) | render (el motor lo ignora) |
| `BandaAltura`, `Clima`, `GeneracionTerreno` | Dónde pone cada terreno el generador | datos-pueblos (en `DefTerreno`) | motor (generador) |
| `ReglasGeneracion` | Números del generador que no dependen del tamaño | datos-pueblos (`reglas.json`) | motor |
| `ApiHex`, `ApiAleatorio`, `ApiNiebla`, `DimensionesMapa`, `Punto2D`, `Sorteo` | Firmas de `hex.ts`, `aleatorio.ts`, `niebla.ts` | motor | render, UI, IA, pruebas |
| `ApiRendimiento`, `RendimientoCiudad` (etapa 3) | Rendimiento de casillas y ciudades, costos de compra, vida máxima de ciudad (`rendimiento.ts`) | motor | motor (cierre de turno), UI (tarjetas), IA, pruebas |
| `ReglasCombate` (etapa 3) | Números de la fórmula de combate | datos-pueblos (`reglas.json`) | motor |
| `ApiInvestigacion`, `InfoTecnologia`, `EstadoTecnologia` (etapa 4) | Árbol del jugador, costo real, inspiración, por qué no se puede, era (`investigacion.ts`) | motor | motor, UI (árbol), render (aspecto por era), IA, pruebas |
| `ArchivoPueblo` (etapa 4) | Forma de `src/data/pueblos/<id>.json`: pueblo + árbol propio + únicos | datos-pueblos | `src/data/index.ts` |
| `ApiCaminos` (etapa 4c) | Camino en una casilla, puerto, capital, ciudades conectadas (`caminos.ts`) | motor | motor (mover, conexión), render (caminos y puentes), UI (tarjetas), IA, pruebas |

### Detalles que importan

- **Mapa:** `Mundo.casillas` es un array de `ancho*alto`. `fila = r`, `columna = q + floor(r/2)`,
  `indice = fila*ancho + columna` (mapa rectangular "odd-r" en coordenadas axiales). La niebla usa el
  mismo índice: `0` nunca visto, `1` visto antes, `2` visible ahora. Las funciones de conversión las
  da el motor (`hex.ts`); nadie calcula índices a mano.
- **Turnos:** uno tras otro (`jugadorActivo`). El humano manda `terminar-turno`; luego la UI llama a
  la IA por cada rival en orden. Cuando termina el último de `ordenJugadores`, se guarda un
  `RegistroTurno` y sube `turno`. (Formato 6: la UI llama a `decidirTurno` de `ApiIA`; ver "Rivales y victorias".)
  **Desde formato 3 los ingresos se cobran al cerrar el turno de cada
  jugador** (dentro de su `terminar-turno`, evento `ingresos`); orden exacto en "Turnos y ciudades".
- **Datos al motor:** `crearMotor(datos)` se llama una vez; el `Motor` guarda los datos y sus funciones
  tienen la firma corta pedida (`aplicarAccion(estado, accion)`, etc.). Los datos no viajan en el
  estado; el estado guarda `versionDatos` para avisar si un guardado viene de otros datos.
- **Errores:** acción inválida → `{ ok: false, motivo }` en español, listo para mostrar. Config de
  partida inválida → `crearPartida` lanza `Error` (es un error de programación, no del jugador).
- **Proyecto Horizonte:** acción propia `comprar-etapa-horizonte` en una ciudad Academia; costos en
  `reglas.horizonte` (o, si existe, `reglasPorTamano[tamano].costoOroPorEtapaHorizonte`, que los reemplaza en
  ese tamaño; ver "Rivales y victorias"); cuántas etapas hacen falta, en `reglasPorTamano`. Las etapas cuentan para quien
  sea dueño de la ciudad; perder la Academia es perder sus etapas.
- **Dominio:** controlar todas las ciudades con `esCapitalOriginal` (usa `Jugador.capitalOriginal`).
- **Seguir jugando:** la primera victoria pasa `final` a `'ganada'`; se sigue hasta el límite sumando
  victorias a `victorias`. Con `seguirTrasVictoria: false` (simulador) pasa directo a `'terminada'`.
- **Diplomacia:** formato 6: `paz`, `guerra` y `tregua`; las partidas empiezan en paz. `alianza` sigue
  reservada. Reglas en "Rivales y victorias".
- **IA y niebla:** la IA no usa casillas con niebla `0` para ese jugador ni unidades ajenas sin niebla 2;
  sí puede leer datos públicos (puntos, progreso de victorias, diplomacia). Su azar es un generador
  local derivado de `rng + jugador + turno` (fórmula en `ApiIA`), sin tocar `estado.rng`.
- **Efectos:** ventajas de pueblo, edificios, tecnologías y especializaciones usan la misma unión
  `Efecto`. Si un dato necesita un efecto nuevo, se pide aquí; no se inventa en el JSON.
- **Puertas abiertas:** `TamanoMapa`, `Dificultad`, `Personalidad`, `FactorIA`, `Especializacion`, `Era`,
  `ViaVictoria` (`ViaVictoriaFutura` ya listada), `CategoriaRecurso` (`natural-unico`),
  `Mundo.clase`, `EstadoDiplomatico`, `Evento`, `Efecto`, `CondicionAparicion` y
  `EstadoTecnologia` son uniones que se amplían. Doctrinas: aún no existen (ver P4-8). Al ampliar una,
  TypeScript señala cada `switch` que falta completar.

## Generación del mapa (formato 2)

`crearPartida` arma el mundo `"origen"` solo con datos; **el motor no escribe ids de terreno a mano**.
Pasos (todo el azar sale de `rng`, en este orden):

1. **Altura, temperatura y humedad** por casilla (ruido suave con semilla, 0..1; la temperatura baja
   hacia la fila 0 y la última). El método de ruido lo elige motor.
2. **Banda de altura**, por orden (percentiles, no umbrales): la `fraccionAgua` más baja es agua; el
   agua con alguna vecina de tierra es `'costa'`, la otra `'agua-profunda'`. De la tierra, la
   `fraccionMontana` más alta es `'montana'`, la `fraccionColina` siguiente `'colina'`, el resto `'llano'`.
3. **Clima** de la tierra, por orden: `fraccionFrio` más fría → `'frio'`; del resto, `fraccionSeco` más
   seca → `'seco'` y `fraccionHumedo` más húmeda → `'humedo'`; lo demás `'templado'`.
4. **Terreno:** entre los `DefTerreno` con `generacion.banda` igual y `climas` que incluye el clima (u
   omitido), uno al azar con `frecuencia` como peso. Si ninguno calza con el clima, entre todos los de
   esa banda. Terrenos sin `generacion` nunca salen. Así costa y océano se distinguen por la banda,
   no por un id fijo.
5. **Ríos:** `reglasPorTamano.rios` intentos; nacen en colina o montaña, bajan a la vecina más baja
   hasta tocar agua, otro río o `largoMaximoRio`; si quedan con menos de `largoMinimoRio`, se descartan.
   Solo marcan `rio: true` en tierra.
6. **Inicios** (uno por jugador, en el orden de `config.jugadores`): tierra transitable cuyo terreno
   tiene `generacion.banda` `'llano'` o `'colina'` (aclaración del 21 dic: la montaña no sirve de inicio), a
   `margenBordeInicio` o más del borde, a `distanciaMinimaInicios` o más de otro inicio, y con al menos
   `minimoCasillasOrigen` casillas (contando la propia) a distancia ≤ `radioOrigen` cuyo terreno esté
   en `DefPueblo.terrenosOrigen` (lista vacía = cualquier tierra). Se guarda en `Jugador.inicio`.
   Aclaración del 21 dic (etapa 4): `terrenosOrigen` puede incluir terrenos de **agua** (p. ej. `["costa"]`
   para Avelí); con lista no vacía cuenta **cualquier** casilla de esos terrenos, sea tierra o agua. La
   casilla de inicio en sí sigue siendo tierra `'llano'` o `'colina'`.
   **Inicio con agua** (regla del integrador, 21 dic, etapa 4c; ya hecha por motor): si `terrenosOrigen` del pueblo
   tiene algún terreno con `esAgua`, entre los inicios válidos se usan solo los que tienen **al menos una vecina de
   agua** (radio 1), para que la capital pueda comprar un puerto desde el turno 1. Si ninguno la cumple, se usan
   los válidos de antes (resguardo: la generación no falla por esto). Después sigue igual ("la mitad más lejana").
7. **Asentamientos libres** (`reglasPorTamano.asentamientosLibres`, ids `"a1"`, `"a2"`…, nombres de
   `nombresAsentamientos`) y **vestigios** (`reglasPorTamano.vestigios`, tipo según `pesosVestigio`),
   en tierra transitable, respetando `distanciaInicioAsentamiento`, `distanciaEntreAsentamientos` y
   `distanciaInicioVestigio`.
8. **Recursos:** cada casilla libre (sin inicio, vestigio ni asentamiento) que admite algún recurso
   recibe uno con probabilidad `densidadRecursos`, elegido por `DefRecurso.frecuencia` entre los que
   admiten ese terreno. `natural-unico` no se reparte en el MVP.
9. **Niebla inicial:** `nieblaInicial(mundo, inicio, radioVisionInicial)` por jugador (más tarde, también
   la visión de las unidades iniciales).

Si algo no cabe (inicios, origen, distancias, cantidades exactas), se descarta el mapa y se repite
desde el paso 1 **sin reiniciar `rng`**; tras `intentosGeneracion` intentos, `Error` en español.

## Mínimo de datos para `crearPartida` (etapa 1)

En la etapa 1 todavía no hay tecnologías, unidades, edificios ni especializaciones. `crearPartida`
debe funcionar con:

| Campo de `DatosJuego` | Mínimo en etapa 1 |
| --- | --- |
| `version` | `"mvp-0"` o similar |
| `terrenos` | completos, con `generacion`; al menos uno por cada `BandaAltura` (si falta una banda → `Error`) |
| `recursos`, `mejoras` | completos o `{}` (`DefRecurso.mejora` puede apuntar a una mejora de `mejoras.json`) |
| `pueblos` | al menos `plantilla-pueblo.json` (id `"plantilla"`), con `terrenosOrigen` válidos y `unidadesIniciales: []` |
| `edificios`, `unidades`, `tecnologias`, `especializaciones` | `{}` |
| `eras` | `[]` o las 4 eras |
| `reglas` | completo (incluye `generacion`); los ids que apunta (`premiosVestigio.unidad`, `horizonte.tecnologiaRequerida`) pueden no existir aún |
| `reglasPorTamano` | `pequeno` y `mediano` completos |

Reglas de tolerancia (para no romper nada mientras llegan los datos):
- `DefPueblo.tecnologiaInicial` y `cumbre` pueden apuntar a tecnologías que aún no existen.
  `crearPartida` pone `tecnologiaInicial` en `tecnologiasConocidas` **solo si existe** en
  `datos.tecnologias`; si no, queda `[]`.
- `DefPueblo.unidadesIniciales`: cada id **debe** existir en `datos.unidades`, si no → `Error` (por eso
  la plantilla lleva `[]`).
- Prueba de datos de la etapa 1: valida terrenos, recursos, mejoras y `terrenosOrigen`. Desde la
  etapa 3 valida también unidades, edificios, especializaciones y los ids de `reglas`; desde la
  etapa 4, tecnologías (`tecnologiaInicial`, `cumbre`, requisitos).

## Funciones auxiliares públicas (formato 2)

Solo firmas en `types.ts`; la lógica la escribe motor. Se importan directo del archivo:

| Archivo | Interfaz | Exporta |
| --- | --- | --- |
| `src/engine/hex.ts` | `ApiHex` | `vecinos(h)`, `vecinosEnMapa(dim, h)`, `distancia(a, b)`, `anillo(centro, radio)`, `hexesEnRadio(centro, radio)`, `igualHex(a, b)`, `dentroDelMapa(dim, h)`, `indiceDeHex(dim, h) → number \| null`, `hexDeIndice(dim, i)`, `hexAPixel(h, tamano) → {x, y}`, `pixelAHex(p, tamano) → Hex` (etapa 2) |
| `src/engine/aleatorio.ts` | `ApiAleatorio` | `rngDesdeSemilla(semilla)`, `aleatorio(rng) → {valor, rng}`, `enteroAleatorio(rng, min, max) → {valor, rng}` |
| `src/engine/niebla.ts` | `ApiNiebla` | `nieblaInicial(dim, inicio, radio)`, `nivelNiebla(estado, jugador, lugar)` |
| `src/engine/rendimiento.ts` | `ApiRendimiento` | `efectosDeJugador`, `efectosDeCiudad`, `rendimientoCasilla`, `rendimientoCiudad`, `ingresoJugador`, `vidaMaxCiudad`, `costoCompra` (etapa 3) |

- `dim` es cualquier objeto con `ancho` y `alto` (un `Mundo` sirve).
- Orden de `vecinos`: E, NE, NO, O, SO, SE = `(+1,0) (+1,-1) (0,-1) (-1,0) (-1,+1) (0,+1)`. La fila 0
  está arriba (y crece hacia abajo). `anillo` empieza en `centro + radio·SO` y recorre E, NE, NO, O, SO, SE.
- `hexAPixel`: hexágonos con punta arriba; `x = tamano·√3·(q + r/2)`, `y = tamano·1,5·r`. El render
  usa `y` como `z` del mundo 3D.
- `pixelAHex` (etapa 2): lo inverso. `q = (√3/3·x − y/3)/tamano`, `r = (2/3·y)/tamano`, luego redondeo
  cúbico (redondear q, r y s = −q−r, y recalcular la que más se movió). Cumple
  `pixelAHex(hexAPixel(h, t), t) == h`; un punto dentro del hexágono da esa casilla; un punto justo en
  el borde de 2 casillas (o el vértice de 3) da una de ellas, siempre la misma; no filtra el mapa
  (usar `indiceDeHex`); nunca devuelve `-0`.
- Las funciones son puras: no guardan nada por dentro; `aleatorio` devuelve el rng nuevo y quien
  llama lo guarda (en el motor, en el estado que devuelve).
- Para comprobar el contrato, la prueba hace `import * as hex from '../src/engine/hex.ts'` y
  `const revisar: ApiHex = hex;` (tsc avisa si falta o sobra algo en la firma).

## Mapa en pantalla: render y UI (etapa 2)

**Quién escribe el estado.** Solo el motor crea estados (`crearPartida`, `aplicarAccion`). Hay **un solo
lugar** en la UI que guarda la partida actual (p. ej. `let estado` en `src/main.ts` o `src/ui/partida.ts`)
y la **reemplaza** por lo que devuelve el motor; nunca cambia un campo (ni del estado nuevo ni del
viejo: comparten partes, ver "Estados que comparten partes"). Las funciones de `src/render` y
`src/ui` reciben `SoloLectura<EstadoJuego>` y `SoloLectura<DatosJuego>` y solo leen.
- `src/render` puede importar: `import type` de `types.ts`, `hex.ts`, `niebla.ts` y Three.js. **No**
  importa `motor.ts`, `generador.ts` ni nada que cree o cambie estados (lo revisa una prueba).
- `src/ui` (y `main.ts`) además pueden importar `motor.ts` (`crearMotor`), `rendimiento.ts` (etapa 3) y `src/data/index.ts`.

**Jugador de la pantalla:** el primero de `ordenJugadores` con `esHumano: true`. Su niebla decide qué
se dibuja y qué dice la tarjeta. Si no hay humano (no pasa en el MVP), `Error`.

**Crear la partida en el navegador.** La semilla se elige **fuera del motor**, en la UI: `?semilla=42`
en la dirección si viene (para repetir un mapa), si no `crypto.getRandomValues(new Uint32Array(1))[0]`
(entero 0..2³²−1). En la UI sí se puede, porque el motor solo recibe el número ya elegido. Config de
esta etapa: `tamano` `'mediano'` (o `?tamano=pequeno`), `jugadores` = humano + `reglasPorTamano[tamano].rivales`
rivales, todos con pueblo `"plantilla"` (único que existe), `dificultad: 'facil'`,
`victoriasActivas: ['dominio', 'ciencia', 'puntuacion']`, `seguirTrasVictoria: true`. Una semilla
inválida en la dirección (no entero, fuera de rango) se ignora y se sortea otra.

**Cámara al inicio:** centrada en `hexAPixel(jugadorPantalla.inicio.hex, tamano)` del mundo
`inicio.mundo`.

**Niebla** (`Mundo.niebla[jugadorPantalla][indice]`):

| Niebla | Se dibuja | Tarjeta al tocar |
| --- | --- | --- |
| `0` nunca visto | Casilla de "niebla": **mismo color y mismo relieve para todas** (elige interfaz-arte), para no delatar si es agua, tierra o montaña. Sin río, recurso ni nada encima | No se abre (tocar ahí cierra la que esté abierta) |
| `1` visto antes | Terreno, río y recurso, más oscuros o desaturados | Terreno, rendimiento, defensa, movimiento, recurso, río. Dice "Visto antes" |
| `2` visible | Todo: terreno, río, recurso, mejora, vestigio, asentamiento, ciudades, unidades, fronteras | Todo lo de 1 + mejora, vestigio y asentamiento |

**"Lo recordado" con niebla 1** = solo lo que no cambia durante la partida: terreno, río y recurso. No
se muestran (ni en 3D ni en la tarjeta) mejora, dueño o frontera, vestigio, asentamiento, ciudad ni
unidad, porque el estado no guarda cómo estaban la última vez que se vieron y mostrar lo actual
sería ver a través de la niebla. Si más adelante se quiere recordar ciudades vistas, se agrega al
estado (eso sí sube `versionFormato`).

**Tarjeta de casilla** (todo sale de lo que ya hay; no hace falta contrato nuevo):
- Terreno: `datos.terrenos[casilla.terreno]` → `nombre`, `rendimiento` (comida/oro/ciencia/cultura que
  falten = 0), `defensa` (%), `costoMovimiento`.
- Río: `casilla.rio` → "Río". Su bono (+1 de comida) se suma recién en la etapa 3 con
  `rendimientoCasilla`; en la etapa 2 la tarjeta **no** lo suma al rendimiento.
- Recurso: `datos.recursos[casilla.recurso]` → `nombre` y `categoria`. Texto de la categoría con un
  `Record<CategoriaRecurso, string>` en la UI (`basico` → "Básico", `estrategico` → "Estratégico",
  `lujo` → "Lujo", `natural-unico` → "Único"), así tsc avisa si la unión crece.
- Vestigio (`casilla.vestigio`, solo niebla 2): "Vestigio" (sin decir el tipo de premio).
  Asentamiento (`casilla.asentamiento`, solo niebla 2): `nombre` y `poblacion`.
- Si un id no existe en `datos` (guardado de otra versión): mostrar el id tal cual, no romper.

**Aspecto de los terrenos.** `DefTerreno.aspecto?: { color, relieve }`. `color` "#rrggbb" en
minúsculas; `relieve` = altura de la cara de arriba en radios de casilla (`tamano` de `hexAPixel`):
altura 3D = `relieve × tamano`; `0` = nivel del mar (ahí va el plano del agua); rango **−0,5 a 1,5**;
agua ≤ 0 y tierra > 0. El motor lo ignora. Si falta, el render usa esta tabla según `generacion.banda`
(y la última fila si tampoco hay `generacion`):

| Banda | `color` | `relieve` |
| --- | --- | --- |
| `agua-profunda` | `#1f4e79` | −0,30 |
| `costa` | `#3d8fb0` | −0,10 |
| `llano` | `#8fb35a` | 0,10 |
| `colina` | `#a8955a` | 0,35 |
| `montana` | `#8c8378` | 0,80 |
| (sin `generacion`) | `#b5a98f` | 0,10 |

Lo decorativo (árboles, olas, picos) es cosa del render; si usa azar, que lo derive del índice de
la casilla o de `estado.semilla` para que el mismo mapa se vea igual al recargar (no es una regla
del motor, pero evita que el mapa "baile").

**Tocar una casilla:** el render puede usar el rayo contra el `InstancedMesh` (el `instanceId` es el
índice de la casilla) o cortar el rayo con el plano a la altura del llano y usar `pixelAHex`. En los
dos casos el índice se valida con `indiceDeHex` / largo de `casillas`.

## Turnos y ciudades (formato 3, etapa 3)

Lo marcado **(P-n)** son reglas de juego **decididas por Samir el 21 dic** (preguntas P-1…P-15 de la
entrada de arquitecto de la etapa 3 en `docs/bitacora.md`; P-11 la eligió el integrador con la propuesta
del arquitecto). Aceptó todas las propuestas salvo dos cambios: **P-10** sí se funda en montaña y
**P-15** exploradores y colonos sí atacan, con su fuerza baja. Ingresos al cerrar el turno: aprobado.
Donde la regla es un número o un sí/no, va en `reglas`.

### Convenciones de cuentas
- `redondear(x) = Math.floor(x + 0.5)` en todo el motor (ojo, viniendo de Python: `round(2.5)` da 2
  en Python; aquí da 3). Solo se redondea donde este documento lo dice.
- Solo `+ − × ÷`, `Math.floor`, `Math.min`, `Math.max`. **Nada de `Math.exp`, `Math.pow` ni `Math.log`**:
  su resultado puede variar entre Node y Safari en el último decimal y rompería el determinismo.
- En la etapa 3 **no se sortea nada** (`rng` no cambia): vestigios ya tienen tipo, el combate no tiene
  azar, los nombres salen en orden.
- Todo lo que el estado guarda (oro, cultura, comida, vida, progreso, experiencia) es **entero**.

### Efectos: de jugador y de ciudad
- **De jugador** (`efectosDeJugador`): `DefPueblo.ventaja.efectos` + `desbloquea.efectos` de cada tecnología
  en `tecnologiasConocidas`. Valen en todas sus ciudades y unidades.
- **De ciudad** (`efectosDeCiudad`): `efectos` de sus `edificios` + los `niveles` de su
  `DefEspecializacion` con `nivel ≤ ciudad.nivel` (se acumulan: en nivel 5 valen el de 3 y el de 5).
  Valen solo en esa ciudad: sus casillas, sus compras y las unidades compradas ahí.
- Cómo se aplica cada tipo: `rendimiento-ciudad` suma al total de la ciudad; `rendimiento-terreno` y
  `rendimiento-recurso` suman por casilla trabajada (el de recurso solo si la casilla tiene la mejora del
  recurso); `porcentaje-rendimiento` multiplica el total de la ciudad; `defensa-ciudad` suma fuerza de
  ciudad; `fuerza-unidades` suma puntos de fuerza a las unidades del jugador de esa `clase` (o a todas si
  no dice); `vision-extra` suma visión a las unidades paradas en esos terrenos; `descuento-compra` resta %
  al costo; `experiencia-inicial` suma experiencia a las unidades nuevas. Los efectos nuevos de la etapa 4 están en
  "Investigación y pueblos" (`unidad-naval-inicial` se quitó en el formato 4).
- En efectos de ciudad no valen `fuerza-unidades`, `vision-extra` ni los de la etapa 4 (`movimiento-terreno`,
  `defensa-terreno`, `movimiento-extra`, `curacion-extra`, `puntos`); la prueba de datos lo revisa.

### Rendimiento (`src/engine/rendimiento.ts`, `ApiRendimiento`)
- **Casilla:** `terreno.rendimiento` + `recurso.rendimiento` (solo si `casilla.mejora === recurso.mejora`)
  + `mejora.rendimiento` + `reglas.rendimientoRio` si `casilla.rio` + efectos `rendimiento-terreno` /
  `rendimiento-recurso` del jugador y de la ciudad. Lo que falte vale 0; cada número se deja en ≥ 0.
  La tarjeta de casilla usa `rendimientoCasilla(datos, casilla, dueño o null)` (desde la etapa 3 sí suma el río).
- **Casillas trabajadas (P-1):** el centro de la ciudad siempre; además `poblacion` casillas de su
  territorio (`ciudadDuena === ciudad.id`, sin el centro) elegidas solas: mayor suma
  comida+oro+ciencia+cultura, si empatan mayor comida, si empatan la primera en `hexesEnRadio(centro, 3)`.
  Si hay menos casillas que habitantes, el resto no trabaja casilla (igual da `rendimientoPorHabitante`).
- **`turnosParaCrecer`:** `null` si `total.comida === 0`; si no, `max(1, techo(comidaFaltante / total.comida))`
  (con enteros: `floor((a + b − 1) / b)`). Nunca es 0: aunque ya sobre comida, crece al cerrar el turno.
- **Total de la ciudad:** Σ casillas trabajadas + `reglas.rendimientoCiudadBase` +
  `poblacion × reglas.rendimientoPorHabitante` + `rendimiento` de cada edificio + efectos
  `rendimiento-ciudad`; luego, por cada recurso, `× (100 + Σ porcentajes) / 100` y `redondear`, mínimo 0.
- **Sin consumo de comida (P-2):** toda la comida del total va a `ciudad.comida`.
- **Sin mantenimiento en oro (P-14).**

### Cierre del turno (`terminar-turno` del jugador X), orden exacto
1. Ciudades de X por id numérico. Para cada una: (a) `rendimientoCiudad` → `oro` y `cultura` al jugador,
   `ciencia` a `progresoInvestigacion`, `comida` a la ciudad. (b) **Crecer** (una vez por turno como
   máximo): si `comida ≥ base + porPoblacion × poblacion` → `poblacion + 1`, se resta el umbral (lo que
   sobra queda), evento `ciudad-crecio`. (c) **Nivel** = el mayor `n` con `poblacionPorNivel[n] ≤ poblacion`;
   si subió, evento `ciudad-subio-nivel` con `puedeEspecializar = nivel ≥ nivelesEspecializacion[0] &&
   especializacion === null`. (d) **Curar:** `vida + curacion.ciudad`, tope `vidaMaxCiudad`. (e) `comprasEsteTurno = 0`.
2. `ultimoIngreso` = suma de los totales (comida incluida); evento `ingresos` (aunque sea todo 0).
3. **Investigación:** si `investigacionActual !== null` y `progresoInvestigacion ≥ costo`, se aprende:
   pasa a `tecnologiasConocidas`, `progreso −= costo`, `investigacionActual = null`, evento
   `tecnologia-completada`. Una por turno. Sin investigación elegida, la ciencia se guarda en la barra.
4. Unidades de X por id: **curar (P-7)** si no se movió ni actuó (`!haActuado` y
   `movimientosRestantes === DefUnidad.movimiento`): `+ curacion.unidadEnTerritorio` si la casilla es de X,
   si no `+ curacion.unidad`, tope `vidaUnidad`. Luego `movimientosRestantes = movimiento`, `haActuado = false`.
5. **Siguiente jugador:** el próximo de `ordenJugadores` después de X que no esté `eliminado`. Si se dio la
   vuelta (X era el último no eliminado de la ronda): (a) asentamientos curan `curacion.asentamiento`
   (tope `vidaAsentamiento`) **(quitado en el formato 5: los asentamientos ya no tienen vida)**; (b) se agrega `RegistroTurno` del `turno`; (c) si `turno === limiteTurnos`,
   **fin** (abajo) y no hay paso 6; (d) si no, `turno + 1`.
6. `jugadorActivo` = el siguiente; evento `turno-iniciado` (con `jugador` = el siguiente y el turno nuevo).
7. Niebla de todos (ver "Niebla").

Los eventos del cierre llevan el `turno` que se cerró; `turno-iniciado`, el nuevo. `ResultadoAccion.eventos`
trae todos en el orden en que pasaron. En una partida de 1 jugador, cada `terminar-turno` es una ronda.

### Fin de la partida al límite (`EstadoFinal`)
Al cerrar la ronda `limiteTurnos`: si `final` es `'ganada'`, pasa a `'terminada'` con el mismo ganador, vía
y turno. Si es `'en-curso'`, gana quien tenga más `puntos` (empate: el primero en `ordenJugadores`), vía
`'puntuacion'`; se agrega a `victorias` y se emiten `victoria` y `partida-terminada`. Con `'terminada'`,
`aplicarAccion` siempre da `{ ok: false, motivo: 'La partida terminó.' }` y `accionesValidas` da `[]`.
- **`puntos` (desde la etapa 3):** `Math.floor(Σ poblacion × porPoblacion + tecnologías conocidas ×
  porTecnologia + casillas con dueño X (todos los mundos) × porCasilla + Σ etapasHorizonte ×
  porEtapaHorizonte + victorias de X × porVictoria)`.
- En la etapa 3 el motor **no** revisa victorias Dominio ni Ciencia (etapa 5): con 1 jugador, Dominio
  sería instantáneo. **Formato 6:** las revisa (ver "Victorias"; con 1 jugador, Dominio nunca se cumple). La config de la etapa 3 en la UI usa `victoriasActivas: ['puntuacion']`.
- `RegistroTurno.porJugador[X]`: `ciencia/oro/cultura` = `ultimoIngreso`; `tesoro` = `oro`; `poblacion`,
  `ciudades`, `tecnologias`, `territorio` (casillas con dueño X), `puntos`; `fuerzaMilitar` =
  `redondear(S × 10) / 10` con S = Σ `fuerza × vida / vidaUnidad` de sus unidades que no son `civil` ni
  `exploracion` (1 decimal, como las fuerzas de la previsión; se suma sin redondear y se redondea al final).
- Eliminado: un jugador sin ciudades ni unidades pasa a `eliminado: true` (evento `jugador-eliminado`) y
  se salta en el orden. Si no queda nadie (no pasa en el MVP), fin como al límite.

### Partida de 1 jugador
`config.jugadores` acepta de 1 a `1 + rivales` jugadores (0 o más de la cuenta → `Error`). El generador
pone un inicio por jugador; vestigios, asentamientos y ríos no cambian. Sin pares, `diplomacia` es `{}`.

### Unidades iniciales (`crearPartida`)
`oro = reglas.oroInicial`, `cultura = reglas.culturaInicial`. Cada tipo de `unidadesIniciales`, en orden, va
a la primera casilla de `hexesEnRadio(inicio, max(ancho, alto))` que esté en el mapa y sea: tierra
transitable con `generacion.banda` `'llano'` o `'colina'` (**nunca agua ni montaña**), sin vestigio, sin
asentamiento, sin otra unidad y **que no sea una ciudad de otro jugador** (en `crearPartida` aún no hay
ciudades; importa cuando la regla se usa para el premio de vestigio). La primera cae en el inicio. Llegan con movimiento completo, experiencia
= efectos `experiencia-inicial` del jugador (con su rango). La niebla inicial = `nieblaInicial` + lo que ven
esas unidades (paso 9 de la generación).

### Moverse (`mover-unidad`)
- Válido si la unidad es del jugador, `!haActuado`, `movimientosRestantes > 0` y el destino se alcanza
  **este turno** (no hay órdenes de varios turnos). Mover a la casilla donde ya está → `ok: false`
  ("La unidad ya está en esa casilla."); `accionesValidas` no la lista.
- **Una unidad por casilla (P-3).** Se puede **pasar** por casillas con unidades propias, no terminar en ellas.
  No se entra (ni se pasa) a casillas con unidad o ciudad de otro jugador ni a asentamientos libres.
  Unidades no `naval` no entran al agua (`esAgua`); las `naval` solo al agua (ver "Barcos", etapa 4). Se puede entrar a
  la ciudad propia si no tiene unidad. **Formato 5:** a un asentamiento libre sí se entra, solo como **destino**
  (se toma), nunca de paso; y el costo cambia con caminos y ríos (ver "Caminos, puertos y asentamientos").
- **Costo:** entrar a una casilla cuesta `costoMovimiento` de su terreno. **Siempre se puede dar un paso si
  queda movimiento (P-15):** restante nuevo = `max(0, restante − costo)` (así se entra a la montaña con 2).
- **Camino (determinista):** búsqueda que guarda, por casilla, el mayor movimiento restante con que se
  llega. Se expande primero la casilla con más restante; si empatan, la de menor índice de casilla. Las
  vecinas en el orden de `vecinos`. Si dos caminos llegan con el mismo restante, queda el primero hallado.
- **Orden al moverse:** (1) la unidad queda ya en su **destino** con su restante nuevo; (2) evento
  `unidad-movida` con `camino` (sin la casilla de salida, con el destino); (3) se recogen los vestigios de
  las casillas del camino en orden (incluido el destino), un evento `vestigio-encontrado` por cada uno,
  **después** de `unidad-movida`. Como la unidad ya está en el destino, un premio de unidad nunca cae encima.

### Vestigios
Lo recoge cualquier unidad al entrar. `casilla.vestigio = null`; evento `vestigio-encontrado` con `premio`
en español ("+30 de oro", "+20 de ciencia", "Un explorador se une"). `oro` → `jugador.oro +=
premiosVestigio.oro`; `ciencia` → `progresoInvestigacion += premiosVestigio.ciencia` (se resuelve en el
cierre); `unidad` → nueva unidad de `premiosVestigio.unidad` con 0 de movimiento en la casilla más cercana
a la del vestigio, buscando en `hexesEnRadio(vestigio, 2)` con la regla de las unidades iniciales (sin otra
unidad, contando la que se movió, que ya está en su destino; nunca en ciudad de otro jugador); si no hay
lugar o el tipo no existe en los datos, da el premio de oro.

### Fundar (`fundar-ciudad`) (P-10)
- Unidad propia con `puedeFundar`, `movimientosRestantes > 0`. Casilla de tierra (nunca agua) con
  `generacion.banda` `'llano'`, `'colina'` o `'montana'` (la montaña sí, decisión de Samir; el inicio del
  generador sigue siendo solo llano o colina), sin dueño de otro jugador, a `distanciaMinimaCiudades` o más de toda ciudad y todo
  asentamiento libre.
- Ciudad nueva: id `c{contadores.ciudad}`; `nombre` = `nombresCiudades[k]` con `k` = ciudades que ya fundaron
  jugadores del mismo pueblo (con " II", " III" al acabarse, `nombres.ts`; si el pueblo no tiene
  `nombresCiudades` en los datos, resguardo `"Ciudad {k + 1}"` en vez de lanzar `Error`); `fundador` = X; `poblacion =
  poblacionInicialCiudad`; `comida 0`; `nivel` según población; `radioTerritorio 1`; `edificios []`;
  `especializacion null`; `etapasHorizonte 0`; `vida = vidaMaxCiudad`; `comprasEsteTurno 0`.
- Si `jugador.capitalOriginal === null`, esta es la capital: `esCapitalOriginal = true` y se guarda el id.
  **Regla de `capitalOriginal`** (decisión del integrador, 21 dic): cuenta la ciudad **fundada**, la de un
  asentamiento **sumado** por cultura u oro y la de un asentamiento libre **vencido en combate** (se trata como
  sumado). Una ciudad **capturada a otro jugador nunca** pasa a ser `capitalOriginal` del captor, aunque este
  no tenga capital: la ciudad conserva su `esCapitalOriginal` (es la capital del que la perdió, para Dominio)
  y el `capitalOriginal` de ambos jugadores no cambia.
- **Territorio:** la casilla central pasa siempre a la ciudad nueva; las demás de `hexesEnRadio(centro,
  radio)` dentro del mapa, solo si `dueno === null`. Las casillas con asentamiento libre no se toman.
- El colono desaparece. Evento `ciudad-fundada` (va a `cronica.hitos`).

### Comprar (`comprar-unidad`, `comprar-edificio`, `comprar-mejora`)
- Comunes: ciudad propia, `oro ≥ costoCompra(...)`, `comprasEsteTurno < comprasPorCiudadPorTurno`
  (mejoras: solo si `mejorasCuentanComoCompra`, P-5). Se resta el oro, `comprasEsteTurno + 1`, evento `compra`.
- Requisitos de un `Def*`: `requiereTecnologia` en `tecnologiasConocidas`; `requiereRecurso` en una casilla
  con `dueno === X` (unidades) o de esa ciudad (edificios), sin exigir mejora; `pueblo` igual al del
  jugador si está; un pueblo no compra la unidad que su unidad única `reemplaza`. **El motor solo mira
  `requiereTecnologia`**; `DefTecnologia.desbloquea` es para mostrar y la prueba de datos exige que coincidan.
- Unidad: va al centro si está libre, si no a la primera casilla de `hexesEnRadio(centro, radio)` del
  territorio de esa ciudad que sea tierra transitable sin unidad; si no hay → `ok: false`. Movimiento
  `movimiento` si `unidadCompradaPuedeActuar`, si no 0 (P-4). Experiencia = efectos `experiencia-inicial`
  del jugador y de la ciudad.
- Edificio: no repetido; `especializacion` y `nivelMinimoCiudad` si los pide. Se agrega al final de `edificios`.
- Mejora: casilla de X (`dueno === X`), no es centro de ciudad, `mejora === null`, terreno en
  `DefMejora.terrenos`. La "ciudad" de la compra es `casilla.ciudadDuena`.

### Frontera, especialización, investigación, asentamientos
- `expandir-frontera`: ciudad propia, `radio < 3`, `cultura ≥ costoCulturaRadio[radio + 1]`. Se resta,
  sube el radio y toma las casillas sin dueño del radio nuevo (misma regla que al fundar). Evento.
- `especializar`: ciudad propia, `nivel ≥ nivelesEspecializacion[0]`, `especializacion === null`, la
  especialización existe en `datos.especializaciones`. Permanente. Evento `ciudad-especializada` (hito).
  No elegir no bloquea `terminar-turno`.
- `investigar`: tecnología que existe, no conocida, con todos los `requisitos` conocidos y capa `'tronco'`
  (desde la etapa 4: reglas completas en "Investigación y pueblos"). Se puede cambiar cuando sea; la
  barra es una sola y **no se pierde nada al cambiar (P-13)**. Costo en la etapa 3 = `costo` (sin inspiración).
  Pedir la que ya se está investigando → `ok: false` ("Ya estás investigando …"); `accionesValidas` no la lista.
- ~~`sumar-asentamiento`~~ **(quitada en el formato 5: el asentamiento se toma entrando)** (P-11): asentamiento con niebla 2 para X, una unidad de X a
  `distanciaSumarAsentamiento` o menos, `cultura` u `oro` ≥ `costoSumarAsentamiento[via]`. Se vuelve ciudad
  de X: `fundador null`, `nombre` y `poblacion` del asentamiento, resto como al fundar; `casilla.asentamiento
  = null`. Evento `asentamiento-sumado` (hito).

### Combate (`atacar` y `preverCombate` usan la misma función)
**Quién puede:** unidad propia con `fuerza > 0`, de cualquier clase (también `civil` y `exploracion`:
atacan con su fuerza baja y la misma fórmula, P-15; `naval` en la etapa 4), `!haActuado`, `movimientosRestantes > 0`. **Objetivo:** casilla con niebla 2 para X con
unidad o ciudad de un jugador en `guerra` con X (etapa 5). **Formato 5: un asentamiento libre ya no se ataca** (se toma
entrando); atacarlo da `{ posible: false, motivo: 'Los asentamientos libres se toman entrando con una unidad.' }`.
Si hay unidad y ciudad, defiende la unidad. **A distancia** (`aDistancia`): clase `distancia` con
`fuerzaDistancia` y `alcance`, a distancia hex 1..`alcance`. **Cuerpo a cuerpo:** a distancia 1 y la casilla
objetivo es de tierra (una unidad de tierra no ataca al agua).

**Fuerza efectiva** (sin redondear durante la cuenta):
- Unidad: `base = (aDistancia && es atacante ? fuerzaDistancia : fuerza) + Σ extra de 'fuerza-unidades'
  del dueño que calzan con su clase`; `× (100 + bonoPorRango × rango) / 100`;
  `× (1 − penalizacionHeridas × (1 − vida / vidaUnidad))` (P-6). Si defiende: además
  `× (100 + defensa del terreno donde está) / 100`.
- Ciudad (defiende): `(fuerzaCiudadBase + fuerzaCiudadPorPoblacion × poblacion + Σ 'defensa-ciudad' de la
  ciudad y del dueño) × (100 + defensa del terreno) / 100 × (1 − penalizacionHeridas × (1 − vida / vidaMax))`.
- Asentamiento: igual, con `fuerzaAsentamiento` y `vidaAsentamiento`.

**Daño:** `d = fA − fD`; `factor = d ≥ 0 ? (escala + d) / escala : escala / (escala − d)`.
`danoHecho = min(vidaDefensor, max(1, redondear(danoBase × factor)))`.
`danoRecibido = aDistancia ? 0 : min(vidaAtacante, max(1, redondear(danoBase / factor)))`.
(Con `escala` 25: 25 puntos más de fuerza = doble de daño hecho y la mitad de recibido.)
- **Defensor con fuerza 0** (no hay ninguno en los datos del MVP; caso de resguardo): `danoHecho = vida`,
  `danoRecibido = 0`, sin fórmula. El colono tiene fuerza baja y pelea con la fórmula; si llega a 0 se pierde (P-15).
- **Los dos a 0:** si `danoRecibido === vidaAtacante` y `danoHecho === vidaDefensor`, el atacante queda con 1 (P-15).
- **A distancia contra ciudad o asentamiento (P-8):** `danoHecho = min(danoHecho, vidaDefensor − 1)`; si
  la vida ya es 1, `{ posible: false, motivo }`. Solo cuerpo a cuerpo captura.

**Después (P-9):** atacante `haActuado = true`, `movimientosRestantes = 0`; experiencia `+experienciaAtacar`
al atacante y `+experienciaDefender` a la unidad defensora que sobrevive; sube `rango` mientras
`experiencia ≥ experienciaPorRango[rango + 1]` (evento `unidad-subio-rango`). Unidad en 0 → se borra (evento
`unidad-destruida`). Si el defensor cae y el atacante es cuerpo a cuerpo y la casilla queda sin unidad:
- sin ciudad ni asentamiento → el atacante **avanza** a la casilla (`atacanteAvanza: true`);
- ciudad en 0 → cambia de dueño (y sus casillas), `vida = redondear(vidaMax × fraccionVidaTrasCaptura)`,
  avanza, evento `ciudad-capturada` (hito);
- asentamiento en 0 → pasa a ser ciudad del atacante como en `sumar-asentamiento` (población intacta), con
  vida `redondear(vidaMax × fraccionVidaTrasCaptura)`, avanza, evento `asentamiento-sumado`.
- Una unidad defensora que cae dentro de una ciudad con vida > 0: el atacante no avanza.
Evento `combate` con la `prevision` completa (antes de esos cambios). `fuerzaAtacante`/`fuerzaDefensor` en la
previsión = `redondear(f × 10) / 10`; la cuenta usa las fuerzas sin redondear.

### Niebla (desde la etapa 3)
Después de **cada acción aceptada**, el motor recalcula la niebla de todos los jugadores no eliminados:
visible = `hexesEnRadio(u.posicion, vision + vistaExtra del terreno donde está + 'vision-extra')` de sus
unidades ∪ `hexesEnRadio(c.posicion, radioTerritorio + visionCiudad)` de sus ciudades. Casilla visible → 2;
la que era 2 y ya no se ve → 1; 0 queda 0 si no se ve. (Lo que solo se veía por `radioVisionInicial` pasa a
1 en la primera acción si ninguna unidad lo ve.) Sin línea de visión: es solo un radio.

### `accionesValidas` y lo que usa la UI
- Devuelve **exactamente** lo que `aplicarAccion` aceptaría (prueba: cada una da `ok: true`; una acción
  que no está en la lista da `ok: false`). Orden fijo: por `tipo` en el orden de la unión `Accion`, luego
  unidad/ciudad por id numérico, luego casilla por índice, luego id de datos en orden alfabético.
  `terminar-turno` siempre está (si la partida no terminó). Etapa 3: no lista diplomacia ni
  `comprar-etapa-horizonte` (dan `ok: false`, "Llega en la etapa 5"). **Formato 6: sí las lista** (ver "Rivales y victorias"). Unidades `naval`: desde la etapa 4
  se compran, mueven y atacan (ver "Barcos"); el rechazo "Los barcos llegan en la etapa 4." se quita.
- **UI, resaltar casillas:** al tocar una unidad, `accionesValidas(estado, yo)` filtrado por
  `tipo === 'mover-unidad' && unidad === id` (destinos) y `tipo === 'atacar'` (objetivos).
- **UI, antes de atacar:** `preverCombate(estado, unidad, objetivo)` → tarjeta con `fuerzaAtacante` vs
  `fuerzaDefensor`, daño hecho y recibido, vidas finales, si muere alguno; confirmar manda `atacar`. Para
  una unidad que no es del jugador activo → `{ posible: false }`.
- **UI, por qué no se puede:** llamar `aplicarAccion` con la acción y mostrar `motivo` (es puro: no cambia
  nada si no se guarda el resultado). Precio que se muestra: `costoCompra`.
- **UI, qué pasó:** los `eventos` del resultado, en orden (avisos cortos; los del cierre, como resumen del
  turno). Arriba: `jugador.oro`, `progresoInvestigacion`/costo y `cultura`, con `ultimoIngreso` como "+12".
- **UI, ciudad:** `rendimientoCiudad` (total, casillas trabajadas para marcarlas, `comidaFaltante`,
  `turnosParaCrecer`); si `ciudad-subio-nivel` trae `puedeEspecializar`, ofrecer Forja / Academia.
- **Hitos** (`cronica.hitos`): `ciudad-fundada`, `ciudad-capturada`, `asentamiento-sumado`,
  `ciudad-especializada`, `tecnologia-completada`, `jugador-eliminado`, `victoria`, `partida-terminada`.

### Mínimo de datos desde la etapa 3
| Archivo | Qué |
| --- | --- |
| `unidades.json` | al menos `colono` (civil, `puedeFundar`, fuerza baja **≥ 1**, menor que la del explorador), `explorador` (exploracion, fuerza baja ≥ 1, menor que la del guerrero; premio de vestigio), `guerrero` (cuerpo-a-cuerpo), `arquero` (distancia, `fuerzaDistancia`, `alcance`, `requiereTecnologia`); todas `era: 'aldeas'` |
| `edificios.json` | al menos 4 edificios de aldea (p. ej. `monumento` cultura, `granero` comida, `biblioteca` ciencia, `muralla` con `defensa-ciudad`); algunos con `requiereTecnologia` del tronco |
| `especializaciones.json` | `forja` y `academia`, con `niveles` 3, 5 y 7 (solo efectos válidos en ciudad) |
| `tecnologias` (tronco, aldeas) | 4, `capa: 'tronco'`, `era: 'aldeas'`: una sin requisitos que es la `tecnologiaInicial` de la plantilla y 3 que dependen de ella (o en cadena); `desbloquea` coincide con los `requiereTecnologia` |
| `eras` | las 4 eras con `orden` 1..4 |
| `plantilla-pueblo.json` | `tecnologiaInicial` real (del tronco) y `unidadesIniciales` reales (P-12: `["colono", "guerrero"]`) |
| `reglas.json` | los campos nuevos de `ReglasGenerales` y `ReglasCombate` |

## Investigación y pueblos (formato 4, etapa 4)

**P4-1…P4-8 decididas por Samir el 21 dic: aceptó todas las propuestas** (antes marcadas "provisional"). Lo que sigue marcado (P4-n) es esa regla ya decidida; la línea original decía:
Lo marcado **(P4-n, provisional)** es una regla de juego que Samir todavía no decidió: va con la propuesta
del arquitecto y se cambia si responde otra cosa (preguntas en la entrada del arquitecto de la etapa 4 en
`docs/bitacora.md`). Lo demás son reglas técnicas aprobadas por el integrador.

### Qué cambia en el estado (formato 4)
- `Jugador.inspiraciones: IdTecnologia[]` (nuevo). `crearPartida` lo deja en `[]` antes de revisar inspiraciones.
- `Jugador.tecnologiasAparecidas` solo guarda tecnologías de capa `'terreno'`, en el orden en que aparecieron.
- Evento nuevo `inspiracion` (`tecnologia`, `recurso`). `tecnologia-aparecida` ya existía: ahora se emite.
- `VERSION_FORMATO = 4`. Un guardado de formato 3 no se carga (no hay guardado todavía: no hace falta migrar).

### Las tres capas y la forma del árbol (lo revisa la prueba de datos)
| Capa | Cuántas | Reglas |
| --- | --- | --- |
| `tronco` | **16**, exactamente 4 por era | sin `pueblo` ni `apareceCon`; requisitos solo del tronco; una sola sin requisitos (`fogon-comun`, la `tecnologiaInicial` de todos los pueblos); incluye `mecanica-celeste` (`reglas.horizonte.tecnologiaRequerida`, era `engranajes`) |
| `propia` | **12 por pueblo**, 3 o 4 por era | `pueblo` obligatorio; requisitos del tronco o de su mismo pueblo; exactamente una `esCumbre: true`, de era `engranajes`, con `empujaVictoria`, cuyo id es `DefPueblo.cumbre`; los requisitos de la cumbre (cerrados: requisitos de requisitos…) incluyen al menos una propia de cada era |
| `terreno` | **9** en el MVP | sin `pueblo`; `apareceCon` obligatorio; requisitos del tronco o de terreno |

Para todas: ids únicos en todo `src/data`; requisitos que existen; **sin ciclos**; la era de cada requisito
≤ la era de la tecnología; toda tecnología de era E > aldeas tiene al menos un requisito de era E − 1 o E;
`requiereRecurso` solo en capa `terreno` y solo con recursos de categoría `estrategico`; `inspiracion` y los
ids de `apareceCon` existen; `desbloquea` ⇔ `requiereTecnologia` (como en la etapa 3). Unidades y edificios
únicos: `pueblo` = el del archivo, listados en `unidadesUnicas`/`edificiosUnicos`, y su `requiereTecnologia`
es una propia de ese pueblo; `reemplaza` (unidades) apunta a una unidad común de la misma clase.
`DefPueblo.tecnologiaOrigen`, si está, es de capa `terreno`. Los pueblos con `soloPruebas: true`
("plantilla") quedan fuera de las reglas del árbol propio y de la cumbre.

**Archivos:** `tecnologias-tronco.json` (16), `tecnologias-terreno.json` (9) y un `ArchivoPueblo` por pueblo en
`src/data/pueblos/<id>.json` (`tarqa`, `aveli`, `kauri`) con `pueblo`, `tecnologias`, `unidades` y `edificios`
propios. `index.ts` los junta en `DatosJuego` (un id repetido entre archivos → `Error` al cargar).
`plantilla-pueblo.json` sigue para las pruebas, con `soloPruebas: true`.

### Qué tecnologías ve y puede investigar cada jugador
- **Su árbol** (`tecnologiasDelArbol`): todo el tronco + las `propia` con `pueblo === jugador.pueblo` + las `terreno`
  que están en `tecnologiasAparecidas`. Orden: era (`DefEra.orden`), capa (tronco, propia, terreno), id alfabético.
- **Las eras no bloquean (P4-5, decidida).** El orden lo dan los requisitos. `eraDeJugador` = la era de mayor
  `orden` entre sus conocidas; solo cambia el aspecto (techos y unidades en el render, columnas en el árbol).
- **`investigar`** se acepta si pasa todo esto, en este orden (el primero que falla da el `motivo`):
  1. existe, si no "La tecnología '{id}' no existe.";
  2. no conocida, si no "Ya conoces {nombre}.";
  3. no es la `investigacionActual`, si no "Ya estás investigando {nombre}.";
  4. capa `propia` de otro pueblo → "{nombre} es del árbol de otro pueblo.";
  5. capa `terreno` no aparecida → "Esa rama todavía no apareció: explora para encontrarla.";
  6. todos los requisitos conocidos, si no "Antes hace falta {nombre del primer requisito que falta}.";
  7. `requiereRecurso`: `casillasConRecurso(X, recurso) ≥ 1`, si no "Hace falta controlar {nombre del recurso}."
- `infoTecnologia` da el mismo resultado sin aplicar nada: `estado` `'investigable'` ⇔ `investigar` aceptaría
  (⇔ está en `accionesValidas`); `'en-curso'`, `'conocida'`, `'ajena'`, `'oculta'` y `'bloqueada'` (pasos 6–7)
  traen el `motivo` de arriba. Lo comprueba una prueba sobre todas las tecnologías.
- **Requisito de recurso (P4-2, decidida):** se mira solo al **elegir** la tecnología. Si después se pierde la
  casilla, la investigación sigue y se completa igual; lo aprendido no se pierde nunca. "Controlar" = una casilla
  con `dueno === X` y ese `recurso`, **sin exigir mejora** (igual que `requiereRecurso` de unidades y edificios).

### Aparición de ramas de terreno
- **"Visto"** = la casilla tiene niebla **≥ 1** para el jugador (1 solo existe si antes fue 2; cuenta también la
  `radioVisionInicial`). `terreno-visto`: alguna casilla vista con `terreno` en `terrenos`. `recurso-visto`: alguna
  casilla vista con `recurso` en `recursos` (el recurso se recuerda con niebla 1).
- **Cuándo se revisa:** (a) en `crearPartida`, después de la niebla inicial (con la visión de las unidades), sin
  eventos; (b) después de **cada acción aceptada**, justo después de recalcular la niebla (en `terminar-turno`, tras
  el paso 7 del cierre). Se revisan todos los jugadores no eliminados en el orden de `ordenJugadores`.
- **Orden:** por jugador, primero aparición y luego inspiración. Aparición: tecnologías `terreno` por id alfabético
  que no estén en `tecnologiasAparecidas`; si la condición se cumple, se agrega al final y evento
  `tecnologia-aparecida` con `jugador` = X y `lugar` = la casilla vista de menor índice que la cumple (mundos por
  id alfabético). Los eventos van **después** de todos los de la acción.
- **`tecnologiaOrigen`:** `crearPartida` la pone en `tecnologiasConocidas` (después de `tecnologiaInicial`, si
  ambas existen en los datos) **y** en `tecnologiasAparecidas`, sin evento. Si la `tecnologiaOrigen` no es de capa
  `terreno` (dato mal hecho; la prueba de datos lo marca), solo se pone en `tecnologiasConocidas`.
- La aparición no mira requisitos: una rama puede aparecer bloqueada (se ve qué le falta).

### Inspiración (−30 %) (P4-1, decidida: se gana y no se pierde)
- **Se gana** cuando X controla (`casillasConRecurso ≥ 1`) el recurso `inspiracion` de una tecnología de **su
  árbol** que no conoce y que no está en `inspiraciones`. Se revisa en los mismos momentos que la aparición,
  después de ella, por id alfabético. Se agrega a `inspiraciones` y evento `inspiracion` (`lugar` = casilla de ese
  recurso con dueño X de menor índice). En `crearPartida`, sin evento.
- **Es permanente:** perder la casilla no la quita. Puede ganarse mientras se investiga (el costo baja ahí mismo).
- **Costo real** (`costoInvestigacion`): `pct = redondear(descuentoInspiracion × 100)`; si está en `inspiraciones`,
  `redondear(costo × (100 − pct) / 100)`, si no `costo`. (Cuenta con enteros para no depender de decimales:
  `45 × 0.7` da 31,4999… en JavaScript, `45 × 70 / 100` da 31,5 exacto → 32.)
- **Cierre del turno, paso 3** (cambia): se compara `progresoInvestigacion` con `costoInvestigacion(X, actual)` y se
  resta ese mismo número. Sigue siendo una por turno.

### Barcos (unidades `naval`) (P4-4, decidida)
- **Moverse:** solo por casillas `esAgua` (costa y océano), con la misma búsqueda de camino y el mismo "siempre un
  paso más". No entran a tierra ni a ciudades. Nadie se embarca en el MVP: las unidades de tierra no cruzan el agua.
- **Comprar:** (formato 5: primero, la ciudad debe tener un edificio con `puerto: true`, si no "Hace falta un puerto en
  esta ciudad para comprar barcos.") la ciudad debe tener en su territorio una casilla de agua sin unidad; el barco va a la primera de
  `hexesEnRadio(centro, radioTerritorio)` que lo cumpla. Si no hay: "La ciudad no tiene agua libre en su territorio."
- **Atacar:** cuerpo a cuerpo solo contra unidades `naval` en agua a distancia 1 (si gana, avanza). Con
  `fuerzaDistancia` y `alcance`, a distancia contra cualquier casilla (tierra o agua), con la regla P-8 (no
  captura ciudades ni asentamientos). Nunca captura. Las unidades de tierra: cuerpo a cuerpo no atacan al agua
  (igual que antes); a distancia sí pueden disparar a un barco.
- **Unidades iniciales `naval`:** van a la primera casilla de `hexesEnRadio(inicio, max(ancho, alto))` que sea agua
  transitable sin unidad, en el orden de esa lista, es decir la primera agua libre más cercana (las de tierra
  siguen su regla). Si un pueblo empieza con barco, sus `terrenosOrigen`
  deben asegurar costa cerca (Avelí: `["costa"]`; la prueba de 100 semillas lo revisa).
- Curación, rango, niebla, `fuerzaMilitar` y previsión: igual que cualquier unidad (el agua da su `defensa`).

### Efectos nuevos (solo de jugador)
| Efecto | Cómo se aplica |
| --- | --- |
| `movimiento-terreno` | Al entrar a un terreno de `terrenos`, una unidad de tierra paga `min(costoMovimiento, costo)`; con varios, el menor |
| `defensa-terreno` | Unidad que **defiende** parada en esos terrenos: `× (100 + defensa del terreno + Σ porcentaje) / 100` (una sola multiplicación) |
| `movimiento-extra` | Movimiento máximo = `DefUnidad.movimiento + Σ extra` (de su clase o sin clase). Lo usan el cierre del turno (paso 4: reponer y "no se movió"), la compra con `unidadCompradaPuedeActuar` y las unidades iniciales. Una tecnología que lo da y se completa en el paso 3 de un cierre ya cuenta en el paso 4 de ese mismo cierre |
| `curacion-extra` | Si la unidad cura en el paso 4 del cierre, cura además `Σ extra` (mismo tope) |
| `puntos` | Se suma `Σ extra` a `puntos` del jugador (antes del `Math.floor`). Lo usan las cumbres (P4-3) |

`vision-extra` (Tarqa en alturas) y `rendimiento-recurso` (madera de los Kauri) ya existían.

### Pueblos repetidos (propuesta c1, aprobada)
La vez número `k` que sale un pueblo en `config.jugadores` (k = 0 la primera): `nombre` = `k = 0 ? nombre :
nombresAlternos[k − 1] ?? conVuelta(nombre, k)` ("Tarqa del Norte" o "Tarqa II"); `color` = `k = 0 ? color :
coloresAlternos[k − 1] ?? variación del motor`. `conVuelta(nombre, k)` = nombre + espacio + número romano de
`k + 1` ("Tarqa II", "Tarqa III"); la variación de color es del motor (aclara u oscurece `color`, alternando, y
devuelve "#rrggbb"), determinista y sin `rng`. Los colores alternos son "#rrggbb" en minúsculas y distintos entre
sí y de los `color` de los otros pueblos (prueba de datos).

### El consejero (`sugerirInvestigacion`)
Candidatas: las tecnologías de su árbol con `estado` `'investigable'` o `'en-curso'` (la UI marca la en curso).
Para cada una se suman estos componentes (todos enteros; `n` = cantidad de casillas con `dueno === X`):

| # | Componente | Puntos | Motivo (plantilla exacta) |
| --- | --- | --- | --- |
| 1 | Es la cumbre de su pueblo | +40 | "Es tu cumbre: {cumbre}." |
| 2 | Está en los requisitos (cerrados) de su cumbre | +20 | "Acerca a {cumbre}." |
| 3 | Inspirada | +25 | "Cuesta {pct} % menos porque controlas {recurso}." |
| 4 | Recursos que aprovecha: R = recursos cuya `mejora` está en `desbloquea.mejoras`, los `requiereRecurso` de las unidades y edificios que desbloquea, y los de sus efectos `rendimiento-recurso`; n = casillas con un recurso de R | `min(30, 6 × n)` si n ≥ 1 | "Tienes {n} casillas de {recurso} en tu territorio." ({recurso} = el de R con más casillas; empate, id alfabético) |
| 5 | Terrenos que mejora: T = terrenos de sus efectos `rendimiento-terreno`, `vision-extra`, `movimiento-terreno`, `defensa-terreno`; n = casillas con terreno en T | `min(20, 2 × n)` si n ≥ 1 | "Tienes {n} casillas de {terreno} en tu territorio." (el de T con más casillas) |
| 6 | Amenaza: d = menor distancia entre una ciudad de X y una unidad o ciudad de otro jugador no eliminado con niebla 2 para X; d ≤ 6 y la tecnología desbloquea una unidad que no es `civil` ni `exploracion` o un efecto `defensa-ciudad`, `fuerza-unidades` o `defensa-terreno` | +15 | "Hay un rival a {d} casillas de {ciudad}." |
| 7 | Desbloquea al menos una unidad o edificio que este pueblo puede comprar | +5 | "Abre {nombre de la primera} para comprar." |
| 8 | Costo | `−floor(costo real / 20)` | — |

- **Las frases 4 y 5** (aclaración del 21 dic): los **puntos** usan `n` = total de casillas con algún recurso de R
  (o terreno de T); la **frase** nombra el recurso (terreno) con más casillas y su `{n}` es el de **ese** recurso
  (terreno), no la suma: con 2 de hierro y 1 de carbón → 18 puntos y "Tienes 2 casillas de Hierro…". Empate en
  "el de más casillas": id alfabético.
- **Empates de las frases 6 y 7:** en 6, `{ciudad}` es la ciudad de X a distancia `d` con menor id (y `d` la menor
  distancia); en 7, "la primera" es la primera unidad de `desbloquea.unidades` que este pueblo puede comprar y, si
  no hay, el primer edificio de `desbloquea.edificios` (en el orden del dato).
- **Puntaje** = suma. Orden: puntaje mayor, luego costo real menor, luego id alfabético. Se devuelven las 3 primeras.
- **Motivo:** las frases de los componentes 1–7 con puntos > 0, de mayor a menor aporte (empate: el número de
  componente menor), **máximo 2**, unidas con un espacio. Si ninguno suma: "Es de las más baratas a tu alcance
  ({costo} de ciencia)." Los nombres salen de los datos (`nombre`).
- **Datos que usa:** `datos.tecnologias/unidades/edificios/mejoras/recursos/terrenos`, su `Jugador`
  (conocidas, aparecidas, inspiraciones, pueblo), casillas con su dueño (su territorio siempre lo ve) y unidades o
  ciudades ajenas **solo con niebla 2**. No usa `rng` ni nada con niebla 0. Puro: mismo estado → mismas sugerencias.
- `[]` si el jugador está eliminado, no existe o no tiene candidatas. Funciona aunque no sea su turno.
- La IA puede usarlo tal cual (etapa 5).

### Cumbre (P4-3, decidida)
Cada cumbre es una propia de era `engranajes` y la más cara de su árbol (≈ 1,5–2 × una propia de su era). Su
`desbloquea.efectos` trae un efecto fuerte de la vía que empuja (`empujaVictoria`) y `{ tipo: 'puntos', extra: N }`
(N en el dato; propuesta 50). Completarla emite `tecnologia-completada` como cualquiera (ya es hito); la UI la
anuncia a todos con el nombre del pueblo.

### Lo que usan la UI y el render
- (Formato 5: también `src/engine/caminos.ts`, funciones de solo lectura.) `src/ui` y `src/render` pueden importar `src/engine/investigacion.ts` (funciones de solo lectura; la prueba de
  imports se actualiza). Render: `eraDeJugador` y `DefPueblo.aspecto` para techos, unidades y bandera.
- **Pantalla del árbol:** columnas = eras (`eras` por `orden`); filas o bandas = capas; cada tecnología con
  `infoTecnologia` (costo real, inspirada, qué falta). El botón Investigar sale de `accionesValidas`; si se toca una
  no investigable se muestra su `motivo`. Arriba, las 3 de `sugerirInvestigacion` con su `motivo`. Las ramas
  ocultas no se muestran (P4-6, decidida): solo "Quedan {ramasOcultas} ramas por descubrir".
- **Avisos:** `tecnologia-aparecida` e `inspiracion` con `jugador === yo` → aviso corto ("Nueva rama: Pesca, viste
  la costa" usando `apareceCon` y el terreno o recurso de la casilla `lugar`; "Inspiración: Fundición cuesta 30 %
  menos").

### Parámetros de la dirección (solo UI, desde la etapa 4b)
Se leen en `src/main.ts` / `src/ui/partida.ts` / `src/ui/vitrina.ts`. Ninguno cambia reglas, datos ni el
motor; solo `?semilla`, `?tamano`, `?pueblo`, `?rivales` y `?dificultad` cambian la config de `crearPartida`, y solo
`?demo=ciudad` y `?demo=mitad` mandan acciones (legales, por `enviar`).

| Parámetro | Qué hace | ¿Toca el estado? |
| --- | --- | --- |
| `?semilla=N`, `?tamano=mediano`, `?pueblo=tarqa\|aveli\|kauri` | Config de la partida (inválido → se ignora) | Solo la config de `crearPartida` |
| `?rivales=N` (etapa 5) | Número de rivales (`rivalesDeUrl` en `ui/partida.ts`): entero de `rivalesMinimo` a `rivales` del tamaño; ausente o fuera de rango → el máximo. Con `?pueblo=` se usa directo; sin él, queda marcado en el segundo paso de la pantalla de inicio | Solo la config de `crearPartida` |
| `?dificultad=facil\|normal\|dificil` (etapa 5) | Dificultad de los rivales (`dificultadDeUrl`); otro valor o ausente → `normal` (A). Igual que `?rivales`: directo con `?pueblo=`, si no queda marcada en la pantalla | Solo la config de `crearPartida` |
| `?panel=diplomacia\|victorias` (etapa 5) | Al empezar abre una pantalla (`ui/juego.ts`): `victorias` = panel "Camino a la victoria"; `diplomacia` = la del primer rival en `conocidos` o, si aún no conoces a nadie, la del primer otro jugador en `ordenJugadores` (para capturas, como `?revelar`). Otro valor → nada | No (solo abre una pantalla; sus botones mandan acciones legales por `enviar`, como al tocar) |
| `?demo=ciudad` | Al empezar, el primer colono del jugador activo manda `fundar-ciudad` por `enviar` (como tocar "Fundar"); si el motor la rechaza, sigue igual | Sí, por una **acción legal** del flujo normal |
| `?demo=mitad` (etapa 4c) | Juega sola hasta el turno 25 (`src/ui/demoMitad.ts`): en cada paso elige entre las `accionesValidas` del motor con un guion fijo (sin `Math.random`; investiga Caminos de Piedra primero y hace 2 caminos por turno) y la manda por `enviar`. No es la IA rival; sirve para medir el dibujo a mitad de partida | Sí, solo por **acciones legales** del flujo normal |
| `?revelar=1` | El render dibuja todo como niebla 2. La tarjeta y los toques siguen usando la niebla real | No (solo dibujo; es para revisar arte, deja ver a través de la niebla) |
| `?vista=mapa\|cerca\|media\|lejos` | Zoom inicial de la cámara (`lejos`, etapa 4c: el doble de lejos que al empezar, como un jugador mirando su región) | No |
| `?olas=0`, `?sombras=0` | Apagan oleaje/animación del shader y sombras del sol | No |
| `?fps=1\|max` | Contador de fps (etapa 4c: arrastre y reposo por separado). `max` además dibuja todos los cuadros aunque nada cambie (mide cuánto aguanta el iPad) | No |
| `?dpr=1\|1.5\|2`, `?aa=0\|1`, `?niebla=1\|2\|3` | Medir y comparar en el iPad | No |
| `?vitrina=unidades\|base\|barcos\|ciudad\|caminos\|niveles\|mejoras\|ejercito` (`caminos`, etapa 4c: dos ciudades unidas por un camino recto que cruza un río con puente, una placita suelta y un guerrero; pone `camino: true` y `dueno` en casillas **de la copia**. `niveles`, etapa 4d: tres líneas de 4 casillas con camino, cada una de un jugador distinto de la copia con tecnologías agregadas en la copia (solo tierra; + Gremios de Oficio = piedra; + Ruedas Dentadas = tren), de preferencia cruzando un río. `mejoras`, etapa 4d: las 7 mejoras con escena, cada una en la casilla más cercana que la admite; si no hay, **cambia el `terreno`** de esa casilla en la copia, y pone `mejora`, `recurso` y `dueno`; la granja lleva un camino que la cruza. `ejercito`, etapa 5 (medida P7): en el centro del mapa, 4 ciudades, 64 unidades de tierra de los 3 pueblos (todos sus tipos, 1 de cada 6 herida) y 12 barcos; mueve el `inicio` del jugador de la pantalla al centro y pone niebla 2 en esa zona, **solo en la copia**) | Arma con `structuredClone` una **copia de muestra** del estado (unidades y ciudades de ejemplo) que solo se pasa a `crearMapa`; no se guarda en `partida.ts`, no va al motor y no se arranca el juego (`crearJuego` no se llama) | No: es la **única excepción** a "solo el motor crea estados", permitida porque esa copia nunca se juega ni se guarda |

### Mínimo de datos desde la etapa 4
| Archivo | Qué |
| --- | --- |
| `tecnologias-tronco.json` | 16 (4 por era) con las reglas de forma; `mecanica-celeste` en engranajes |
| `tecnologias-terreno.json` | 9 con `apareceCon` (listas); al menos una con `requiereRecurso` y una con `inspiracion` |
| `pueblos/tarqa.json`, `pueblos/aveli.json`, `pueblos/kauri.json` | `ArchivoPueblo`: pueblo completo (color, `coloresAlternos`, `nombresAlternos`, `aspecto` con `emblema`, `tecnologiaOrigen`, ventaja, `nombresCiudades` ≥ 8, cumbre), 12 propias, 2–3 unidades únicas, 2 edificios únicos |
| `unidades.json` / `edificios.json` | unidades y edificios comunes de las eras nuevas que desbloquea el tronco (al menos una militar por era) y al menos una `naval` común |
| `plantilla-pueblo.json` | `soloPruebas: true` (sigue con `fogon-comun` y colono + guerrero) |
| `reglas.json` | sin campos nuevos (`descuentoInspiracion` ya está) |

## Caminos, puertos y asentamientos (formato 5, etapa 4c)

Pedido y aprobado por Samir el 21 dic (dio libertad al integrador para los detalles; los números son la
propuesta del arquitecto y viven en `reglas.json`, se ajustan sin tocar el contrato). La IA no cambia (etapa 5).

### Qué cambia en el estado (formato 5)
- `Casilla.camino: boolean` (nuevo): `false` al generar el mapa. Solo puede ser `true` en tierra. No se borra nunca
  (si la casilla cambia de dueño, el camino queda).
- `Ciudad.conectada: boolean` (nuevo): `false` al fundar o tomar; el motor lo mantiene igual a `ciudadesConectadas`.
- `AsentamientoLibre.vida` **se quita** (ya no se atacan).
- Acción nueva `construir-camino`; se quita `sumar-asentamiento` (y `ViaSumarAsentamiento`).
- Eventos nuevos `camino-construido` (`costo`), `ciudad-conectada` y `ciudad-desconectada` (`ciudad`).
- `PrevisionCombatePosible.objetivo` ya no tiene la clase `'asentamiento'`.
- `VERSION_FORMATO = 5` (`partida.ts`). Un guardado de formato 4 no se carga (aún no hay guardado).

### Casilla con camino (`tieneCamino`, `src/engine/caminos.ts`)
Una casilla **tiene camino** si `camino === true` **o** es el centro de una ciudad (de cualquier dueño). Esta es
la única definición: la usan el movimiento, la conexión, el render y la UI.

### Construir un camino (`construir-camino`)
Se valida en este orden (el primero que falla da el `motivo`):
1. la casilla está en el mapa de ese mundo, si no "Esa casilla no está en el mapa.";
2. X conoce `reglas.caminos.tecnologia`, si no "Hace falta {nombre de la tecnología} para construir caminos.";
3. `casilla.dueno === X`, si no "Solo puedes construir caminos en tu territorio.";
4. el terreno no es agua, si no "No se construyen caminos en el agua.";
5. no es el centro de una ciudad, si no "La ciudad ya cuenta como camino.";
6. `camino === false`, si no "Esa casilla ya tiene camino.";
7. `oro ≥ reglas.caminos.costoOro`, si no "Te falta oro: el camino cuesta {n}."
Efecto: `camino = true`, `oro −= costoOro` (fijo: **sin** descuentos y **no** gasta `comprasEsteTurno`), evento
`camino-construido` con `lugar` = la casilla. Instantáneo. No pide unidad en la casilla. Montaña, pantano, casillas
con mejora o con río: sí se puede. `accionesValidas`: una por casilla válida, por índice (mundos por id alfabético),
después de las `comprar-mejora` (orden de la unión `Accion`).

### Movimiento con caminos y ríos (cambia "Moverse")
> **Desde la etapa 4d** la búsqueda cuenta en **12 avos de punto** y el costo por camino depende del nivel: ver
> "Caminos por niveles". Con solo caminos de tierra da exactamente lo mismo que lo de abajo.

La búsqueda de camino ahora cuenta en **medios puntos** (todo sigue en enteros; el estado no cambia de unidad):
- Empieza con `2 × movimientosRestantes`.
- Paso de la casilla A a la vecina B (B ya pasó los filtros de siempre). `c` = costo de entrar a B con el efecto
  `movimiento-terreno` si aplica (igual que antes).
  - **Por camino:** A y B son tierra y las dos `tieneCamino` → cuesta `c` medios (**la mitad**).
  - **Si no:** cuesta `2 × (c + extra)` medios, con `extra = reglas.movimiento.extraRio` si `B.rio && !A.rio &&
    !tieneCamino(B)` (**cruzar un río**: entrar a él desde fuera; seguirlo río abajo no cuesta extra), si no 0.
    Un camino en la casilla del río anula el extra: es el **puente**.
  - Siempre un paso más (P-15): si quedan medios > 0, `nuevo = max(0, medios − costo)`.
- Se compara y desempata como antes (más medios restantes primero; empate, menor índice).
- Al terminar el movimiento: `movimientosRestantes = floor(medios / 2)`. **El medio punto suelto se pierde** al
  terminar cada `mover-unidad` (así no hace falta guardar medios en el estado ni hay pasos gratis).
- Barcos: el agua no tiene camino ni río; su costo es `2 × c` medios, o sea igual que antes.
- Ejemplo: guerrero (2) en pradera con camino, por camino: 4 medios → 4 casillas. Por camino a una montaña con
  camino: 3 medios. Sin camino a pradera con río desde fuera: 2 × (1 + 1) = 4 medios = todo el turno.
- Los caminos los usa **cualquier** unidad de tierra, de cualquier dueño (no se mira de quién es la casilla).

### Puertos
- `DefEdificio.puerto?: true` marca un puerto (en el MVP solo el edificio `puerto`).
- **Comprar un puerto:** además de las reglas de edificios, la ciudad necesita una casilla de agua con
  `ciudadDuena === ciudad`, si no "Para un puerto la ciudad necesita agua en su territorio." (se revisa después de
  las reglas que ya existían).
- **Comprar barcos** (`clase: 'naval'`, comunes o únicos): la ciudad debe `tienePuerto`, si no "Hace falta un puerto en
  esta ciudad para comprar barcos." (antes de la regla del agua libre). Los barcos de `unidadesIniciales` (la canoa
  de Avelí) no piden puerto.
- **Dónde se desbloquea:** el puerto pasa a **Pesca** (rama de terreno de aldeas que aparece al ver costa, y es la
  `tecnologiaOrigen` de Avelí): Avelí puede comprar puerto desde el turno 1 y barcos enseguida. Cascos y Velas
  deja de dar el puerto y da, además del velero armado, `rendimiento-terreno` costa `{ oro: 1 }`.

### Conexión con la capital (`ciudadesConectadas`)
- **Capital** (`capitalDe`): `capitalOriginal` si hoy su dueño es X; si no, la ciudad de X con menor id numérico;
  `null` si X no tiene ciudades (entonces nada está conectado).
- **Búsqueda en anchura** (BFS, cola FIFO; ≈ `collections.deque` en Python), en el mundo de la capital:
  1. cola = [centro de la capital]; se marca visitada.
  2. Se saca la primera. Si es el centro de una ciudad de X, esa ciudad queda **alcanzada**. Si además
     `tienePuerto` y aún no se hizo el **salto por mar**, se hace: se encolan los centros de **todas** las ciudades
     de X con puerto (por id numérico) que no estén visitadas. (No se exige que compartan masa de agua.)
  3. Se encolan las vecinas (orden de `vecinos`, dentro del mapa) no visitadas con `dueno === X` y `tieneCamino`.
  4. Repetir hasta vaciar la cola.
- Resultado: alcanzadas sin la capital, por id numérico. Un camino en casilla que ya no es de X no une nada.
- **Varios mundos (decidido al cerrar la 4c):** por ahora la conexión vive **solo en el mundo de la capital**. La
  BFS y el salto por mar cuentan únicamente las casillas y las ciudades con `mundo === capital.mundo`; una ciudad de
  X en otro mundo queda siempre `conectada = false`. Así lo hace hoy `caminos.ts`. Cuando llegue la era espacial
  se decidirá si un puerto espacial (u otro edificio) une mundos; será un cambio de contrato.
- **Cuándo:** después de **cada acción aceptada** (y no en `crearPartida`, donde no hay ciudades), para cada
  jugador no eliminado en `ordenJugadores`, **antes** de recalcular la niebla. Para cada ciudad suya por id: si
  `conectada` cambia, se guarda y se emite `ciudad-conectada` o `ciudad-desconectada` (`jugador` = dueño, `lugar` =
  centro). Al cambiar de dueño (captura o toma) se pone `conectada = false` **sin** evento, antes de recalcular.
- **Orden de eventos de una acción:** los de la acción → conexión → (niebla) → aparición → inspiración.
- **Rendimiento:** `rendimientoCiudad.total.oro` suma `reglas.caminos.oroPorCiudadConectada` si `ciudad.conectada`,
  junto con los `rendimiento-ciudad` (**antes** de los porcentajes). En el cierre del turno se usa el valor guardado
  (el de la acción anterior): la tarjeta muestra lo que se cobrará.

### Asentamientos libres: se toman entrando (pedido de Samir, 21 dic)
- **Moverse:** una unidad de **tierra** de cualquier clase (también colono y explorador) puede terminar su
  movimiento en la casilla de un asentamiento libre. Esa casilla se alcanza solo como **destino**: la búsqueda no
  sigue desde ella (no se pasa por encima). Los barcos no la alcanzan (es tierra).
- **Al llegar** (`mover-unidad` con destino ahí): (1) la unidad queda en el destino con `movimientosRestantes = 0`
  (`haActuado` no cambia); (2) `unidad-movida`; (3) vestigios del camino; (4) **toma**: ciudad nueva de X como hacía
  `sumar-asentamiento`: id `c{contadores.ciudad}`, `nombre` y `poblacion` del asentamiento, `fundador null`, `vida =
  vidaMaxCiudad` (completa), radio 1 y territorio con la regla de fundar, `conectada false`; `casilla.asentamiento =
  null`; si `capitalOriginal === null`, es su capital (regla de `capitalOriginal`: "asentamiento tomado" reemplaza a
  "sumado" y "vencido"); evento `asentamiento-sumado` (hito). La unidad queda dentro de la ciudad nueva.
- **Ya no se combate** contra asentamientos: `atacar`/`preverCombate` sobre su casilla → `{ ok: false }` / `{ posible:
  false }` con "Los asentamientos libres se toman entrando con una unidad."; `accionesValidas` no los lista. Solo se
  pelea contra unidades y ciudades de otro jugador.
- Se quitan: la acción `sumar-asentamiento`, `reglas.costoSumarAsentamiento`, `distanciaSumarAsentamiento`,
  `vidaAsentamiento`, `curacion.asentamiento`, `combate.fuerzaAsentamiento` y el paso 5(a) del cierre (curar
  asentamientos). `fundar-ciudad` sigue pidiendo `distanciaMinimaCiudades` a los asentamientos.

### Lo que NO cambia
`infoTecnologia`, `investigar`, `sugerirInvestigacion` (Caminos de Piedra no desbloquea unidades nuevas: el consejero
la puntúa igual), `preverCombate` entre unidades y contra ciudades, `costoCompra`, `puntos`, `RegistroTurno` y la
niebla. `accionesValidas` cambia solo en: `construir-camino` nueva, destinos de `mover-unidad` que incluyen
asentamientos, sin `atacar` a asentamientos, sin `sumar-asentamiento`, y sin `comprar-unidad` naval en ciudades sin puerto.

### Render y UI
- Pueden importar `src/engine/caminos.ts`. Caminos y puentes solo se dibujan con **niebla 2** (cambian en la
  partida: no son "lo recordado").
- **Caminos que se unen:** por cada casilla con `tieneCamino` y tierra, un tramo desde su centro hasta el borde con
  cada vecina que también `tieneCamino` y es tierra; sin vecinas, una placita corta. **Puente** donde `camino && rio`.
- **Tarjeta de casilla:** "Camino" o "Puente" si lo hay; botón "Construir camino ({costoOro} de oro)" si está en
  `accionesValidas`; en casilla propia de tierra sin camino que no lo está, el `motivo` de `aplicarAccion`.
- **Tarjeta de ciudad:** fila "Capital" con "Conectada a la capital (+{oroPorCiudadConectada} oro)" o "Sin conexión";
  "Puerto" si `tienePuerto`. (Textos reales de `src/ui/contenidos.ts`, revisados al cerrar la 4c.)
- **Avisos** (`src/ui/textos.ts`): `ciudad-conectada` ("Marenta ya está unida a la capital: +1 de oro"),
  `ciudad-desconectada` ("Marenta perdió su camino a la capital"), `asentamiento-sumado` ("Tomaste Ormel", y se abre
  la tarjeta de la ciudad nueva). `camino-construido` sin aviso. **Asentamiento:** la tarjeta dice "Entra con una
  unidad para tomarlo." (sin botones); sus casillas de destino llevan un aro dorado.
- `src/render/miniaturas.ts` (figuras de la cuadrícula de compra) usa el **mismo renderer** del mapa con un render
  target; solo lee `DefUnidad` y la geometría de edificios, **no** recibe ni toca el estado.

### Mínimo de datos desde la etapa 4c
| Archivo | Qué |
| --- | --- |
| `reglas.json` | `caminos: { tecnologia: "caminos-de-piedra", costoOro: 5, oroPorCiudadConectada: 1 }`, `movimiento: { extraRio: 1 }`; sin `costoSumarAsentamiento`, `distanciaSumarAsentamiento`, `vidaAsentamiento`, `curacion.asentamiento`, `combate.fuerzaAsentamiento` |
| `edificios.json` | `puerto`: `puerto: true`, `requiereTecnologia: "pesca"`, `costoOro` 35, `rendimiento { comida: 1, oro: 1 }` |
| `tecnologias-terreno.json` | `pesca.desbloquea.edificios = ["puerto"]` |
| `tecnologias-tronco.json` | `cascos-y-velas` sin puerto, con efecto `rendimiento-terreno` costa `{ oro: 1 }`; descripciones de Caminos de Piedra y Cascos y Velas al día |
| `pueblos/aveli.json` | descripciones que nombraban "barca desde el turno 1" mencionan el puerto |

## Caminos por niveles (etapa 4d, formato 5 sin cambio)

Pedido de Samir (21 dic): los caminos **suben solos al investigar** (tierra → piedra → tren) y cada nivel es **más
rápido**. Sin acción nueva de mejorar y **sin campo nuevo en el estado**: el nivel se deriva de las tecnologías, así
que `VERSION_FORMATO` sigue en 5. No cambian `construir-camino` (sigue siendo el de tierra, 5 de oro), puentes,
conexión con la capital ni su +1 de oro. Barcos: sin cambio.

### Los tres niveles (`reglas.caminos.niveles`, de menor a mayor)
| Nivel | Lo da (conocida por el dueño de la casilla) | Paso por camino (12 avos) | Guerrero (2 de mov.) por pradera |
| --- | --- | --- | --- |
| `tierra` | nada (`tecnologia: null`): todo camino, también el centro de una ciudad. Se construye con Caminos de Piedra | `terreno` 6 → 6 × c = **la mitad** | 4 casillas |
| `piedra` | **Gremios de Oficio** (`gremios-de-oficio`, era de las velas; pide Caminos de Piedra) | `terreno` 4 → 4 × c = **un tercio** | 6 casillas |
| `tren` | **Ruedas Dentadas** (`ruedas-dentadas`, era de los engranajes; pide Gremios de Oficio) | `fijo` 3 = **un cuarto de punto**, sin importar el terreno | **8 casillas** |

- Por qué esas: Gremios de Oficio = canteros y maestros de obra que empedran; Ruedas Dentadas = máquinas y rieles.
  Las dos son del **tronco** (todos los pueblos las tienen) y forman cadena: nadie tiene tren sin haber pasado por piedra.
- **"Hasta 8 por turno"** se cumple para las unidades de 2 de movimiento (la mayoría: colono, guerrero, arquero…).
  Una de 3 hace 12 y una de 4 hace 16. Se eligió **un cuarto fijo** y no "1/8 del turno de cada unidad" porque así el
  tren nunca es más lento que la piedra (con 1/8 del turno, un jinete de 4 iría 8 por tren y 12 por piedra).
- Nombre: la tecnología Caminos de Piedra da el camino de **tierra** (la piedra llega con Gremios). D ajusta las
  descripciones; si Samir prefiere, se cambia el `nombre` (el id no cambia). Ver "Decisiones a revisar".

### Nivel de una casilla (`nivelCamino`, `src/engine/caminos.ts`)
1. Si la casilla no `tieneCamino` (o está fuera del mapa) → `null`.
2. `d = casilla.dueno`. Si `d === null` o `d` no está en `jugadores` → el primer nivel (`'tierra'`).
3. Si no: el **último** nivel de la lista cuya `tecnologia` es `null` o está en `jugadores[d].tecnologiasConocidas`.
- **Dueño eliminado (caso explícito, cierre de la 4d):** no se da. Un jugador eliminado no tiene ciudades, y por la
  invariante 11 y la regla de territorio cada casilla con dueño pertenece a una ciudad de ese dueño (al perder la
  última ciudad, sus casillas pasan con ella al captor). Así que ninguna casilla tiene `dueno` = un eliminado. Si
  apareciera, vale el paso 3 sin regla especial (el jugador eliminado sigue en `jugadores` con sus tecnologías).
- Manda el **dueño de la casilla**, no el de la unidad: cualquier unidad de tierra, de cualquier dueño, usa el nivel
  de la casilla (como hoy usa el camino). Si la casilla cambia de dueño, toma el nivel del nuevo (puede bajar); si
  queda sin dueño, tierra. El centro de una ciudad tiene `dueno` = dueño de la ciudad.
- **Tramo** entre dos casillas vecinas con camino: su nivel es el **menor** de los dos (por posición en la lista).
  Así los rieles solo existen donde las dos casillas tienen tren.
- Reglas de datos (las revisa la prueba de datos): ids `tierra`, `piedra`, `tren` sin repetir; solo el primero con
  `tecnologia: null` y los demás con una tecnología existente; `fracciones ≥ 1`; cada nivel no más caro que el anterior
  para `c = 1` (tierra 6 ≥ piedra 4 ≥ tren 3).

### Movimiento por niveles (reemplaza a los medios puntos)
- Unidad de cuenta: **12 fracciones = 1 punto** (constante del contrato, no dato). Todo sigue en enteros.
- Empieza con `12 × movimientosRestantes`.
- Paso de A a la vecina B (B ya pasó los filtros de siempre); `c` = costo de entrar a B con `movimiento-terreno`:
  - **Por camino** (A y B tierra y las dos `tieneCamino`): `nivel = menor(nivelCamino(A), nivelCamino(B))`; cuesta
    `fracciones × c` si su costo es `terreno`, o `fracciones` si es `fijo`. Sin extra de río (es puente, como hoy).
  - **Si no:** `12 × (c + extra)`, con el mismo `extra` de río que en la 4c.
  - Siempre un paso más (P-15): si quedan fracciones > 0, `nuevo = max(0, restante − costo)`. Desempates como antes.
- Al terminar: `movimientosRestantes = floor(restante / 12)`; **lo suelto se pierde** (no se guarda en el estado).
- Barcos: `12 × c`, igual que antes.
- **Equivalencia con la 4c:** con solo `tierra` (6 × c), todo da igual que en medios puntos (12 avos = 6 × medios),
  así que las pruebas de la 4c siguen valiendo multiplicando por 6.
- Ejemplos: guerrero (2) = 24 fracciones. Piedra a colina (c = 2): 8 → 3 casillas. Tren a montaña con vía: 3 fracciones, como en pradera.
  Tren y luego salir del camino a pradera: 21 restantes − 12 = 9 → al terminar ahí, 0 (los 9 se pierden).

### Render y UI (4d)
- `nivelCamino` para la tarjeta: "Camino de tierra", "Calzada de piedra" o "Vía de tren"; con río, el puente por
  nivel: **"Puente de madera"** (tierra), **"Puente de piedra"** (piedra), **"Puente de hierro"** (tren) (textos reales
  de `src/ui/textos.ts`; en 3D: tablero con baranda, pretiles con pilar, vigas en celosía con vía, `caminos3d.ts`).
  El centro de una ciudad con río no dibuja puente (van las casas encima); para el movimiento sigue siendo camino.
- `caminos3d.ts` ordena los niveles con su lista fija `NIVELES_CAMINO = ['tierra', 'piedra', 'tren']`, que coincide con
  el orden de `reglas.caminos.niveles` (lo revisa la prueba de datos). Si algún día se agrega un nivel, el render debe
  leer el orden de las reglas.
- Dibujo por tramo con el **menor** nivel de sus dos casillas: tierra = huella de tierra; piedra = adoquines; tren =
  rieles con durmientes (la placita sola usa el nivel de su casilla). Solo niebla 2, como en la 4c.
- Aviso opcional al completar una tecnología de `niveles` con `jugador === yo`: "Tus caminos ahora son de piedra".
- **Mejoras con escena** (`mejoras3d.ts`, 4d): la escena de la mejora reemplaza la flora y, si la escena ya muestra el
  recurso, el recurso no se dibuja aparte. La mejora **no** es "lo recordado" (etapa 2): escena, cerca y flora ralea
  solo con **niebla 2**; con niebla 1 la casilla se dibuja con su flora y recurso normales. *(Al cerrar la 4d,
  `mapa3d.ts` dibuja escena y cerca también con niebla 1: pendiente de UI, ver etapa 5 en `docs/plan.md`.)*

### Mínimo de datos desde la etapa 4d
| Archivo | Qué |
| --- | --- |
| `reglas.json` | `caminos.niveles`: `[{ "nivel": "tierra", "tecnologia": null, "costo": { "tipo": "terreno", "fracciones": 6 } }, { "nivel": "piedra", "tecnologia": "gremios-de-oficio", "costo": { "tipo": "terreno", "fracciones": 4 } }, { "nivel": "tren", "tecnologia": "ruedas-dentadas", "costo": { "tipo": "fijo", "fracciones": 3 } }]`. `src/data/index.ts` lo revisa con una función (como los efectos), porque `satisfies` no sirve con uniones de texto de un JSON |
| `tecnologias-tronco.json` | descripciones de Caminos de Piedra (caminos de tierra), Gremios de Oficio (calzadas de piedra) y Ruedas Dentadas (vías de tren) |

## Rivales y victorias (formato 6, etapa 5)

Samir aceptó P5-1…P5-13 de `docs/propuesta-etapa5.md` sin cambios (21 dic). Lo que la propuesta no fijaba lo decidió
el arquitecto en piloto automático (22 dic) y va marcado **(A)**: Samir lo revisa (ver "Decisiones a revisar", 12).
Los huecos que el motor encontró al implementar los decidió el integrador en piloto automático (22 dic) y van
marcados **(I)**; lo que solo se anota (el motor ya lo hacía y no cambia el juego) dice "anotado".

### Qué cambia en el estado (formato 6)
- `Dificultad` = `'facil' | 'normal' | 'dificil'`; `Personalidad` = `'guerrera' | 'constructora' | 'exploradora'`
  (se quita `'equilibrada'`). `ConfigJugador.personalidad: Personalidad | null` (nuevo, obligatorio).
- `RelacionDiplomatica`: + `avisoGuerraPor`, `avisoDesdeTurno` (los dos `null` al crear). `tregua` pasa a usarse.
- `Jugador`: + `conocidos: IdJugador[]` (vacío al crear) y `cercaDeGanar: ViaVictoriaMVP[]` (vacío).
- Acción nueva `avisar-guerra`. Eventos nuevos `guerra-avisada`, `tregua-terminada`, `jugador-conocido`,
  `cerca-de-ganar`; `paz-rechazada` + `automatica`.
- `ProgresoVia.cerca` (no está en el estado, pero cambia lo que devuelve `progresoVictorias`).
- `VERSION_FORMATO = 6` (`partida.ts`). Un guardado de formato 5 no se carga (aún no hay guardado: etapa 6).

### Rivales y dificultad (P5-1, P5-2, P5-3)
- **Cuántos:** la UI ofrece de `reglasPorTamano.rivalesMinimo` a `.rivales` (pequeño 1–2, mediano 2–4; por defecto el
  máximo). El motor sigue aceptando de 0 a `rivales` (0 = partida de 1 jugador, para pruebas) y lanza `Error` si son más.
  Puede haber 0 humanos (simulador). Más de 1 humano: aceptado por el motor, no lo ofrece la UI.
- **Dificultad:** una para todos los rivales (`config.dificultad`). No da bonos; solo cambia `reglas.ia[dificultad]`:
  | | `probError` | `frenaLider` | `coordina` |
  | --- | --- | --- | --- |
  | `facil` | 0.35 | no | no |
  | `normal` | 0.1 | sí | no |
  | `dificil` | 0 | sí | sí |
- **Personalidad:** `ConfigJugador.personalidad`. Humano: debe ser `null` (si no, `Error`). Rival con `null` **(A)**: la
  sortea el motor con un generador **aparte** `g = rngDesdeSemilla((semilla ^ 0x5bd1e995) >>> 0)`: por cada rival con
  `null`, en el orden de `config.jugadores`, `enteroAleatorio(g, 0, 2)` → `['guerrera', 'constructora', 'exploradora']`.
  `personalidad` ausente (`undefined`, p. ej. una config vieja) cuenta como `null` (anotado: lo hace el motor).
  `estado.rng` no cambia (el mapa de una semilla sigue siendo el mismo). `Jugador.personalidad` de un rival nunca es `null`.
  Personalidad desconocida o dificultad desconocida → `Error`.
- **La UI al empezar** (después de elegir pueblo): número de rivales (botones), dificultad (Fácil / Normal / Difícil,
  por defecto Normal **(A)**), y los rivales con personalidad `null` (sorteada, se descubre al conocerlos, P5-4) y
  pueblos sorteados por la UI entre los que no son `soloPruebas` (se repiten si hacen falta). `victoriasActivas` =
  las tres, `seguirTrasVictoria: true`.

### Diplomacia (P5-5, P5-6, P5-7)
Un registro por par (como siempre); clave con `claveDiplomacia`. Todo va por acciones de quien tiene el turno.
**Comunes a las cuatro acciones** (en este orden; el primero que falla da el motivo):
1. el otro existe y no es uno mismo ("Ese pueblo no existe.");
2. el otro no está eliminado ("Ese pueblo ya no está en la partida.");
3. lo conoces (`conocidos` lo incluye) ("Aún no conoces a ese pueblo.").

| Acción | Además pide | Efecto | Evento |
| --- | --- | --- | --- |
| `avisar-guerra` (contra) | estado `paz` ("Solo se avisa estando en paz."); sin aviso tuyo vigente ("Ya avisaste a {nombre}."); sin aviso vigente del otro contra ti, `avisoGuerraPor === contra` ("{nombre} ya te avisó.") **(I)** | `avisoGuerraPor = X`, `avisoDesdeTurno = turno` | `guerra-avisada` (`jugador` = contra) |
| `declarar-guerra` (contra) | no `guerra` ("Ya están en guerra."); no `tregua` ("Hay tregua con {nombre} {n} turnos más."); si X **no es humano**: aviso suyo con `turno ≥ avisoDesdeTurno + turnosAviso` ("Primero hay que avisar.") | `guerra`, `desdeTurno = turno`, aviso y `pazPropuestaPor` a `null` | `guerra-declarada` |
| `proponer-paz` (a) | `guerra` ("No están en guerra."); `pazPropuestaPor === null` ("Ya hay una propuesta de paz esperando.") | `pazPropuestaPor = X` | `paz-propuesta` (`jugador` = a) |
| `responder-paz` (de, acepta) | `acepta` booleano ("Hay que decir si se acepta o no."); `pazPropuestaPor === de` ("{nombre} no te propuso la paz.") | acepta: `tregua`, `desdeTurno = turno`, `pazPropuestaPor = null`; no: `pazPropuestaPor = null` | `paz-firmada` / `paz-rechazada` (`automatica: false`) |

- La columna "Además pide" va en su orden, después de los 3 comunes. **(I)** Avisar estando el otro avisado contra ti se
  rechaza porque hay un solo campo de aviso: aceptarlo borraría el aviso del otro (y una IA a la que le borran el aviso
  cada turno nunca puede declarar). Quien ya fue avisado puede declarar sin aviso si es humano, o esperar a que venza.
- **`jugador` y `lugar` de los eventos de diplomacia** (lo hizo el motor, queda fijo): `guerra-avisada` y
  `guerra-declarada` → `contra`; `paz-propuesta` → `a`; `paz-firmada` y `paz-rechazada` (manual o automática) → quien
  propuso; `tregua-terminada` → `null`; `jugador-conocido` → el que conoce (uno por cada lado). `lugar` es `null` en
  todos ellos. `paz-firmada.entre` y `tregua-terminada.entre` van en el orden de `ordenJugadores` (el de la clave).
- El humano declara sin aviso; la IA siempre avisa antes (P5-6), y el motor lo exige a todo jugador con `esHumano: false`.
- **Atacar sin guerra:** `preverCombate`/`atacar` contra unidad o ciudad de alguien que no está en `guerra` con X →
  `{ posible: false, motivo: 'No estás en guerra con {nombre}.' }` (paz y tregua igual). Los asentamientos libres siguen
  sin combatirse (formato 5: "se toman entrando"); moverse por territorio ajeno en paz se permite (no hay fronteras cerradas).
- **Al terminar su turno sin responder** (paso 0 del cierre, nuevo): cada relación con `pazPropuestaPor` ≠ null en que X es
  el que la recibió → `pazPropuestaPor = null`, evento `paz-rechazada` (`por` = X, `a` = quien propuso, `automatica: true`).
- **Al dar la vuelta la ronda** (paso 5(a) del cierre, que quedó libre en el formato 5), por clave en orden alfabético:
  tregua con `turno − desdeTurno + 1 ≥ turnosTregua` → `paz`, `desdeTurno = turno + 1`, evento `tregua-terminada`
  (firmada en el turno 10 con 5: tregua 10–14, paz desde el 15). Aviso con `turno ≥ avisoDesdeTurno + vigenciaAviso`
  → los dos a `null`, sin evento (con 1 y 3: avisa en el 10, puede declarar en 11, 12 o 13).
- `turnosDeTregua` = `max(0, desdeTurno + turnosTregua − turno)` si `tregua`, si no 0.
- **Conocer a otro** (después de recalcular la niebla en cada acción aceptada; en `crearPartida` igual pero sin
  eventos, porque no devuelve eventos): para cada par X, Y no
  eliminados en `ordenJugadores`, si X ve con niebla 2 una unidad o ciudad de Y y Y no está en `X.conocidos`, se agrega
  (y Y conoce a X a la vez: se agregan los dos), con un evento `jugador-conocido` para cada uno (`jugador` = X, `otro` = Y).
- `accionesValidas` lista las cuatro (orden de la unión; dentro, por orden de `ordenJugadores`; `responder-paz` primero
  `acepta: true`). `avisar-guerra` se lista también para el humano (la UI no lo ofrece).

**Cuándo acepta la IA la paz (P5-7)** (la IA decide; el motor no lo revisa): acepta si su fuerza cerca del frente es menor
que la del otro, o si lleva `guerra.turnosParaAceptarPaz` o más turnos en guerra; da la frase `aceptaPazPerdiendo`,
`aceptaPazCansancio` o `rechazaPaz`. "Fuerza cerca del frente" **(A)**: Σ `fuerza × vida / vidaUnidad` de las unidades
militares (no `civil` ni `exploracion`) de cada uno a distancia ≤ 5 de alguna ciudad de cualquiera de los dos (las del
otro, solo las que la IA ve con niebla 2).

### Victorias (P5-8, P5-9)
Se revisan **después de cada acción aceptada**, tras la conexión con la capital y la niebla/conocidos, para cada jugador no
eliminado en `ordenJugadores`, solo las vías de `victoriasActivas` que ese jugador aún no tiene en `victorias`:
- **Dominio:** hay ≥ 2 ciudades con `esCapitalOriginal`; **todas** tienen `dueno === X`; y todo otro jugador no eliminado
  tiene `capitalOriginal !== null` (si alguien aún no fundó, no se puede ganar por dominio). Con 1 jugador, nunca.
  Progreso: `controla / total` de `capitalesControladas`, "2 de 3 capitales"; con `total < 2`: 0 y "Aún sin rivales con capital".
- **Ciencia (Proyecto Horizonte):** `etapasHorizonteDe(X) ≥ reglasPorTamano.etapasHorizonte` (2 pequeño, 3 mediano).
  Progreso: etapas / meta, "1 de 2 etapas".
- **Puntuación:** solo al límite (como hasta ahora). Progreso: `puntos / puntos del líder` (líder con 0: 0), "{p} puntos (líder: {q})".
- **Al cumplirse:** se agrega a `victorias`, evento `victoria` (público). Si `final` era `'en-curso'` → `'ganada'` (o
  `'terminada'` + `partida-terminada` si `seguirTrasVictoria` es false). Si ya era `'ganada'`, es una **medalla**: queda
  en `victorias` y suma `porVictoria` a sus puntos, pero el ganador no cambia (P5-9).
- **"Cerca de ganar"** (`ProgresoVia.cerca`; P5-11), con `u = redondear(umbralCerca × 100)` y cuentas enteras: dominio
  `controla × 100 ≥ u × total` (y `total ≥ 2`); ciencia **(I)** `etapas ≥ max(1, meta − 1)` (le falta a lo sumo una
  etapa: 1 de 2 en pequeño, 2 de 3 en mediano; **no** usa `umbralCerca`, que con metas de 2–3 etapas solo se cumplía al
  ganar); puntuación: es el líder (empate: el primero en `ordenJugadores`) y `turno × 100 ≥ u × limiteTurnos`. Una vía ya ganada también tiene `cerca: true`. Justo
  después de revisar victorias, si `cerca` y la vía no está en `X.cercaDeGanar` → se agrega y evento `cerca-de-ganar`
  (`jugador` = X, `quien` = X, `lugar` = null). Una sola vez por vía y partida. **(I, 22 dic)** Solo mientras
  `final.estado === 'en-curso'`: si ya es `'ganada'` o `'terminada'` no se agrega nada a `cercaDeGanar` ni sale el
  evento (no tiene sentido "quedó cerca" de quien ya ganó, y así `partida-terminada` es siempre el último hito).
- **Comprar una etapa** (`comprar-etapa-horizonte`), en este orden: la ciudad existe ("Esa ciudad no existe.",
  anotado: lo hace el motor); ciudad propia ("Esa ciudad no es tuya."); conoce
  `horizonte.tecnologiaRequerida` ("Hace falta {nombre}."); `especializacion === 'academia'` ("Solo en una Academia.");
  `etapasHorizonteDe(X) < meta` ("El Proyecto Horizonte ya está completo."); `comprasEsteTurno < comprasPorCiudadPorTurno`
  ("Esta ciudad ya compró este turno."); `oro ≥ costos[etapasHorizonteDe(X)]` (ver "Costos por tamaño") sin descuentos ("Te falta oro: la
  etapa cuesta {n}."). Efecto: `etapasHorizonte + 1` en esa ciudad, oro, `comprasEsteTurno + 1`, evento `compra` (`que:
  'etapa-horizonte'`, `id` = ciudad). Perder la Academia es perder sus etapas (y su dueño nuevo las suma).
- **Costos por tamaño (I, 22 dic):** `costos = reglasPorTamano[estado.tamano].costoOroPorEtapaHorizonte ??
  reglas.horizonte.costoOroPorEtapa` (el `??` es "si falta, usa el otro", como `x if x is not None else y`). La lista del
  tamaño, si está, reemplaza **entera** a la general (no se mezclan por posición). Datos válidos: enteros ≥ 1 que no
  bajan, largo ≥ `etapasHorizonte` de ese tamaño y ≤ `reglas.horizonte.etapas.length` (los nombres de etapa siguen
  siendo los de `reglas.horizonte.etapas`); la lista general debe alcanzar solo a los tamaños sin lista propia. Todo
  el que muestre o use el costo (motor, IA, UI) aplica esta misma regla. Es un dato: `versionFormato` no sube.
- **Qué es el Horizonte (datos):** `reglas.horizonte.nombre` "Proyecto Horizonte", `descripcion` y una `etapas[k]` con
  nombre y descripción por cada costo (D los escribe: un observatorio, un faro de señales y una nave al alba, con nombres
  propios). La tarjeta de la Academia muestra la etapa siguiente con su nombre y costo.
- **Todos los humanos eliminados** **(A)** (si había al menos uno): fin como al límite en ese momento (si `'ganada'` →
  `'terminada'`; si no, gana el de más puntos), para no dejar a la IA jugando sola en el iPad.
- **Orden de eventos de una acción (reemplaza al de la 4c):** los de la acción → eliminados → conexión → conocidos →
  victorias → cerca de ganar → fin por humanos eliminados → aparición → inspiración. **(I)** El fin por humanos va
  después de victorias y cerca: si la captura que elimina al último humano da Dominio, primero se anota la victoria
  (el final sale `'terminada'` con ese ganador). **(I, 22 dic)** `cerca-de-ganar` **no** sale si, tras revisar
  victorias, `final.estado` ya no es `'en-curso'` (`'ganada'` o `'terminada'`): la acción que da la primera victoria
  (con o sin `seguirTrasVictoria`) emite `victoria` (y `partida-terminada` si corresponde) sin `cerca-de-ganar`, y las
  acciones siguientes de una partida `'ganada'` tampoco lo emiten. Así `partida-terminada` es siempre el **último**
  evento de la acción que termina la partida y el último hito de la crónica.
- **Seguir jugando (UI, P5-9):** al primer `victoria` con `final.estado === 'ganada'`: aviso grande "{nombre} ganó por
  {vía}" con "Ver final" (resumen simple de puntos y medallas hasta que llegue la crónica en la etapa 6) y "Seguir jugando"
  (se cierra y se sigue hasta el límite). Ver el final no cambia el estado; se puede volver.

### Eventos públicos y avisos (P5-11, `eventoVisiblePara`)
`eventoVisiblePara(datos, estado, evento, yo)` es true si:
1. **Público** (todos): `guerra-declarada`, `paz-firmada`, `tregua-terminada`, `victoria`, `partida-terminada`,
   `cerca-de-ganar`, `jugador-eliminado`, y `tecnologia-completada` de una tecnología con `esCumbre` ("cumbre terminada").
2. **Personal** (sin mirar niebla): `jugador === yo`; o `guerra-avisada`/`paz-propuesta` con `contra`/`a` = yo, o con
   `por === yo` (quien avisa o propone también ve lo suyo) **(I)**;
   `paz-rechazada` con `a` = yo; `ciudad-capturada` con `deJugador === yo` ("ciudad perdida").
3. **A la vista:** cualquier otro con `lugar` en niebla 2 para `yo` en el estado dado (para `unidad-movida`, si alguna
   casilla de `camino` está en niebla 2).
4. Si no, false. (Los públicos que el humano no conoce salen con el nombre del pueblo igual: son noticias del mundo.)
La UI muestra un aviso a la vez, abajo al centro (cola), solo de eventos visibles; los de 1 y 2 siempre, los de 3 solo en la
reproducción del turno rival.

### API de la IA (`src/engine/ai/`, `ApiIA`)
- `decidirTurno(motor, estado, jugador, opciones?) → { acciones, razones }`: pura y determinista (mismo estado = mismas
  acciones, en Node y Safari). La última acción es `terminar-turno`, **salvo** **(I)** que una acción de la lista termine
  la partida (`final.estado === 'terminada'`, p. ej. una victoria con `seguirTrasVictoria: false`): entonces la lista acaba
  en esa acción y no lleva `terminar-turno` (el motor lo rechazaría). Aplicadas en orden desde ese estado todas dan
  `ok: true`. `jugarTurno` = decidir + aplicar (lanza `Error` si una falla). Reglas de azar, niebla y presupuesto en el
  comentario de `ApiIA` (`types.ts`). Error si el jugador no es el activo o es humano.
- **Cómo piensa:** puntúa cada candidata de `accionesValidas` (recortadas: por unidad, a lo sumo ~12 destinos que más
  valen) con `valor × pesos[factor]` de su personalidad; elige la mejor; con probabilidad `probError` (generador local)
  elige la 2.ª o 3.ª. Aplica en una copia y repite hasta `terminar-turno` o `maxAcciones`.
- **Orden sugerido del turno:** responder paz → avisar/declarar/proponer paz → investigar (`sugerirInvestigacion` +
  pesos) → especializar (Academia si va a Ciencia o es constructora; Forja si es guerrera) → atacar (solo si
  `preverCombate` le conviene, salvo para tomar una ciudad) → mover (tomar asentamientos, vestigios, sitios para fundar,
  explorar, defender) → fundar → comprar → mejoras, caminos y puerto → etapas del Horizonte → expandir frontera → terminar.
- **Caminos, puertos, mejoras y asentamientos:** (1) **asentamientos libres:** cualquier unidad de tierra cerca entra a
  tomarlo (destino de `mover-unidad`; nunca `atacar`); la exploradora lo pone primero. (2) **caminos:** solo para unir
  una ciudad suya a la capital (la ruta más corta por su territorio; `ciudadesConectadas` dice si ya está) y, si es
  guerrera, hacia la frontera con quien está en guerra; tope 2 por turno y sin bajar de `reservaOro`. Mueve por caminos
  porque la búsqueda ya los usa (en piedra y tren llega más lejos: lo tiene en cuenta al medir distancias). (3) **puerto:**
  en ciudades con agua si quiere barcos o así se conecta a la capital (Avelí casi siempre). (4) **mejoras:** primero en
  casillas trabajadas con recurso de su mejora, luego las de mayor rendimiento.
- **Frenar al líder:** con `frenaLider`, si otro tiene `cerca` en dominio o ciencia, sube `frenar-lider` contra él
  (avisar y declarar, atacar su Academia o capitales). Con `coordina`, toda IA que lo conozca lo hace a la vez.
- **Avisar guerra:** a un vecino conocido cuando su fuerza cerca del frente ≥ `ventajaParaAvisar ×` la del otro (o al
  frenar al líder); declara en un turno siguiente si sigue conviniendo, si no deja vencer el aviso.
- **Frases:** la UI elige la frase de `DefPersonalidad.frases` según el evento (`jugador-conocido` → `saludo`,
  `guerra-avisada` → `aviso`, `guerra-declarada` → `declara`, `paz-propuesta` → `proponePaz`, respuesta a la paz →
  `aceptaPaz…`/`rechazaPaz`; para elegir entre las dos de aceptar, la UI usa la misma regla de P5-7 con lo que ve).

### Simulador (`scripts/sim.ts`, P5-13)
`npm run sim -- --partidas N --mapa pequeno|mediano [--desde S] [--dificultad facil|normal|dificil] [--hilos H]` (Node quita los tipos solo, como
`scripts/mapa.ts`). Partida k (k = 0…N−1): `semilla = S + k` (S = 1 por defecto); jugadores = `1 + rivales` (3 pequeño, 5
mediano), **todos IA**, dificultad `dificil`, personalidad `null` (las sortea el motor); pueblos por asiento con un
mulberry32 del script sembrado con la semilla: en pequeño una permutación de los 3 pueblos reales; en mediano los 3 más 2
sorteados, en orden sorteado. `victoriasActivas` las tres, `seguirTrasVictoria: false`. Juega con `jugarTurno` hasta
`'terminada'`. Una excepción o una acción rechazada cuenta en `errores` y corta esa partida (se sigue con la próxima).
- **Nombre de los archivos** **(I)**: `sim-{mapa}-{N}` con la dificultad por defecto (`dificil`) y
  `sim-{mapa}-{N}-{dificultad}` con otra (`--dificultad facil|normal`), así no se pisan corridas de distinta dificultad.
  Abajo, `{base}` es ese nombre.
- **CSV** `docs/balance/{base}.csv` (una fila por partida, `,` como separador, punto decimal, vacío si no aplica):
  `semilla, mapa, jugadores, dificultad, pueblo_0…pueblo_4, personalidad_0…personalidad_4, puntos_0…puntos_4,
  ganador_asiento, ganador_pueblo, ganador_personalidad, via, turno_victoria, llego_limite (0/1), turno_final,
  guerras, pazes, cumbre_turno_0…cumbre_turno_4, errores, ms_ia_media, ms_ia_max`. Todas son deterministas salvo
  `ms_ia_*` (se miden con `performance.now()` en el script, nunca en el motor ni la IA).
- **Resumen** `docs/balance/{base}-resumen.md`: por pueblo, apariciones n, victorias, p̂ = victorias / n y su
  **IC 95 % de Wilson** (z = 1,96: centro `(p̂ + z²/2n) / (1 + z²/n)`, medio ancho `z·√(p̂(1−p̂)/n + z²/4n²) / (1 + z²/n)`);
  lo mismo por asiento y por personalidad; proporción de cada vía; partidas decididas antes del límite; turno medio de
  la cumbre por pueblo; errores; `ms_ia` media y p95.
- **Criterio (P5-13 b):** con J jugadores por partida la meta es 1/J (pequeño 1/3; mediano, contando por aparición, 1/5)
  **(A: en mediano)**; balanceado si el IC entero de cada pueblo cae en `[1/J − 0,10, 1/J + 0,10]`. Avisos: un asiento con
  p̂ > 1/J + 0,10, una vía con > 70 % de las victorias, menos de 1 de cada 10 partidas decididas antes del límite. 0 errores.

### Mínimo de datos desde la etapa 5
| Archivo | Qué |
| --- | --- |
| `personalidades.json` (nuevo) | Las 3 `DefPersonalidad` con los 13 pesos, `guerra`, `reservaOro`, `emblema` y las 7 frases (sin copiar frases de otros juegos) |
| `reglas.json` | `diplomacia { turnosTregua: 5, turnosAviso: 1, vigenciaAviso: 3 }`, `victorias { umbralCerca: 0.75 }`, `ia` (tabla de dificultad), `horizonte.nombre/descripcion/etapas` (3); `reglasPorTamano.*.rivalesMinimo` (1 y 2) |
| `pueblos/*.json` | `lider { nombre, titulo }` en los 3 pueblos reales |
| `index.ts` | junta `personalidades` en `DatosJuego` y revisa con una función los ids y los 13 factores |

## Pulir y crónica (etapa 6, formato 6 sin cambio)

Contrato de la etapa 6 (arquitecto, 22 dic; lo marcado **(A)** lo decidió el arquitecto en piloto automático y lo
marcado **(I)** lo aprobó el integrador: **Samir lo revisa**, ver "Decisiones a revisar" 14). Tipos en `types.ts`,
sección 12: `ApiGuardado`, `ResultadoCarga`, `ApiCronica`, `RazonDecisiva`.

**`versionFormato` no sube (sigue en 6)** **(A)**: la forma de `EstadoJuego` no cambia. Lo nuevo es qué tipos de evento
entran a `cronica.hitos` (contenido, no forma), funciones puras y reglas de la UI. Además no existe ningún guardado
anterior (el guardado nace en esta etapa), así que no hay nada que migrar. Si en esta etapa alguien necesita un campo
nuevo en el estado, se pide al arquitecto y entonces sí sube a 7.

### Estados de solo lectura en los resultados (I)
- `ResultadoAccion` (ok) y `ApiIA.jugarTurno` devuelven `estado: SoloLectura<EstadoJuego>` (antes `EstadoJuego`). Así tsc
  marca cualquier escritura sobre un estado que comparte partes con otro (ver "Estados que comparten partes"). No cambia
  nada al correr: es solo para el compilador (viniendo de Python: como un `Final` que sí se revisa).
- Quien guarda "el estado actual" lo declara `SoloLectura<EstadoJuego>` (p. ej. `let estado: SoloLectura<EstadoJuego> | null`).
  `crearPartida` sigue devolviendo `EstadoJuego` (es nuevo, de nadie más) y se puede asignar a una variable `SoloLectura`.
- Dentro del motor, la copia que arma `aplicarAccion` sigue siendo `EstadoJuego` mutable hasta que la devuelve.
- Pruebas que cambian un estado a mano: `const e = structuredClone(r.estado) as EstadoJuego` (copia profunda; el cast es
  seguro justo porque es una copia nueva). Nunca un cast sin copiar.
- Al aplicarlo, tsc da 14 errores (lista y dueños en `plan.md`, etapa 6, fila 1).

### Crónica: qué se registra
Ya existía desde la etapa 3; **no cambia** `EstadisticasJugador` (una foto por turno y por jugador, también los
eliminados, que siguen con ceros):

| Campo | Qué es | Gráfica de la crónica |
| --- | --- | --- |
| `poblacion` | Σ población de sus ciudades | **Población** |
| `ciencia` | ciencia que rindió ese turno (`ultimoIngreso.ciencia`) | **Ciencia** |
| `oro` | oro que rindió ese turno (`ultimoIngreso.oro`) | **Oro** |
| `cultura` | cultura que rindió ese turno | (no se grafica) |
| `tesoro` | oro guardado al cerrar | (no se grafica) |
| `territorio` | casillas con `dueno` = él | **Territorio** |
| `fuerzaMilitar` | Σ fuerza × vida/vidaMax de sus militares, a 1 decimal | **Fuerza militar** |
| `ciudades`, `tecnologias`, `puntos` | conteos y puntos de Puntuación | tabla final (no se grafican) |

Reglas de la foto **(A)**:
1. Se toma al cerrar cada ronda (paso (b) del cierre, como hoy), con `turno` = el de esa ronda.
2. **Nuevo:** si la partida pasa a `'terminada'` a media ronda (victoria con `seguirTrasVictoria: false`, humanos
   caídos, todos eliminados), `terminarPartida` toma una última foto del turno en curso **solo si falta** (la última
   foto no tiene ese `turno`). Hoy una victoria por Ciencia a media ronda no deja la foto de su turno. Nunca hay dos
   fotos con el mismo `turno` (invariante nueva que prueba P). `turnos` queda en orden creciente de `turno`.
3. Tamaño medido: un mediano de 5 IA al turno 60 tiene 60 fotos ≈ 46 000 caracteres; no se poda nada.

### Hitos (`cronica.hitos`)
Entran **todos** los eventos de estos tipos, de todos los jugadores, en el orden en que salieron (copia propia):
`ciudad-fundada`, `ciudad-capturada`, `asentamiento-sumado`, `ciudad-especializada`, `tecnologia-completada`,
`jugador-eliminado`, `victoria`, `partida-terminada` (como hoy) y **(A) nuevos en la etapa 6:** `guerra-declarada`,
`paz-firmada`, `cerca-de-ganar` (solo mientras la partida está `'en-curso'`, decisión (I) del 22 dic) y `compra`
**solo** con `que === 'etapa-horizonte'`. `partida-terminada`, si está, es siempre el **último** hito. (Mediano al turno 60: ≈ 210 hitos,
≈ 23 000 caracteres; con los nuevos, unos pocos más.) Los hitos se guardan sin filtrar por niebla: quién ve qué lo
decide `momentosClave` al mostrarlos.

### `momentosClave(datos, estado, jugador, max = 12)` (`src/engine/cronica.ts`) (A)
1. Recorre `cronica.hitos` en orden.
2. **Qué puede saber:** si `final.estado === 'terminada'`, todos; si no (pantalla "Así va la partida"), solo los que
   `eventoVisiblePara(datos, estado, hito, jugador)` acepta.
3. **Se descartan:** `ciudad-especializada`, `asentamiento-sumado`, `partida-terminada`; `tecnologia-completada` salvo
   que sea cumbre (`datos.tecnologias[id]?.esCumbre === true`); `ciudad-fundada` salvo la **primera de cada jugador**
   (en todo `hitos`, no solo entre los visibles).
4. **Prioridad** (menor = más importante): 1 `victoria`; 2 `ciudad-capturada`, `jugador-eliminado`; 3 `cerca-de-ganar`,
   `guerra-declarada`, `paz-firmada`, `compra` (etapa del Horizonte); 4 cumbre; 5 primera ciudad.
5. Si quedan más de `max`, se queda con los `max` de menor prioridad; en empate, los más **recientes** (índice mayor).
   El resultado vuelve en el orden original de `hitos`. `max` entero ≥ 0; `max = 0` → `[]`.
6. Son los mismos objetos de `hitos` (solo lectura); la UI arma la frase de cada uno ("Turno 23 · Tarqa tomó Ilun").

### `turnoDecisivo(estado)` (`src/engine/cronica.ts`) (A)
"En qué turno se decidió todo" (diseño, "Después de ganar"). `null` si `final.estado === 'en-curso'`. Si no, con
G = `final.ganador`, V = `final.via`, T = `final.turno`:
- **V = `'puntuacion'`:** k = el menor `turno` de una foto tal que en esa foto y en **todas** las siguientes G tiene
  `puntos` estrictamente mayores que cada otro jugador → `{ turno: k, razon: 'lider-desde' }`. Si no hay (la última foto
  no lo tiene solo arriba, p. ej. empate desempatado), `{ turno: T, razon: 'victoria' }`.
- **V = `'dominio'` o `'ciencia'`:** si hay en `hitos` un `cerca-de-ganar` con `quien === G` y `via === V`, el `turno` del
  primero → `'cerca-de-ganar'`; si no, `{ turno: T, razon: 'victoria' }`.
- Frases de la UI: `lider-desde` → "Desde el turno k, {G} no soltó el primer lugar."; `cerca-de-ganar` → "En el turno k,
  {G} quedó cerca de ganar por {vía}."; `victoria` → "{G} ganó por {vía} en el turno T." ("Tú" / "ganaste" si G es el
  jugador de la pantalla).

### Guardado (`src/engine/guardado.ts` puro + `src/ui/guardado.ts` con `localStorage`)
**Motor (puro, sin DOM):**
- `serializar(estado)` = `JSON.stringify(estado)` (sin espacios). Estado igual → texto igual.
- `cargarPartida(datos, texto) → ResultadoCarga`. **Nunca lanza.** Revisa en este orden y para en el primero que falla:
  1. `JSON.parse` falla, o no da un objeto plano → `"La partida guardada está dañada y no se puede abrir."`
  2. `versionFormato` no es un número entero → el mismo mensaje de dañada.
  3. `versionFormato !== VERSION_FORMATO` → `"Esta partida es de otra versión del juego (formato {n}; ahora es {m}) y no
     se puede abrir. Empieza una nueva."` **(A) Sin migraciones en el MVP:** un guardado viejo se rechaza con ese
     mensaje (no hay guardados de formatos anteriores: el guardado nace con el 6).
  4. **Forma mínima:** tiene **exactamente** las claves de `EstadoJuego` (ni más ni menos); `ordenJugadores` no vacío
     y cada id está en `jugadores`; `jugadorActivo` está en `ordenJugadores`; `mundos` tiene al menos un mundo y en
     cada uno `casillas.length === ancho × alto` y `niebla[id].length === casillas.length` para cada jugador;
     `cronica.turnos` e `hitos` son arreglos → si no, mensaje de dañada.
  5. **Ids de datos:** cada `jugador.pueblo` (y su `personalidad` si no es null), `unidad.tipo`, `casilla.terreno`,
     `casilla.recurso`/`mejora` (si no son null), `ciudad.edificios`, `tecnologiasConocidas`, `tecnologiasAparecidas`,
     `inspiraciones` e `investigacionActual` (si no es null) existen en `datos` (con `tiene`) → si no,
     `"La partida guardada usa contenido que este juego ya no tiene ({id}) y no se puede abrir."` (el primer id que falte,
     recorriendo en ese orden de campos y en el orden de iteración de las invariantes).
  6. `ok: true` con `estado` (el objeto parseado) y `aviso` = `versionDatos !== datos.version` ?
     `"Esta partida se guardó con otros datos del juego ({versionDatos}); algunos números pueden haber cambiado."` : `null`.
  No revisa reglas de juego ni las invariantes 11–12 (eso lo hacen las pruebas con `tests/utiles/revisar.ts`).
- Propiedad que prueba P: `cargarPartida(datos, serializar(e))` da `ok: true`, `aviso: null` y un estado igual a `e`
  (`toEqual`), y seguir jugando desde él da lo mismo que desde `e` (determinismo).

**UI (`src/ui/guardado.ts`, nuevo; el único archivo que toca `localStorage`)** **(A)**:
- **Una sola ranura automática**, clave `albor:partida-auto` (todas las claves del juego empiezan con `albor:`). Sin ranura
  manual en el MVP: no hay menú donde ponerla sin romper la pantalla limpia; si se pide después, es otra clave
  (`albor:partida-manual`) con las mismas funciones.
- **Cuándo se guarda:** (1) al empezar cada turno del humano (después de que jugaron los rivales y antes de que toque
  nada); (2) al terminar la partida; (3) al esconderse la página (`visibilitychange` con `document.visibilityState ===
  'hidden'` y `pagehide`): en el iPad cerrar Safari o cambiar de app no avisa de otra forma. Guarda el estado **actual**,
  aunque sea a media animación del turno rival (cada estado entre acciones es válido).
- **Partida nueva:** al confirmar pueblo, rivales y dificultad, se guarda enseguida (pisa la anterior).
- `setItem` puede lanzar (`QuotaExceededError`, navegación privada): se atrapa con `try/catch`; un solo aviso por
  partida "No se pudo guardar la partida en este iPad." y se sigue jugando. Nunca se rompe el juego por el guardado.
- **Tamaño (medido):** mediano con 5 pueblos al turno 60 = **≈ 203 000 caracteres** (casillas 97 000, crónica 69 000,
  unidades 16 000, ciudades 8 000, niebla 6 000); pequeño al 40 ≈ 90 000. Safari deja ≈ 5 MB por sitio (cuenta ≈ 2 bytes
  por carácter → ≈ 0,4 MB por partida mediana): cabe **más de 10 veces**. **No se poda ni se comprime nada (A).** Si algún
  día no cabe, lo primero sería guardar la niebla como texto de dígitos y las fotos de crónica como arreglos.
- Fuera de `src/ui/guardado.ts` nadie usa `localStorage`; el estado cargado entra a `ui/partida.ts` por una función nueva
  (p. ej. `cargar(estado)`), igual que hoy entra el de `crearPartida`.

### Menú de inicio: "Seguir" (A)
- Al abrir el juego, la UI lee `albor:partida-auto`. Si hay texto y `cargarPartida` da `ok: true` y
  `final.estado !== 'terminada'`: antes de las tarjetas de pueblo, una tarjeta grande **"Seguir partida"** con el
  emblema y nombre de tu pueblo, "Turno {t} de {límite}", tamaño, y abajo **"Nueva partida"** (que lleva a las 3
  tarjetas de siempre). Si había `aviso`, se muestra al seguir.
- Si `cargarPartida` da `ok: false`: aviso con el `motivo` y el botón "Nueva partida" (la ranura se pisa al empezar otra;
  no se borra sola, por si se arregla con una versión nueva).
- Si la partida guardada está `'terminada'`: no hay "Seguir"; sí un botón chico **"Ver la crónica de la última partida"**.
- Al seguir: si `jugadorActivo` no es el humano (se guardó a media ronda), primero juegan los rivales que faltan (como al
  terminar el turno), y recién ahí le toca al humano. Cámara centrada en la capital (o `inicio`).
- Parámetros de la dirección `?pueblo`, `?semilla`, `?tamano`, `?vitrina`… siguen saltándose el menú y **no** guardan
  **(A)** (son para probar y para capturas: no deben pisar la partida de Samir). `?vitrina` nunca guarda (ya era regla).
- **(I)** Excepción: los 6 parámetros que solo cambian el dibujo o la medición (`?fps`, `?dpr`, `?aa`, `?niebla`,
  `?sombras`, `?olas`; `PARAMETROS_DE_DIBUJO` en `src/ui/guardado.ts`) **sí** leen la ranura (muestran "Seguir") y
  guardan. Cualquier otro parámetro en la dirección apaga la lectura y el guardado.

### Pantalla final con crónica (`src/ui/fin.ts` y `src/ui/cronica.ts`, SVG hecho a mano, sin dependencias)
Reemplaza al "Ver final" simple de la etapa 5. Se abre con "Ver final", sola al llegar a `'terminada'` y desde
"Ver la crónica de la última partida". De arriba abajo:
1. Ganador, vía y turno (como hoy) y la frase de `turnoDecisivo`.
2. Tabla de puntos con medallas (como hoy).
3. **Gráfica** de una variable a la vez, con 5 botones grandes: Población, Ciencia, Oro, Territorio, Fuerza militar.
   Una línea por pueblo con su `color` (la tuya más gruesa), eje x = `turno` de las fotos, eje y de 0 al máximo de lo que
   se dibuja (sin números negativos), 3–4 marcas en cada eje, línea vertical punteada en el turno de `turnoDecisivo`.
   SVG con `viewBox` y ancho 100 % (se ve igual en vertical y horizontal); sin hover: tocar un pueblo de la leyenda
   resalta su línea. Con 0 o 1 foto: "Todavía no hay turnos para graficar."
4. **Momentos clave:** `momentosClave(..., 12)` como lista "Turno n · frase".
5. Semilla y botones ("Ver el mapa"/"Seguir jugando" y "Nueva partida").
- **Qué pueblos se dibujan (A):** con la partida terminada, todos; mientras sigue ("Así va la partida" tras ganar con
  `seguirTrasVictoria`), solo tú y tus `conocidos` (como en el panel de victorias); los demás no aparecen.
- La gráfica es una función pura que arma el SVG (`svgGrafica(series, opciones): SVGElement` o el texto del SVG) para
  poder probar la escala sin pantalla. Mirar la crónica no cambia el estado.

### Lo que NO cambia en la etapa 6
Reglas de juego, `EstadoJuego`, acciones, eventos (solo qué tipos van a `hitos`), datos. El "ajuste fino" de D es solo
de números en `src/data` (si cambia `datos.version`, los guardados viejos cargan con `aviso`).

## Viniendo de Python

| TypeScript | Python más parecido |
| --- | --- |
| `interface Ciudad { … }` | `TypedDict` o `@dataclass` sin métodos |
| `'forja' \| 'academia'` | `Literal['forja', 'academia']` |
| `IdCiudad \| null` | `Optional[str]` |
| `Record<IdCiudad, Ciudad>` | `dict[str, Ciudad]` |
| `readonly` / `SoloLectura<T>` | `frozen=True` / no tocar |
| Unión discriminada `Accion` | varias clases y `match accion.tipo:` |

## Decisiones a revisar (Samir)

1. Casillas en **array plano** con índice odd-r, no `Record` por `"q,r"`.
2. Los datos entran por **`crearMotor(datos)`** (objeto `Motor`), no como parámetro en cada función.
3. **Turnos secuenciales** con `jugadorActivo`; la IA juega cuando el humano termina.
4. Proyecto Horizonte como **acción propia**, no como edificio.
5. **Pueblos repetibles** (color y nombre en `Jugador`), para tener 4 rivales en mediano. *Confirmada por Samir (21 dic).*
6. Estabilidad **fuera** del contrato del MVP. *Confirmada por Samir (21 dic).*
7. ~~Asentamientos libres se suman por `cultura` u `oro`, o se conquistan atacando.~~ *Cambiada por Samir (21 dic, formato 5): se toman con solo entrar con una unidad de tierra; solo se pelea contra ciudades de otro jugador.*
8. Río como **sí/no por casilla**, no por bordes entre casillas.
9. ~~Personalidad única `equilibrada`; dificultades `facil` / `dificil`.~~ *Cambiada por Samir (P5-2, P5-3): 3
   personalidades y 3 dificultades (formato 6).*
10. Límite de compras por ciudad y turno (`comprasEsteTurno`), para que el oro no compre un ejército entero en un turno.
11. Caminos por niveles (4d): piedra con **Gremios de Oficio** y tren con **Ruedas Dentadas**; el tren cuesta **un cuarto
    de punto fijo** (8 casillas con 2 de movimiento, 16 con 4); el nivel lo pone el **dueño de la casilla**. La tecnología
    "Caminos de Piedra" da caminos de tierra: ¿se le cambia el nombre (p. ej. "Senderos Apisonados")? *Decidido por el
    integrador en piloto automático (21 dic); Samir lo revisa.*
12. Etapa 5, lo marcado **(A)** en "Rivales y victorias" (arquitecto en piloto automático, 22 dic; Samir lo revisa):
    dificultad por defecto Normal; personalidad `null` sorteada con un generador aparte; diplomacia solo con pueblos
    conocidos; el motor exige el aviso a toda IA (el humano declara sin aviso); una propuesta de paz sin responder al
    terminar el turno cuenta como rechazo; el aviso dura 3 turnos; "fuerza cerca del frente" = unidades a ≤ 5 de alguna
    ciudad de los dos; Dominio pide que todos los vivos tengan capital; "cerca de ganar" en Puntuación = ser líder con
    75 % de los turnos jugados; si caen todos los humanos, la partida termina; en el simulador mediano la meta es 1/5
    por aparición; "Ver final" simple hasta la crónica de la etapa 6.
13. Etapa 5, lo marcado **(I)** (integrador en piloto automático, 22 dic; Samir lo revisa): no se puede avisar la guerra a
    quien ya te avisó ("{nombre} ya te avisó."); quien avisa o propone la paz ve su propio aviso; si cae el último
    humano con una captura que da Dominio, gana el que capturó; "cerca de ganar" por Ciencia = te falta a lo sumo una
    etapa (`etapas ≥ max(1, meta − 1)`); si una acción de la IA termina la partida, su turno no lleva `terminar-turno`; el
    simulador agrega `-{dificultad}` al nombre de sus archivos si no es `dificil`; el costo de oro del Horizonte puede
    ir por tamaño (`reglasPorTamano.*.costoOroPorEtapaHorizonte`, propuesta de datos-pueblos).

14. Etapa 6, lo marcado **(A)** en "Pulir y crónica" (arquitecto en piloto automático, 22 dic; Samir lo revisa):
    el formato no sube (6); una foto final si la partida termina a media ronda; entran a los hitos guerra, paz, "cerca
    de ganar" y etapas del Horizonte; "momentos clave" = 12 como máximo con prioridad fija; "se decidió en el turno k"
    (líder sin soltarlo en Puntuación, "cerca de ganar" en Dominio y Ciencia); una sola ranura automática
    (`albor:partida-auto`) sin ranura manual; se guarda al empezar tu turno, al terminar y al esconder la página; un
    guardado de otro formato se rechaza con un mensaje (sin migraciones), uno de otros datos se carga con aviso; no se
    poda nada (≈ 0,2 M caracteres en mediano); "Seguir partida" en el inicio; los parámetros de prueba no guardan; la
    crónica muestra solo a tus conocidos mientras la partida sigue. **(I)** del integrador: `SoloLectura<EstadoJuego>` en
    `ResultadoAccion` y `jugarTurno`.

## Cuándo sube `versionFormato`

Solo cuando cambia la **forma de `EstadoJuego`** (lo que va al guardado): campo nuevo, quitado o con
otro tipo. Cambios en `DatosJuego`/`Def*` (para eso está `versionDatos`), en firmas de funciones
(`Api*`, `Motor`) o en reglas de uso no la suben; se anotan igual en el historial como "N (sin cambio)".
(Regla aprobada por el integrador el 21 dic.)

## Historial de cambios

| Fecha | Versión formato | Cambio | Motivo | Módulos afectados |
| --- | --- | --- | --- | --- |
| 2026-12-21 | 1 | Primer borrador de todos los contratos | Inicio del proyecto (aprobado de antemano por el integrador) | todos |
| 2026-12-21 | 2 | `DefTerreno.generacion` (`GeneracionTerreno`: `banda`, `climas?`), uniones `BandaAltura` y `Clima`; `ReglasGenerales.generacion` (`ReglasGeneracion`); en `ReglasPorTamano`: `distanciaMinimaInicios`, `vestigios`, `asentamientosLibres`, `rios`; `Jugador.inicio: Lugar`; `DatosJuego.especializaciones` pasa a `Partial`; firmas `ApiHex`, `ApiAleatorio`, `ApiNiebla` (+ `DimensionesMapa`, `Punto2D`, `Sorteo`); mínimo de datos para la etapa 1 | El generador de la etapa 1 necesita elegir terrenos solo con datos y saber cuántas cosas poner; otros módulos necesitan las firmas de hex (OK del integrador) | motor, datos-pueblos, pruebas-balance; render/UI/IA al usar hex y niebla |
| 2026-12-21 | 2 (sin cambio) | Aclaración: la casilla de inicio exige terreno con `generacion.banda` `'llano'` o `'colina'` (paso 6 e invariante 12); comentarios de `types.ts` corregidos sin tocar tipos (`Jugador.inicio`, `DefTerreno.transitable`, `densidadRecursos`, `radioOrigen`) | Con la montaña transitable, la semilla 7 mediano ponía un inicio en montaña (aprobado por el integrador) | motor (ya lo cumple), pruebas-balance (invariante 12) |
| 2026-12-21 | 2 (sin cambio) | Etapa 2: `DefTerreno.aspecto?` (`AspectoTerreno`: `color`, `relieve`) con tabla por defecto por banda; `ApiHex.pixelAHex`; reglas de render y UI (solo leen, qué importa cada carpeta, jugador de la pantalla, niebla 0/1/2 y "lo recordado", tarjeta de casilla, semilla elegida en la UI); regla de cuándo sube `versionFormato` | El mapa en pantalla necesita colores y alturas desde datos, tocar casillas y no ver a través de la niebla (OK del integrador, propuestas b1–b3 y c3) | motor (`pixelAHex`), datos-pueblos (`aspecto`), interfaz-arte, pruebas-balance |
| 2026-12-21 | 3 | `AsentamientoLibre.vida`; eventos `ingresos`, `unidad-movida`, `ciudad-especializada` y `turno-iniciado` sin ingreso; `PrevisionCombatePosible.fuerzaAtacante/fuerzaDefensor/atacanteAvanza`; en `ReglasGenerales`: `oroInicial`, `culturaInicial`, `rendimientoRio`, `rendimientoCiudadBase`, `rendimientoPorHabitante`, `poblacionInicialCiudad`, `distanciaMinimaCiudades`, `distanciaSumarAsentamiento`, `vidaAsentamiento`, `visionCiudad`, `curacion`, `unidadCompradaPuedeActuar`, `mejorasCuentanComoCompra`; `combate` pasa a `ReglasCombate`; `ApiRendimiento` + `RendimientoCiudad` (`rendimiento.ts`); `config.jugadores` de 1 a 1+rivales; ingresos al **cerrar** el turno; sección "Turnos y ciudades" (cierre, fin al límite, puntos, movimiento, vestigios, fundar, compras, combate, niebla, `accionesValidas`, mínimo de datos) | Etapa 3: que motor y datos-pueblos implementen sin adivinar; reglas de juego marcadas (P-n) esperan a Samir (OK del integrador) | motor, datos-pueblos, interfaz-arte, pruebas-balance |
| 2026-12-21 | 3 (sin cambio) | Samir decidió P-1…P-15 (dejan de ser provisionales): fundar también en montaña (P-10); colonos y exploradores atacan con su fuerza (P-15), así que deben tener `fuerza ≥ 1`; el caso "fuerza 0" queda solo de resguardo; `DefUnidad.fuerza` sin "0 para civiles" | Respuestas de Samir del 21 dic (OK del integrador) | motor (fundar, quién ataca), datos-pueblos (fuerza de colono y explorador), pruebas-balance |
| 2026-12-21 | 3 (sin cambio) | Se escriben las decisiones mínimas de motor: unidad inicial o de vestigio nunca en ciudad ajena; al moverse la unidad queda en su destino antes de repartir vestigios y `unidad-movida` va antes de los `vestigio-encontrado`; `turnosParaCrecer ≥ 1` (o `null`); rechazos de investigar la misma, mover a la misma casilla y unidades navales ("etapa 4"); nombre de resguardo "Ciudad N". `RegistroTurno…fuerzaMilitar` se redondea a 1 decimal (`redondear(S×10)/10`); comentarios de `types.ts` al día | El contrato callaba esos casos (entrada de motor, etapa 3); `fuerzaMilitar` igual que las fuerzas de la previsión (OK del integrador) | motor (aplicar el redondeo de `fuerzaMilitar` en `turno.ts`), pruebas-balance, interfaz-arte (orden de eventos) |
| 2026-12-21 | 3 (sin cambio) | Regla de `capitalOriginal`: fundada, sumada o asentamiento vencido sí; ciudad capturada a otro jugador nunca | Decisión del integrador al cerrar la etapa 3 | motor (ya lo cumple), pruebas-balance |
| 2026-12-21 | 4 | `Jugador.inspiraciones`; evento `inspiracion`; `CondicionAparicion` con listas (`terrenos`, `recursos`); `Efecto`: + `movimiento-terreno`, `defensa-terreno`, `movimiento-extra`, `curacion-extra`, `puntos`, − `unidad-naval-inicial`; `DefPueblo`: + `tecnologiaOrigen?`, `coloresAlternos?`, `nombresAlternos?`, `soloPruebas?`, `aspecto.emblema?`; `ArchivoPueblo`; `ApiInvestigacion` + `InfoTecnologia` + `EstadoTecnologia` (`investigacion.ts`); sección "Investigación y pueblos" (forma del árbol, qué es investigable y sus rechazos, aparición, inspiración con costo en enteros, requisito de recurso, barcos, efectos nuevos, pueblos repetidos, consejero con fórmula fija, cumbre, uso en UI, mínimo de datos). Reglas de juego P4-1…P4-8 provisionales | Etapa 4: árbol completo y pueblos sin que motor ni datos adivinen (cambios técnicos aprobados de antemano por el integrador; lo de diseño espera a Samir) | motor, datos-pueblos, interfaz-arte, pruebas-balance; ia-rivales (consejero) en la etapa 5 |
| 2026-12-21 | 4 (sin cambio) | Aclaraciones: `terrenosOrigen` puede tener agua y cuenta cualquier casilla de esos terrenos (generación, paso 6); consejero: frases 4 y 5 con el `n` del recurso/terreno nombrado (los puntos siguen con el total), empates de las frases 6 y 7; decisiones mínimas de motor: `tecnologiaOrigen` conocida tras la inicial y aparecida sin evento (si no es de terreno, solo conocida), barcos iniciales en la primera agua libre de `hexesEnRadio`, nombres "X II"/color variado del motor, `movimiento-extra` de una tecnología completada en el cierre cuenta en su paso 4. Comentario de `DefPueblo.terrenosOrigen` en `types.ts` | El contrato callaba esos casos (entrada de motor, etapa 4, paso 1); sin agua Avelí con `["costa"]` no generaba mapa (OK del integrador) | motor (frase 4/5 del consejero: hoy pone el total), pruebas-balance (prueba "terrenosOrigen de tierra" y consejero), datos-pueblos (nada) |
| 2026-12-21 | 4 (sin cambio) | Sección "Parámetros de la dirección": lista de parámetros de la UI, solo `?demo=ciudad` manda una acción (legal, por `enviar`); `?vitrina` arma una copia de muestra que solo se dibuja (única excepción a "solo el motor crea estados", nunca se juega ni se guarda) | Cierre de las etapas 4 y 4b: dejar escrito lo que agregó el arte (pedido del integrador) | interfaz-arte, pruebas-balance (nada nuevo que probar) |
| 2026-12-21 | 5 | `Casilla.camino`, `Ciudad.conectada`; acción `construir-camino`; eventos `camino-construido`, `ciudad-conectada`, `ciudad-desconectada`; `DefEdificio.puerto?`; `ReglasGenerales.caminos` y `.movimiento.extraRio`; `ApiCaminos` (`caminos.ts`); movimiento en medios puntos (camino = mitad, río = +1 salvo puente); conexión con la capital por BFS + salto entre puertos (+1 de oro); barcos solo en ciudades con puerto y puerto con Pesca. Asentamientos libres se toman entrando: se quitan `AsentamientoLibre.vida`, `sumar-asentamiento`, `ViaSumarAsentamiento`, el combate contra asentamientos y sus reglas (`costoSumarAsentamiento`, `distanciaSumarAsentamiento`, `vidaAsentamiento`, `curacion.asentamiento`, `combate.fuerzaAsentamiento`) | Pedidos de Samir del 21 dic (caminos comprados con oro, puertos, "cualquiera se para y lo domina"); detalles con libertad dada al integrador | motor (mover, caminos.ts, conexión, compras, combate, cierre, generador, `VERSION_FORMATO`), datos-pueblos, interfaz-arte, pruebas-balance; ia-rivales en la etapa 5 |
| 2026-12-21 | 5 (sin cambio) | Cierre de la 4c: inicio con agua en el paso 6 del generador (ya hecho por motor); conexión solo en el mundo de la capital (varios mundos, explícito); textos reales de la UI ("Conectada a la capital (+1 oro)", "Sin conexión", "Entra con una unidad para tomarlo.", avisos); parámetros `?fps=1\|max`, `?demo=mitad`, `?vista=lejos`, `?vitrina=caminos`; `miniaturas.ts` no toca el estado | Revisión de cierre de la etapa 4c (pedido del integrador) | nadie (solo documenta lo hecho); pruebas-balance puede probar la regla del agua (ya la prueba `mapa.test.ts`) |
| 2026-12-21 | 5 (sin cambio) | Caminos por niveles: `NivelCamino`, `CostoPasoCamino`, `DefNivelCamino`, `ReglasGenerales.caminos.niveles`, `ApiCaminos.nivelCamino`; movimiento en **12 avos de punto** (tierra 6 × c, piedra 4 × c, tren 3 fijo); nivel = el más alto que conoce el dueño de la casilla, tramo = el menor de sus dos casillas. Sin campo nuevo en el estado | Pedido de Samir (21 dic: suben solos al investigar, cada vez más rápido); etapa 4d, paso 1 (OK del integrador) | motor (`caminos.ts`, `mover.ts`), datos-pueblos (`reglas.json`, `index.ts`, descripciones), interfaz-arte (tarjeta y dibujo por nivel), pruebas-balance; ia-rivales en la etapa 5 |
| 2026-12-22 | 5 (sin cambio) | Cierre de la 4d: `?vitrina=niveles\|mejoras` (qué cambian en la copia, incluido el `terreno` en `mejoras`); nombres de puente por nivel (madera, piedra, hierro) y centro de ciudad sin puente; caso "dueño eliminado" de `nivelCamino` (no se da por la invariante 11); orden fijo `NIVELES_CAMINO` del render; mejoras con escena solo con niebla 2 | Revisión de cierre de la etapa 4d (pedido del integrador) | interfaz-arte (corregir escena y cerca con niebla 1 en `mapa3d.ts`), pruebas-balance |
| 2026-12-22 | 6 | `Dificultad` + `'normal'`; `Personalidad` = guerrera/constructora/exploradora (− `equilibrada`); `FactorIA`; `ConfigJugador.personalidad`; `RelacionDiplomatica.avisoGuerraPor/avisoDesdeTurno`; `Jugador.conocidos/cercaDeGanar`; acción `avisar-guerra`; eventos `guerra-avisada`, `tregua-terminada`, `jugador-conocido`, `cerca-de-ganar`, `paz-rechazada.automatica`; `ProgresoVia.cerca`; `JugarTurnoIA` → `ApiIA` (`decidirTurno`, `jugarTurno`, `OpcionesIA`, `TurnoIA`); `ApiDiplomacia`, `ApiVictorias`, `ApiEventos`; datos: `DatosJuego.personalidades`, `DefPersonalidad`, `FrasesPersonalidad`, `DefDificultadIA`, `DefPueblo.lider?`, `ReglasPorTamano.rivalesMinimo`, `reglas.diplomacia/victorias/ia`, `reglas.horizonte.nombre/descripcion/etapas`. Sección "Rivales y victorias" (rivales y dificultad, diplomacia con tregua y aviso, victorias y cerca de ganar, etapa del Horizonte, eventos visibles, IA, simulador con CSV e IC de Wilson) | Etapa 5 con P5-1…P5-13 aceptadas por Samir (21 dic); detalles (A) del arquitecto en piloto automático, OK del integrador | motor (diplomacia, victorias, eventos, partida, cierre, combate, `VERSION_FORMATO`), datos-pueblos, ia-rivales, interfaz-arte, pruebas-balance, `scripts/mapa.ts` |
| 2026-12-22 | 6 (sin cambio) | Huecos de la etapa 5: `avisar-guerra` rechaza con "{nombre} ya te avisó." si `avisoGuerraPor === contra` (último rechazo de la acción); `eventoVisiblePara` paso 2 suma `por === yo` en `guerra-avisada`/`paz-propuesta`; `jugador`/`lugar` de los eventos de diplomacia; orden de eventos con eliminados y fin por humanos tras victorias y cerca; `cerca-de-ganar` también en la acción que termina la partida. Anotados: `personalidad` ausente = `null`; "Esa ciudad no existe." antes de los 6 rechazos de la etapa; `responder-paz` con `acepta` no booleano → "Hay que decir si se acepta o no." (tras los comunes). `types.ts` sin cambio | Revisión de pruebas-balance (7 huecos + 1); decisión del integrador en piloto automático | motor (rechazo nuevo en `validarAvisarGuerra`, `por === yo` en `eventos.ts`), pruebas-balance (quitar el `it.todo` del hueco 3, probar el rechazo nuevo), ia-rivales (no avisar a quien ya avisó), interfaz-arte (mostrar al humano su propio aviso/propuesta) |
| 2026-12-22 | 6 (sin cambio) | Propuestas de ia-rivales: "cerca de ganar" por Ciencia = `etapas ≥ max(1, meta − 1)` (sin `umbralCerca`, que queda solo para Dominio y Puntuación); `TurnoIA`/`decidirTurno`: si una acción termina la partida, la lista acaba ahí sin `terminar-turno`; simulador: archivos `sim-{mapa}-{N}[-{dificultad}]` (sufijo si no es `dificil`) y `--hilos`. Parámetros de la dirección `?rivales`, `?dificultad`, `?panel` documentados. `types.ts`: solo comentarios (`TurnoIA.acciones`, `ProgresoVia.cerca`, `reglas.victorias.umbralCerca`) | Con 0.75 y metas de 2–3 etapas, "cerca" en Ciencia solo salía al ganar; el motor rechaza `terminar-turno` en una partida terminada; no pisar corridas de otra dificultad (OK del integrador) | motor (`progresoCiencia` en `victorias.ts`), ia-rivales (`calcularLideres` en `ai/plan.ts` puede quitar `faltaUna`), pruebas-balance (prueba de "cerca" en Ciencia y de un turno de IA que gana), interfaz-arte (nada: ya lo hace) |
| 2026-12-22 | 6 (sin cambio) | `ReglasPorTamano.costoOroPorEtapaHorizonte?: number[]` (opcional): si está, reemplaza entera a `reglas.horizonte.costoOroPorEtapa` en ese tamaño; validación (enteros ≥ 1 que no bajan, largo entre `etapasHorizonte` y `horizonte.etapas.length`); la lista general solo debe alcanzar a los tamaños sin lista propia. Solo datos: no cambia el estado | Propuesta de datos-pueblos: con una sola lista, la única palanca por tamaño era la 3.ª etapa (120/200/1400 rompe la subida ordenada) (OK del integrador, (I)) | motor (`validarComprarEtapa`/`ejecutarComprarEtapa` en `victorias.ts`), datos-pueblos (`reglas.json` y validación en `src/data/index.ts`), ia-rivales (`calcularReserva` en `ai/puntaje.ts`), interfaz-arte (`ui/contenidos.ts`, `ui/progreso.ts`), pruebas-balance (`tests/datos.test.ts`, `tests/victorias.test.ts`) |
| 2026-12-22 | 6 (sin cambio) | Sección "Estados que comparten partes": `aplicarAccion` devuelve una copia ligera (casillas por encima con `hex`/`vestigio`/`asentamiento` compartidos, niebla con `slice`, registros de crónica compartidos); el estado de entrada y el devuelto son de solo lectura para todos; quien cambie algo copia antes con `structuredClone`; el motor reemplaza (no muta) esas partes. Invariante 3 y "Quién escribe el estado" al día; comentario de `Motor.aplicarAccion` en `types.ts` (sin cambio de firma) | Motor: `aplicarAccion` copia menos (turno de IA medio 46 → 28 ms) (pedido del integrador) | todos los que leen estados: interfaz-arte, ia-rivales, pruebas-balance (prueba con `congelarTodo`), motor (no mutar partes compartidas) |
| 2026-12-22 | 6 (sin cambio) | Cierre de la etapa 5: `?vitrina=ejercito` documentado (qué cambia en la copia: `inicio`, niebla, unidades, ciudades). Revisión sin violaciones: `src/ui`/`src/render` dentro de sus imports, motor sin `Math.random`/`Date.now`, IA con `ApiIA` exacta y azar local, `costoEtapaHorizonte` en motor, IA y UI. `types.ts` sin cambio | Revisión de cierre de la etapa 5 (pedido del integrador) | nadie (solo documenta lo hecho) |
| 2026-12-22 | 6 (sin cambio) | Etapa 6: `ResultadoAccion` (ok) y `ApiIA.jugarTurno` devuelven `SoloLectura<EstadoJuego>` (I); comentario de `ApiIA` nombra `victorias.ts` (`costoEtapaHorizonte`); sección 12 de `types.ts`: `ApiGuardado` (`serializar`, `cargarPartida` → `ResultadoCarga`), `ApiCronica` (`turnoDecisivo`, `momentosClave`), `RazonDecisiva`; comentarios de `Cronica` y `versionFormato`. Sección "Pulir y crónica": foto final a media ronda, hitos nuevos, momentos clave, turno decisivo, validación y mensajes de carga, guardado en `localStorage` (ranura, cuándo, tamaño medido), "Seguir" en el inicio, pantalla final con gráficas SVG. Sin campo nuevo en el estado | Etapa 6 (pedido del integrador; OK (I) para `SoloLectura` y el comentario; lo demás (A), Samir lo revisa) | motor (`guardado.ts`, `cronica.ts`, hitos en `acciones/index.ts`, foto final en `terminarPartida`, `copia-ligera.ts`), ia-rivales (`ai/index.ts`, `scripts/sim.ts`), interfaz-arte (`ui/partida.ts`, `ui/guardado.ts`, `ui/cronica.ts`, `ui/fin.ts`, menú de inicio), pruebas-balance (tipos en pruebas, `reglas-render.test.ts`, guardado y crónica) |
| 2026-12-22 | 6 (sin cambio) | Decisión (I): `cerca-de-ganar` solo mientras `final.estado === 'en-curso'` (ni en la acción de la primera victoria ni después, en `'ganada'` o `'terminada'`); `partida-terminada` es siempre el último evento de la acción que termina y el último hito. Reemplaza la frase "`cerca-de-ganar` también sale en la acción que termina la partida" (huecos de la etapa 5). `types.ts` sin cambio | pruebas-balance vio un "quedó cerca de ganar" por Puntuación después de `partida-terminada` (pequeño 3 IA, semilla 3) que entraba a los momentos clave (OK del integrador, (I)) | motor (ya hecho en `revisarCercaDeGanar`, `victorias.ts`), pruebas-balance (`tests/victorias.test.ts:74` debe pedir que no haya `cerca-de-ganar` en esa acción), interfaz-arte (nada) |
| 2026-12-22 | 6 (sin cambio) | "Menú de inicio": `?fps`, `?dpr`, `?aa`, `?niebla`, `?sombras`, `?olas` (`PARAMETROS_DE_DIBUJO`) sí leen y guardan la ranura; cualquier otro parámetro la apaga. `types.ts` sin cambio | Revisión de cierre de la etapa 6: el código ya lo hacía y el contrato solo nombraba los que no guardan (OK del integrador, (I)) | nadie (solo documenta lo hecho) |
