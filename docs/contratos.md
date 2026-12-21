# Contratos entre módulos

**Versión de formato actual: 2** (2026-12-21; revisado para la etapa 2 sin cambiarla). Explica `src/engine/types.ts`. Si este documento y el código no coinciden, **manda `types.ts`** y se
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
                                 EstadoJuego  --->  guardado (JSON en el navegador)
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
3. **El motor nunca muta el estado que recibe.** `aplicarAccion` devuelve un estado nuevo (puede
   copiar con `structuredClone` y modificar la copia). Los parámetros son `SoloLectura<EstadoJuego>`,
   así TypeScript marca error si alguien intenta escribir en ellos.
4. **Solo las acciones cambian el estado.** La UI, la IA y las pruebas mandan `Accion`; nadie edita
   campos a mano. El render solo lee.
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
| `VictoriaLograda`, `EstadoFinal` | Medallas y si la partida sigue | motor | UI, simulador |
| `ConfigPartida` | Semilla, tamaño, pueblos, dificultad, victorias activas | UI, simulador | motor |
| `Accion` | Unión discriminada: lo único que cambia el estado | UI, IA, pruebas | motor |
| `ResultadoAccion`, `Evento` | Estado nuevo + qué pasó (avisos, resumen rival) | motor | UI, IA, pruebas |
| `PrevisionCombate` | Daño exacto antes de atacar | motor | UI (tarjeta), IA |
| `SugerenciaInvestigacion` | El consejero: 3 tecnologías con motivo | motor | UI (árbol), IA |
| `ProgresoVictorias` | Qué tan cerca está cada uno de cada vía | motor | UI (panel), IA |
| `Motor`, `CrearMotor` | La API pública | motor | UI, IA, simulador, pruebas |
| `JugarTurnoIA` | Turno completo de un rival | IA | UI (tras terminar turno), simulador |
| `DatosJuego`, `Def*`, `Efecto`, `Reglas*` | Contenido y números del juego | datos-pueblos (JSON) | motor, UI (nombres, colores) |
| `SoloLectura<T>` | Versión de solo lectura profunda de un tipo | — | firmas de la API |
| `AspectoTerreno` (en `DefTerreno.aspecto?`) | Color y relieve de la casilla en 3D | datos-pueblos (`terrenos.json`) | render (el motor lo ignora) |
| `BandaAltura`, `Clima`, `GeneracionTerreno` | Dónde pone cada terreno el generador | datos-pueblos (en `DefTerreno`) | motor (generador) |
| `ReglasGeneracion` | Números del generador que no dependen del tamaño | datos-pueblos (`reglas.json`) | motor |
| `ApiHex`, `ApiAleatorio`, `ApiNiebla`, `DimensionesMapa`, `Punto2D`, `Sorteo` | Firmas de `hex.ts`, `aleatorio.ts`, `niebla.ts` | motor | render, UI, IA, pruebas |

### Detalles que importan

- **Mapa:** `Mundo.casillas` es un array de `ancho*alto`. `fila = r`, `columna = q + floor(r/2)`,
  `indice = fila*ancho + columna` (mapa rectangular "odd-r" en coordenadas axiales). La niebla usa el
  mismo índice: `0` nunca visto, `1` visto antes, `2` visible ahora. Las funciones de conversión las
  da el motor (`hex.ts`); nadie calcula índices a mano.
- **Turnos:** uno tras otro (`jugadorActivo`). El humano manda `terminar-turno`; luego la UI llama a
  `JugarTurnoIA` por cada rival en orden. Cuando termina el último de `ordenJugadores`, sube `turno`
  y se guarda un `RegistroTurno`. Los ingresos se cobran al empezar el turno de cada jugador
  (evento `turno-iniciado`).
- **Datos al motor:** `crearMotor(datos)` se llama una vez; el `Motor` guarda los datos y sus funciones
  tienen la firma corta pedida (`aplicarAccion(estado, accion)`, etc.). Los datos no viajan en el
  estado; el estado guarda `versionDatos` para avisar si un guardado viene de otros datos.
- **Errores:** acción inválida → `{ ok: false, motivo }` en español, listo para mostrar. Config de
  partida inválida → `crearPartida` lanza `Error` (es un error de programación, no del jugador).
- **Proyecto Horizonte:** acción propia `comprar-etapa-horizonte` en una ciudad Academia; costos en
  `reglas.horizonte`; cuántas etapas hacen falta, en `reglasPorTamano`. Las etapas cuentan para quien
  sea dueño de la ciudad; perder la Academia es perder sus etapas.
- **Dominio:** controlar todas las ciudades con `esCapitalOriginal` (usa `Jugador.capitalOriginal`).
- **Seguir jugando:** la primera victoria pasa `final` a `'ganada'`; se sigue hasta el límite sumando
  victorias a `victorias`. Con `seguirTrasVictoria: false` (simulador) pasa directo a `'terminada'`.
- **Diplomacia:** en el MVP solo `guerra` y `paz`; las partidas empiezan en paz. `tregua` y `alianza`
  ya existen en la unión para no cambiar el formato después.
- **IA y niebla:** la IA no usa casillas con niebla `0` para ese jugador; sí puede leer datos
  públicos (puntos, progreso de victorias, diplomacia). Su azar se deriva de `rng + jugador + turno`
  sin tocar `estado.rng`.
- **Efectos:** ventajas de pueblo, edificios, tecnologías y especializaciones usan la misma unión
  `Efecto`. Si un dato necesita un efecto nuevo, se pide aquí; no se inventa en el JSON.
- **Puertas abiertas:** `TamanoMapa`, `Dificultad`, `Personalidad`, `Especializacion`, `Era`,
  `ViaVictoria` (`ViaVictoriaFutura` ya listada), `CategoriaRecurso` (`natural-unico`),
  `Mundo.clase`, `EstadoDiplomatico` y `Evento` son uniones que se amplían. Al ampliar una,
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
y la **reemplaza** por lo que devuelve el motor; nunca cambia un campo. Las funciones de `src/render` y
`src/ui` reciben `SoloLectura<EstadoJuego>` y `SoloLectura<DatosJuego>` y solo leen.
- `src/render` puede importar: `import type` de `types.ts`, `hex.ts`, `niebla.ts` y Three.js. **No**
  importa `motor.ts`, `generador.ts` ni nada que cree o cambie estados (lo revisa una prueba).
- `src/ui` (y `main.ts`) además pueden importar `motor.ts` (`crearMotor`) y `src/data/index.ts`.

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
7. Asentamientos libres se suman por `cultura` u `oro`, o se conquistan atacando.
8. Río como **sí/no por casilla**, no por bordes entre casillas.
9. Personalidad única `equilibrada`; dificultades `facil` / `dificil`.
10. Límite de compras por ciudad y turno (`comprasEsteTurno`), para que el oro no compre un ejército entero en un turno.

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
