# Plan de la versión web de Albor (MVP)

Mantiene: **arquitecto** (con OK del integrador). Fuente: `docs/diseno.md`. Última revisión: 2026-12-21 (cierre de etapas 4 y 4b).

**Ritmo:** ~7 h por semana (1 a 1,5 h al día, 5 días). **Libres:** 24, 25 y 31 dic, 1 ene.
**Hito:** versión web jugable el **11 abr 2027**. Si el semestre empieza antes, se estiran las
etapas 5 y 6 al mismo ritmo: cambia la fecha, no el orden.

**Agentes:** arquitecto (A) · motor (M) · datos-pueblos (D) · ia-rivales (IA) · interfaz-arte (UI) ·
pruebas-balance (P) · integrador (I, sesión principal: reparte, revisa, corre todo y hace commits).
"‖" = va en paralelo. Toda etapa cierra con: P corre todo → A revisa contratos → I marca la casilla.

## Resumen

| Estado | Etapa | Fechas | Se entrega |
| --- | --- | --- | --- |
| [x] | 0. Preparar la web | 22–28 dic 2026 | Proyecto Vite+TS, un hexágono 3D publicado y en la pantalla de inicio del iPad |
| [x] | 1. Motor | 29 dic 2026 – 10 ene 2027 | Mapa hex con semilla, terrenos y recursos; consola con Node |
| [x] | 2. Mapa en pantalla (liviana) | 11–24 ene 2027 | Mapa 3D, cámara con los dedos, tocar casilla → tarjeta |
| [x] | 3. Turnos y ciudades | 25 ene – 14 feb 2027 | Unidades, combate previsto, ciudades, compras, terminar turno |
| [x] | 4. Investigación y pueblos | 15 feb – 7 mar 2027 | Árbol completo en datos, aparición, inspiración, consejero |
| [x] | 4b. Arte | (adelantada, 21 dic) | Luz, terreno vivo, recursos, fauna, ciudades, unidades y barcos con modelos; 60 fps en mediano |
| [ ] | 5. Rivales y victorias | 8–28 mar 2027 | IA, guerra y paz, 3 victorias, simulador CSV |
| [ ] | 6. Pulir y crónica | 29 mar – 11 abr 2027 | Crónica con gráficas, guardado, partida completa en el iPad |

---

## Etapa 0 — Preparar la web (22–28 dic 2026) [x]

Hecho (21 dic): primer borrador de contratos, este plan, repo en `C:\dev\albor` con `.gitattributes` (`eol=lf`).

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | Samir | Instalar Node LTS en Windows: `winget install OpenJS.NodeJS.LTS` (o el instalador de nodejs.org); cerrar y abrir PowerShell, `node -v` |
| 2 | I | `package.json` con Vite, TypeScript, Three.js, Vitest; `tsconfig` estricto; `vite.config.ts` con `base: './'`; scripts `dev`, `build`, `test`, `sim` |
| 3 | UI ‖ P | UI: `index.html` + un prisma hexagonal low-poly que gira, `manifest.webmanifest`, ícono hecho con código. P: prueba de humo de Vitest y prueba "el motor no importa DOM/Three ni usa Math.random" |
| 4 | I | Crear en Render un **Static Site** conectado al repo privado de GitHub (con confirmación de Samir): build `npm ci && npm run build`, publish directory `dist`, auto-deploy al hacer push a `main` |

**Cierra con:** `npx tsc --noEmit` sin errores · `npm test` verde · `npm run build` da `dist/` con rutas relativas · el sitio de Render publica el último push.

**Probar en el iPad** (PowerShell):
```powershell
cd C:\dev\albor
npm install
npm run dev -- --host        # muestra "Network: http://192.168.x.x:5173"
```
- Safari del iPad (misma Wi-Fi) → la dirección "Network". Si no abre: permitir Node (o el puerto 5173)
  en el Firewall de Windows para **redes privadas**, y revisar que la Wi-Fi esté marcada como privada
  (Configuración → Red e Internet → Wi-Fi → propiedades).
