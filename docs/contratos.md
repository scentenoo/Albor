# Contratos entre módulos

Explica `src/engine/types.ts`. Si este documento y el código no coinciden, **manda `types.ts`** y se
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

## Historial de cambios

| Fecha | Versión formato | Cambio | Motivo | Módulos afectados |
| --- | --- | --- | --- | --- |
| 2026-12-21 | 1 | Primer borrador de todos los contratos | Inicio del proyecto (aprobado de antemano por el integrador) | todos |
