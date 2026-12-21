# Contratos entre módulos

**Versión de formato actual: 3** (2026-12-21, etapa 3: turnos y ciudades). Explica `src/engine/types.ts`. Si este documento y el código no coinciden, **manda `types.ts`** y se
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
| `ApiRendimiento`, `RendimientoCiudad` (etapa 3) | Rendimiento de casillas y ciudades, costos de compra, vida máxima de ciudad (`rendimiento.ts`) | motor | motor (cierre de turno), UI (tarjetas), IA, pruebas |
| `ReglasCombate` (etapa 3) | Números de la fórmula de combate | datos-pueblos (`reglas.json`) | motor |

### Detalles que importan

- **Mapa:** `Mundo.casillas` es un array de `ancho*alto`. `fila = r`, `columna = q + floor(r/2)`,
  `indice = fila*ancho + columna` (mapa rectangular "odd-r" en coordenadas axiales). La niebla usa el
  mismo índice: `0` nunca visto, `1` visto antes, `2` visible ahora. Las funciones de conversión las
  da el motor (`hex.ts`); nadie calcula índices a mano.
- **Turnos:** uno tras otro (`jugadorActivo`). El humano manda `terminar-turno`; luego la UI llama a
  `JugarTurnoIA` por cada rival en orden. Cuando termina el último de `ordenJugadores`, se guarda un
  `RegistroTurno` y sube `turno`. **Desde formato 3 los ingresos se cobran al cerrar el turno de cada
  jugador** (dentro de su `terminar-turno`, evento `ingresos`); orden exacto en "Turnos y ciudades".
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
y la **reemplaza** por lo que devuelve el motor; nunca cambia un campo. Las funciones de `src/render` y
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
  al costo; `experiencia-inicial` suma experiencia a las unidades nuevas; `unidad-naval-inicial`, etapa 4.
- En efectos de ciudad no valen `fuerza-unidades` ni `vision-extra` (la prueba de datos lo revisa).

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
   (tope `vidaAsentamiento`); (b) se agrega `RegistroTurno` del `turno`; (c) si `turno === limiteTurnos`,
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
  sería instantáneo. La config de la etapa 3 en la UI usa `victoriasActivas: ['puntuacion']`.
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
  Unidades no `naval` no entran al agua (`esAgua`); las `naval` solo al agua (etapa 4). Se puede entrar a
  la ciudad propia si no tiene unidad.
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
  (Vale también para la primera ciudad que llegue por un asentamiento.)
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
  (desde la etapa 4 también `'propia'` del pueblo y `'terreno'` aparecida). Se puede cambiar cuando sea; la
  barra es una sola y **no se pierde nada al cambiar (P-13)**. Costo en la etapa 3 = `costo` (sin inspiración).
  Pedir la que ya se está investigando → `ok: false` ("Ya estás investigando …"); `accionesValidas` no la lista.
- `sumar-asentamiento` (P-11): asentamiento con niebla 2 para X, una unidad de X a
  `distanciaSumarAsentamiento` o menos, `cultura` u `oro` ≥ `costoSumarAsentamiento[via]`. Se vuelve ciudad
  de X: `fundador null`, `nombre` y `poblacion` del asentamiento, resto como al fundar; `casilla.asentamiento
  = null`. Evento `asentamiento-sumado` (hito).

### Combate (`atacar` y `preverCombate` usan la misma función)
**Quién puede:** unidad propia con `fuerza > 0`, de cualquier clase (también `civil` y `exploracion`:
atacan con su fuerza baja y la misma fórmula, P-15; `naval` en la etapa 4), `!haActuado`, `movimientosRestantes > 0`. **Objetivo:** casilla con niebla 2 para X con
unidad o ciudad de un jugador en `guerra` con X (etapa 5), o un asentamiento libre (siempre se puede).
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
  `comprar-etapa-horizonte` (dan `ok: false`, "Llega en la etapa 5"). Unidades `naval`: comprarlas o
  atacar con ellas da `ok: false` ("Los barcos llegan en la etapa 4.").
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
| 2026-12-21 | 3 | `AsentamientoLibre.vida`; eventos `ingresos`, `unidad-movida`, `ciudad-especializada` y `turno-iniciado` sin ingreso; `PrevisionCombatePosible.fuerzaAtacante/fuerzaDefensor/atacanteAvanza`; en `ReglasGenerales`: `oroInicial`, `culturaInicial`, `rendimientoRio`, `rendimientoCiudadBase`, `rendimientoPorHabitante`, `poblacionInicialCiudad`, `distanciaMinimaCiudades`, `distanciaSumarAsentamiento`, `vidaAsentamiento`, `visionCiudad`, `curacion`, `unidadCompradaPuedeActuar`, `mejorasCuentanComoCompra`; `combate` pasa a `ReglasCombate`; `ApiRendimiento` + `RendimientoCiudad` (`rendimiento.ts`); `config.jugadores` de 1 a 1+rivales; ingresos al **cerrar** el turno; sección "Turnos y ciudades" (cierre, fin al límite, puntos, movimiento, vestigios, fundar, compras, combate, niebla, `accionesValidas`, mínimo de datos) | Etapa 3: que motor y datos-pueblos implementen sin adivinar; reglas de juego marcadas (P-n) esperan a Samir (OK del integrador) | motor, datos-pueblos, interfaz-arte, pruebas-balance |
| 2026-12-21 | 3 (sin cambio) | Samir decidió P-1…P-15 (dejan de ser provisionales): fundar también en montaña (P-10); colonos y exploradores atacan con su fuerza (P-15), así que deben tener `fuerza ≥ 1`; el caso "fuerza 0" queda solo de resguardo; `DefUnidad.fuerza` sin "0 para civiles" | Respuestas de Samir del 21 dic (OK del integrador) | motor (fundar, quién ataca), datos-pueblos (fuerza de colono y explorador), pruebas-balance |
| 2026-12-21 | 3 (sin cambio) | Se escriben las decisiones mínimas de motor: unidad inicial o de vestigio nunca en ciudad ajena; al moverse la unidad queda en su destino antes de repartir vestigios y `unidad-movida` va antes de los `vestigio-encontrado`; `turnosParaCrecer ≥ 1` (o `null`); rechazos de investigar la misma, mover a la misma casilla y unidades navales ("etapa 4"); nombre de resguardo "Ciudad N". `RegistroTurno…fuerzaMilitar` se redondea a 1 decimal (`redondear(S×10)/10`); comentarios de `types.ts` al día | El contrato callaba esos casos (entrada de motor, etapa 3); `fuerzaMilitar` igual que las fuerzas de la previsión (OK del integrador) | motor (aplicar el redondeo de `fuerzaMilitar` en `turno.ts`), pruebas-balance, interfaz-arte (orden de eventos) |