- Publicado: `https://albor-lkgj.onrender.com` → Compartir → **Agregar a pantalla de inicio** → abrir
  desde el ícono: debe verse a pantalla completa, sin zoom ni rebote.

## Etapa 1 — Motor (29 dic 2026 – 10 ene 2027) [x]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | M ‖ D | M: `hex.ts` (vecinos, distancia, anillos, índice↔hex, hex→píxel), `aleatorio.ts` (mulberry32 sobre `estado.rng`), generador de mapa por semilla, `crearMotor`/`crearPartida` con terreno, ríos, recursos, vestigios, asentamientos libres y posiciones de inicio. D: `terrenos.json`, `recursos.json`, `mejoras.json`, `reglas.json` y `plantilla-pueblo.json` |
| 2 | M | Niebla inicial por jugador; script de consola que imprime el mapa en texto (cómo correr TS en Node: ver riesgo j) |
| 3 | P | Pruebas: hex, misma semilla = mismo mapa, otra semilla = otro, JSON ida y vuelta, ids de datos válidos |
| 4 | A | Revisión de contratos (primer uso real de `types.ts`). Hecha el 21 dic: el código cumple; pendientes menores y propuestas para las etapas 2 y 3 en `docs/bitacora.md` |

**Cierra con:** pruebas verdes; 100 semillas generan mapas válidos (cada jugador con terreno de origen,
sin inicios a menos de `reglasPorTamano.distanciaMinimaInicios`). Contrato de formato 2: ver
"Generación del mapa" y "Mínimo de datos para `crearPartida`" en `docs/contratos.md`.
**Probar:** en PowerShell `npm test` y el script de consola; en el iPad todavía no hay nada nuevo que ver.

## Etapa 2 — Mapa en pantalla, versión liviana (11–24 ene 2027) [x]

Choca con las semanas fuertes de la tienda (11–31 ene): se reduce el alcance (ver riesgo c).

Contrato (21 dic, formato sigue en 2): `DefTerreno.aspecto`, `ApiHex.pixelAHex` y las reglas de
"Mapa en pantalla: render y UI" en `docs/contratos.md` (niebla, tarjeta, semilla, qué importa cada carpeta).

| Orden | Quién | Qué |
| --- | --- | --- |
| 0 | M ‖ D | M: `pixelAHex` en `hex.ts`. D: `aspecto` (color y relieve) en los 10 terrenos de `terrenos.json` |
| 1 | UI | `src/render/`: casillas con `InstancedMesh`, altura y color desde `aspecto` (o la tabla por banda), niebla 0/1/2 según el contrato, agua simple, luz de atardecer, borde de mesa; pixel ratio máx. 2. La partida se crea en la UI con `?semilla=` o una semilla sorteada; cámara centrada en el inicio del jugador de la pantalla |
| 2 | UI | Táctil con pointer events: arrastrar = cámara, pellizcar = zoom, tocar = seleccionar → tarjeta de casilla (terreno, rendimiento, defensa, movimiento, recurso con categoría, río, vestigio/asentamiento si se ven) |
| 3 | P | Pruebas: `pixelAHex` (ida y vuelta, puntos dentro, bordes, sin -0), `aspecto` en la prueba de datos (color "#rrggbb", relieve en −0,5..1,5, agua ≤ 0 < tierra), `src/render` no importa `motor.ts`/`generador.ts`; medición manual de fps |
| — | Colchón | Si falta tiempo: agua animada, árboles y borde de mesa pasan a la etapa 6 |

**Cierra con:** mapa mediano (24×24) a ~60 fps en el iPad; build estático funciona.
**Probar:** `npm run dev -- --host` → Safari; arrastrar, pellizcar, tocar casillas; agregar `?semilla=42` a la dirección debe dar siempre el mismo mapa. Push a `main` → revisar en la URL de Render.

## Etapa 3 — Turnos y ciudades (25 ene – 14 feb 2027) [x]

Contrato **formato 3** (21 dic): sección "Turnos y ciudades" de `docs/contratos.md` y `ApiRendimiento`
en `types.ts`. Las reglas marcadas **(P-1…P-15)** las decidió Samir el 21 dic (ver "Decisiones tomadas").

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | M ‖ D | **D:** campos nuevos de `reglas.json` (`oroInicial`, `culturaInicial`, `rendimientoRio: {comida: 1}`, ciudad base, por habitante, distancias, curación, `combate` completo, dos sí/no), `unidades.json` (colono, explorador, guerrero, arquero), `edificios.json` (4 de aldea), `especializaciones.json` (forja, academia; niveles 3/5/7), `tecnologias` del tronco de las Aldeas (4) y `eras`, plantilla con `tecnologiaInicial` y `unidadesIniciales: ["colono", "guerrero"]`; `index.ts` arma todo. **M (en este orden):** (a) `VERSION_FORMATO = 3`, `vida` en asentamientos, 1..1+rivales jugadores, oro/cultura inicial, unidades iniciales fuera de agua/montaña/vestigio/asentamiento con su visión; (b) `rendimiento.ts` (`ApiRendimiento`); (c) recalcular niebla; (d) `terminar-turno` con el cierre exacto, `RegistroTurno`, `puntos` y fin al límite; (e) `mover-unidad` + vestigios; (f) `fundar-ciudad` y territorio; (g) compras; (h) `expandir-frontera`, `especializar`, `sumar-asentamiento`; (i) combate (`preverCombate` + `atacar`); (j) `accionesValidas` |
| 2 | M | Acción `investigar` mínima: barra de ciencia y desbloqueos (sin aparición, inspiración ni consejero) |
| 2 | P (tras 1a–1d) | Ajustar `datos.test.ts` (esquema de reglas nuevas, unidades, edificios, especializaciones, `desbloquea` = `requiereTecnologia`, efectos válidos en ciudad) y `mapa.test.ts` (formato 3, partida de 1 jugador); `rendimiento.ts` en la lista de imports permitidos de `src/ui` |
| 3 | UI | Línea de oro/ciencia/cultura con "+N", tarjetas de ciudad (`rendimientoCiudad`) y unidad, casillas resaltadas desde `accionesValidas`, previsión de combate antes de atacar, avisos con los eventos, botón grande de terminar turno, lista simple de investigación; config de 1 jugador con `victoriasActivas: ['puntuacion']` |
| 2b | M | Ajuste de contrato del 21 dic: `fuerzaMilitar` del `RegistroTurno` redondeada a 1 decimal (`redondear(S×10)/10`, `turno.ts`). Las demás decisiones mínimas de motor ya quedaron escritas en "Turnos y ciudades" |
| 4 | P | Pruebas: previsto = ocurrido, `accionesValidas` ⇔ `aplicarAccion`, orden del cierre, crecimiento y niveles, especialización a nivel 3, compras y su límite, vestigios, río +1, niebla al mover, fin al límite (40 turnos en pequeño), determinismo con acciones repetidas (incluida una partida al azar con semilla), el estado no se muta, sin `Math.exp/pow/log` en el motor |

**Árbol mínimo ya aquí:** sí. Comprar unidades y edificios depende de `requiereTecnologia`, y la ciencia
es uno de los 3 números globales; si no hay nada que investigar, ese número no sirve hasta marzo.
Con solo 4 tecnologías del tronco se prueba temprano el contrato de `investigar` y la etapa 4
solo suma contenido y reglas (aparición, inspiración, requisitos, consejero), no plomería.

**Cierra con:** partida de 1 jugador (sin rivales) que se juega 40 turnos en pequeño y termina.
**Probar:** `npm run dev -- --host` → fundar, comprar, mover, pelear contra un asentamiento libre, terminar turnos.

## Etapa 4 — Investigación y pueblos (15 feb – 7 mar 2027) [x]

Contrato **formato 4** (21 dic): sección "Investigación y pueblos" de `docs/contratos.md`,
`ApiInvestigacion` y `ArchivoPueblo` en `types.ts`. Lo marcado **(P4-1…P4-8)** espera la respuesta de
Samir; motor y datos pueden empezar con la propuesta (cambiarla después es poco trabajo).

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | D ‖ M | **D:** (a) `index.ts`: `CondicionAparicion` con listas, efectos nuevos y sin `unidad-naval-inicial`, junta `tecnologias-terreno.json` y `src/data/pueblos/*.json` (`ArchivoPueblo`; id repetido → Error), `soloPruebas: true` en la plantilla. (b) Tronco completo (16, `mecanica-celeste` en engranajes) y unidades/edificios comunes de las eras nuevas (una militar por era como mínimo, una `naval` común). (c) `tecnologias-terreno.json` (9; sugerencia: Recolección bosque/selva, Minería colinas/montaña, Pesca costa, Agricultura pradera, Trueque desierto, Rituales tundra/pantano, Doma con caballos visto y `requiereRecurso`, Fundición con hierro visto e `inspiracion` hierro, Navegación océano tras Pesca); mejoras con `requiereTecnologia` de su rama. (d) `pueblos/tarqa.json`, `aveli.json`, `kauri.json`: 12 propias (las del diseño), 2–3 unidades y 2 edificios únicos, ventaja (Tarqa: Minería + `vision-extra` en colinas/montaña; Avelí: Pesca + canoa inicial; Kauri: Recolección + madera rinde más), colores y `coloresAlternos`, `nombresAlternos`, `aspecto` (techo, detalle, emblema: valores que pida UI), 8+ nombres de ciudades, cumbre con `empujaVictoria` y efecto `puntos`. Costos de partida: tronco y propias ~20–40 / 60–80 / 110–150 / 180–240 por era, terreno ~10 % menos, cumbre 300–400 |
| 1 | M (en este orden) | (a) `VERSION_FORMATO = 4`, `inspiraciones: []`, `tecnologiaOrigen`, `nombresAlternos`/`coloresAlternos`, barcos en `unidadesIniciales`; (b) `investigacion.ts` (`ApiInvestigacion` exacta); (c) `investigar` con los 7 pasos y su motivo, cierre paso 3 con `costoInvestigacion`; (d) aparición + inspiración tras la niebla (cada acción y `crearPartida`) con sus eventos; (e) efectos nuevos (`movimiento-terreno`, `defensa-terreno`, `movimiento-extra`, `curacion-extra`, `puntos`); (f) barcos (mover, comprar, atacar, `accionesValidas`; quitar el rechazo "etapa 4"); (g) `sugerirInvestigacion` con la tabla del contrato. Mientras D trabaja, prueba con datos armados a mano |
| 2 | UI (tras M-b y D-d) | Pantalla del árbol al tocar la ciencia (eras en columnas, 3 capas, `infoTecnologia`, motivo al tocar una no investigable, "Quedan N ramas por descubrir"), consejero arriba con los 3 motivos, avisos `tecnologia-aparecida` e `inspiracion`, elegir pueblo al empezar (P4-7), colores/techos/emblema por pueblo y aspecto por era (`eraDeJugador`), barco en el mapa, bandera rediseñada por pueblo. Pendientes de la etapa 3: la tarjeta de ciudad tapa "Siguiente unidad"; los avisos se montan sobre la tarjeta |
| 3 | P (tras 1) | `datos.test.ts`: forma de cada capa y de cada árbol propio (tabla del contrato), sin ciclos, eras de requisitos, únicos, `ArchivoPueblo`, colores alternos, efectos nuevos solo de jugador, quitar los 2 `it.todo`; `mapa.test.ts`: formato 4, `tecnologiaOrigen`, canoa de Avelí en agua (100 semillas), inicios de los 3 pueblos. Nuevas: aparición (niebla ≥ 1, orden, `lugar`, sin eventos en `crearPartida`), inspiración (costo en enteros, permanente, en curso), `investigar` ⇔ `infoTecnologia` ⇔ `accionesValidas` en todas las tecnologías, requisito de recurso, barcos, efectos nuevos, consejero (fórmula escrita aparte, orden, motivos, no mira niebla 0), `investigacion.ts` en imports permitidos de `src/ui` y `src/render`. Simulación: por pueblo, 5 semillas mediano de 1 jugador y 60 turnos con azar de `aleatorio.ts` (fundar si se puede; investigar siempre la más barata del camino a la cumbre; el resto al azar entre `accionesValidas`); debe llegar a la cumbre en las 5; anotar el turno en `docs/balance/` |
| 4 | D (si P falla) | Ajustar costos hasta que la simulación llegue a la cumbre |
| 5 | A | Revisión de contratos y cierre |

**Cierra con:** cada pueblo puede llegar a su cumbre en una partida de 60 turnos (simulación simple
con acciones al azar con semilla, sin IA); `npx tsc --noEmit`, `npm test` y `npm run build` sin errores.
**Probar:** `npm run dev -- --host` → elegir pueblo → tocar el número de ciencia → árbol con el consejero;
explorar hasta ver costa/montaña y ver aparecer ramas; poner una ciudad junto a hierro y ver la inspiración.
**Cerró (21 dic):** 15 de 15 simulaciones llegan a la cumbre (medias Tarqa 50,0 · Avelí 47,4 · Kauri 48,4,
`docs/balance/etapa4-cumbre.md`); `tsc`, 408/408 pruebas y build en verde; contratos revisados (formato 4).
Decisiones de interfaz que siguen como están hasta que Samir diga otra cosa: requisitos marcados al tocar una
ficha (sin líneas), colores fijos de casco/pañuelo/plumas, el árbol se cierra al elegir, techos de Tarqa.

## Etapa 4b — Arte (rama `etapa-4b-arte`) [x]
Guía completa en `docs/biblia-arte.md` (pedida por Samir el 21 dic). Solo toca `src/render`, `src/ui`, `public`.
Aprobado: Playwright 1.65.2 para capturas, modelos CC0 (KayKit, Quaternius) y `npx @gltf-transform/cli`.
- Pase 1 · I: luz y atmósfera (fondo, hemisférica + sol, ACES, niebla), sombras PCF estáticas + manchas
  de sombra, montaña con cima plana, espuma en costa, flora y rocas por terreno con `azarDecorativo`.
- Pase 2 · I: los 14 recursos con figura propia (adiós `G_GEMA`) y fauna ambiental.
- Pase 3 · I: ciudades, edificios, cumbres, barcos y unidades de los 3 pueblos con modelos.
**Cierra con:** 60 fps en el iPad en mediano, `calls < 150`, pruebas y build en verde, capturas revisadas;
merge a `main` solo con el OK de Samir.
**Cerró (21 dic):** Samir lo probó en el iPad: 60 fps en mediano y le gusta; en `main` (322436c) y publicado.
Mediano revelado: 54 llamadas, ~86 mil triángulos. Parámetros de revisión (`?revelar`, `?vista`, `?olas`,
`?sombras`, `?vitrina`, `?demo=ciudad`): ver `docs/contratos.md`, "Parámetros de la dirección".

## Etapa 5 — Rivales y victorias (8–28 mar 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | M | Guerra y paz (declarar, proponer, responder), victorias Dominio, Ciencia (etapas Horizonte en Academias), Puntuación, `progresoVictorias`, "seguir jugando", final al límite |
| 2 | IA (tras 1) | `src/engine/ai/`: puntajes de acciones, 1 personalidad, 2 dificultades, frenar al que va a ganar; `scripts/sim.ts` con CSV |
| 2 | UI ‖ IA | Pantalla de diplomacia al tocar la capital rival, panel de progreso de victorias, resumen corto del turno rival |
| 3 | P | Pruebas de cada victoria y del límite; `npm run sim -- --partidas 500 --mapa mediano` → informe en `docs/balance/` con tasa por pueblo e intervalo de confianza |
| 4 | D | Ajustes de balance según el informe (una ronda; una segunda en la etapa 6 si hace falta) |

**Pendientes que vienen de las etapas 4 y 4b:**
- P (tras IA): volver a medir el turno de la cumbre **con rivales** y con un jugador que también investiga el
  tronco (la simulación de la etapa 4 solo investigaba el camino); si se sale de 40–60, D ajusta costos.
- P: prueba de rendimiento con **60+ unidades** a la vista en mediano (triángulos y llamadas; meta
  `calls < 150`, estimado ~120 mil triángulos). UI corrige si se pasa.
- UI ‖ I: el JS principal pesa **805 KB**, sobre el aviso de 800 KB (`chunkSizeWarningLimit`): partir en
  trozos (p. ej. vitrina y elegir pueblo con import dinámico) en vez de subir el límite.
- I: en `vite.config.ts`, `optimizeDeps.include` nombra `three/examples/jsm/...` y el código importa
  `three/addons/...`; confirmar en dev que ya no sale el 504 en la primera carga.
- A (propuesta de datos-pueblos, espera OK): que una unidad única pueda pedir la `tecnologiaOrigen` de su
  pueblo (la canoa volvería a reemplazar a la barca con Pesca).

**Cierra con:** 500 partidas sin errores, todas terminan; ningún pueblo fuera de ~1/3 ± 10 puntos.
**Probar:** partida pequeña completa contra 2 rivales en Safari; en PowerShell `npm run sim -- --partidas 20 --mapa pequeno`.

## Etapa 6 — Pulir y crónica (29 mar – 11 abr 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | UI ‖ M | UI: crónica con gráficas turno a turno (población, ciencia, oro, territorio, fuerza militar), pantalla de victoria, guardado automático en el navegador cada turno, pendientes de la etapa 2. M: hitos de crónica, carga de partidas guardadas con `versionFormato` |
| 2 | D ‖ P | Ajuste fino de límites y costos para que la partida mediana dure ~1 h; segunda ronda de simulaciones |
| 3 | Samir | Partida completa de prueba en el iPad (mediano) |

**Cierra con:** todas las pruebas verdes, build publicado en Render, una partida mediana jugada de
principio a fin en el iPad, reanudada al menos una vez desde el guardado.
**Probar:** abrir desde el ícono de la pantalla de inicio, jugar, cerrar Safari, volver y seguir.

**Etapa 7 (nota):** 12–25 abr 2027, app del iPad con xtool desde WSL (Swift mínimo con el juego web
adentro). Es la única etapa que usa WSL; se instala recién entonces. Se planea en detalle al
cerrar la etapa 6; si el USB desde WSL falla, generar el `.ipa` e instalarlo desde Windows,
y mientras tanto sigue sirviendo la versión de la pantalla de inicio.

---

## Decisiones tomadas (21 dic)

| Tema | Decisión |
| --- | --- |
| Tamaños de mapa | **Pequeño y mediano**; grande queda para después (`TamanoMapa` es ampliable) |
| Estabilidad de ciudades | **Fuera del MVP**. El freno a expandirse es el costo de colonos y el de cultura por radio |
| Árbol propio | 12 por pueblo (3 por era + cumbre); la prueba de forma acepta 3 o 4 por era |
| Proyecto Horizonte | **3 etapas en mediano, 2 en pequeño** (en `reglasPorTamano`; se ajusta con simulaciones) |
| Node | Node LTS en **Windows** (PowerShell), sin WSL. WSL solo para la etapa 7 |
| Dónde vive el repo | `C:\dev\albor`, fuera de OneDrive, con `.gitattributes` `eol=lf` |
| 4 rivales en mediano | **Se repiten pueblos** con nombre y color propios ("Tarqa del Norte") |
| Hosting | **Render, Static Site** `albor` (https://albor-lkgj.onrender.com), repo privado de GitHub, auto-deploy en push a `main`, `NODE_VERSION=24` |
| Montaña | **Transitable** (21 dic): cuesta 3 de movimiento, +50 % defensa, +2 de vista. Pantano: 3 de movimiento, −10 % defensa. Números de generación del mapa aprobados como los dejó datos-pueblos |
| Ríos | **+1 de comida** a la casilla por donde pasa (21 dic). Entra en la etapa 3 con `rendimientoCasilla` del motor; el número va en los datos (reglas), no escrito en el código |
| Reglas de la etapa 3 | Samir (21 dic) aceptó P-1…P-15 (`docs/contratos.md`, "Turnos y ciudades"): casillas trabajadas solas, sin consumo de comida, 1 unidad por casilla, unidad comprada sin mover, sin mantenimiento, heridas hasta −50 %, curación 10/20, a distancia no captura, cuerpo a cuerpo avanza y captura, 1 compra por ciudad y turno, cambiar investigación no pierde ciencia, siempre un paso más, atacar gasta el movimiento, colono + guerrero al inicio. Cambios: **se funda también en montaña**; **colono y explorador atacan** con fuerza baja. Ingresos al cerrar el turno de cada jugador; P-11 (sumar con una unidad al lado) la eligió el integrador |
| Capital original | Cuenta la ciudad fundada, sumada o de un asentamiento vencido; una ciudad capturada a otro jugador **nunca** (integrador, 21 dic) |
| Pueblos repetidos | `coloresAlternos` y `nombresAlternos` en cada pueblo ("Tarqa del Norte"); si faltan, el motor varía el color y usa "Tarqa II" |
| Niebla | **Azul pizarra oscuro** (`?niebla=1`, por defecto), elegida por Samir el 21 dic; las variantes 2 y 3 quedan solo para comparar. Bandera simple por ahora: se rediseña en la etapa 4 con los pueblos |
| Etapa 4 (P4-1…P4-8) | Samir aceptó todas las propuestas (21 dic): inspiración por tener el recurso en territorio, permanente; recurso estratégico solo en unidades y ramas de terreno; cumbre = efecto fuerte + 50 puntos; barcos solo por agua, Avelí con canoa; eras sin bloqueo; ramas ocultas no se muestran ("Quedan N"); elegir pueblo con 3 tarjetas; doctrinas después del MVP |
| Tocar una unidad propia | **Un toque solo la selecciona** y marca sus movimientos; el **segundo toque** abre la tarjeta (pedido de Samir, 21 dic: la tarjeta tapaba casillas vecinas) |
| Fauna de Quaternius | Modelos bajo **QAL v1.0** aceptados por Samir (21 dic), además de los CC0 (KayKit, Quaternius) |
| Inspiración de estilo | `CLAUDE.md` permite inspirarse en **principios de estilo** (diorama low-poly, claridad tipo ajedrez, jerarquía de color); sigue prohibido copiar nombres, pueblos, unidades, íconos, modelos o el aspecto concreto de otro juego |

## Riesgos abiertos

| # | Tema | Propuesta |
| --- | --- | --- |
| c | La etapa 2 cae en las semanas fuertes de la tienda (11–31 ene) | Etapa 2 **liviana** (solo mapa, cámara y tarjeta); lo bonito pasa a la etapa 6. Si la semana del 25 ene sigue cargada, la etapa 3 empieza con poco |
| j | Correr TypeScript en Node (consola y `npm run sim`) | Usar Node LTS que ya quita los tipos solo (`node scripts/sim.ts`, sin dependencia nueva; exige imports con `.ts` y TS sin `enum`/`namespace`). Si da problemas, pedir permiso para `tsx` |
| k | Personalidad única del MVP | Se llama `equilibrada`; las 6 del diseño entran después |

Decisiones del contrato que conviene revisar: ver `docs/contratos.md` → "Decisiones a revisar".
