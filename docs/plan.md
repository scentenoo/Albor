# Plan de la versión web de Albor (MVP)

Mantiene: **arquitecto** (con OK del integrador). Fuente: `docs/diseno.md`. Última revisión: 2026-12-22 (cierre técnico de la etapa 6: revisión de contratos sin violaciones; lista "Para Samir").

## Para Samir (dudas y pruebas pendientes de las etapas 4c–6)
1. **Probar en el iPad** las etapas 4c, 4d, 5 y 6 (cada una tiene su "Probar en el iPad" abajo). La 6 cierra con una
   **partida mediana completa, reanudada al menos una vez** desde "Seguir partida", y mirar la crónica final.
2. ~~Dominio sale 0 de 1000~~ **Decidido por Samir (22 dic): la ciudad sí se sigue curando** (no se aplica (c) ni (d)).
   Dominio queda como victoria rara (a), salvo que Samir pida luego la (b).
3. **fps con ejército** (etapa 5, duda 2): abrir `?pueblo=aveli&tamano=mediano&semilla=7&vitrina=ejercito&fps=max`,
   arrastrar y pellizcar, anotar los fps (si baja de ~50 se rehornean personajes).
4. **Pequeño se decide pronto:** cuando gana Puntuación, el líder ya no suelta el 1.º lugar desde ~t20 de 40, y
   Puntuación gana el 69,2 % (justo bajo la meta de 70 %). ¿Se acepta o se cambia algo del diseño?
5. **Cumbre en pequeño** llega < 10 % de las veces: se dejó así (sin `factorCostoTecnologias` por tamaño). ¿La quieres ver en pequeño?
6. **Nombre** de "Caminos de Piedra" (da caminos de tierra): ¿se cambia, p. ej. "Senderos Apisonados"? (4d)
7. **Era del aspecto** (`eraDeJugador`): hoy basta una tecnología de la era; ¿pedir más (p. ej. 2)? (4c/4d)
8. **Revisar lo decidido en piloto automático:** `docs/contratos.md` → "Decisiones a revisar" 11–14 (caminos por
   niveles; (A) e (I) de las etapas 5 y 6) y las decisiones (I) de la fila 4 de la etapa 6 (abajo).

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
| [ ] | 4c. Caminos, puertos y árbol de figuras | (adelantada, 22 dic – 4 ene) | Caminos con oro, puertos, asentamientos tomados al entrar, árbol radial y compra con figuras. **Lista, pendiente de prueba de Samir en el iPad** |
| [ ] | 4d. Mapa vivo | (adelantada, 22 dic) | Mejoras que transforman la casilla, caminos por niveles (tierra, piedra, tren), modelos KayKit Forest y Resource Bits. **Lista, pendiente de prueba de Samir en el iPad** |
| [ ] | 5. Rivales y victorias | (adelantada, 22 dic) | IA, guerra y paz, 3 victorias, simulador CSV. **Lista, pendiente de prueba de Samir en el iPad** |
| [ ] | 6. Pulir y crónica | (adelantada, 22 dic) | Crónica con gráficas, guardado, partida completa en el iPad. **Lista, pendiente de prueba de Samir en el iPad (partida mediana completa reanudada)** |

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

## Etapa 4c — Caminos, puertos y árbol de figuras (adelantada, 22 dic – 4 ene) [ ] lista, pendiente de prueba de Samir en el iPad

Pedida por Samir el 21 dic. Contrato **formato 5**: sección "Caminos, puertos y asentamientos" de
`docs/contratos.md` y `ApiCaminos` en `types.ts`. Hasta que M, D, UI y P terminen, `npx tsc --noEmit` falla
(~100 errores esperados: campos nuevos y lo quitado de asentamientos). La IA no cambia (etapa 5).

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | D ‖ M | **D:** `reglas.json` (+ `caminos` {tecnologia, costoOro 5, oroPorCiudadConectada 1}, + `movimiento.extraRio` 1; − `costoSumarAsentamiento`, `distanciaSumarAsentamiento`, `vidaAsentamiento`, `curacion.asentamiento`, `combate.fuerzaAsentamiento`); `puerto` (`puerto: true`, Pesca, 35 de oro, +1 comida +1 oro); `pesca` desbloquea el puerto; `cascos-y-velas` sin puerto y con costa +1 oro; descripciones (Caminos de Piedra, Cascos y Velas, Avelí); `index.ts` compila con las reglas nuevas. **M (en este orden):** (a) `VERSION_FORMATO = 5`, `camino: false` en el generador, sin `vida` en asentamientos, `conectada: false` al crear ciudades; (b) `caminos.ts` (`ApiCaminos` exacta); (c) búsqueda en medios puntos (camino = mitad, río +1, puente) en `mover.ts`; (d) tomar asentamiento al entrar (destino, no de paso; movimiento a 0) y quitar `sumar-asentamiento`, el combate contra asentamientos y su curación; (e) `construir-camino` con sus 7 rechazos; (f) puerto: agua para comprarlo, barcos solo con puerto; (g) `conectada` tras cada acción con sus eventos, y +oro en `rendimientoCiudad`; (h) `accionesValidas` |
| 2 | UI (tras M-b) | Caminos que se unen entre casillas vecinas y puentes (InstancedMesh, solo niebla 2); tarjeta de casilla con "Construir camino" y motivo; tarjeta de ciudad con conexión y puerto; avisos de conexión y de asentamiento tomado; tarjeta de asentamiento sin botones ("Entra con cualquier unidad"); quitar lo de `sumar-asentamiento` (`contenidos.ts`, `juego.ts`, `demoMitad.ts`) y arreglar la vitrina (`camino`, `conectada`) |
| 2 | UI ‖ M | **Árbol radial con íconos:** El Fogón Común en el centro; un **anillo por era** (aldeas, caminos, velas, engranajes hacia afuera); cada tecnología es una **figura redonda con ícono** hecho con código (forma por capa: tronco, propia con el emblema y color del pueblo, terreno con el color del bioma); **ramas** = líneas de cada requisito a su tecnología (esto cambia la decisión "sin líneas" de la etapa 4, pedido de Samir); el tronco reparte sectores por su primer requisito después del Fogón y las propias/terreno caen junto a su requisito. Arrastrar = mover, pellizcar = zoom, tocar = ficha con costo, motivo e "Investigar"; consejero y "Quedan N ramas" se quedan. Disposición determinista (mismo árbol → mismas posiciones). **Comprar como cuadrícula de figuras:** en la tarjeta de ciudad, unidades y edificios como fichas grandes con figura (silueta por clase o edificio), nombre corto y precio; las no comprables en gris y al tocarlas su motivo; tocar una comprable abre su detalle con "Comprar". Estilo propio de Albor (paleta, formas y emblemas de nuestros pueblos), sin copiar el aspecto de otro juego |
| 3 | P (tras 1) | `datos.test.ts` (esquema de `reglas`, `puerto?`, puerto con Pesca, `desbloquea` ⇔ `requiere`); `mapa.test.ts` (formato 5, `camino` false, asentamientos sin `vida`); nuevas: `construir-camino` (cada rechazo, oro, sin compra, en montaña y río), medios puntos (mitad por camino, medio punto perdido, puente, río +1, barcos igual), tomar asentamiento (cualquier clase de tierra, no de paso, barco no, capital, territorio, vida completa, evento), atacar asentamiento rechazado, conexión (BFS, salto por puerto, capital perdida → menor id, eventos solo al cambiar, captura sin evento, +1 oro en la tarjeta = lo cobrado), barcos sin puerto rechazados (canoa inicial sí), `caminos.ts` en imports permitidos de `src/ui` y `src/render`; `accionesValidas` ⇔ `aplicarAccion` con las acciones nuevas. Ajustar `tests/utiles/azar.ts`: quitar `sumar-asentamiento` de `PESOS` y dar a `construir-camino` un peso bajo (p. ej. 0,05 por casilla, para que no gaste todo el oro en caminos). Repetir la simulación de cumbre (15 partidas) y anotar en `docs/balance/` |
| 4 | D (si P falla) | Si alguna simulación no llega o la media queda bajo 40 turnos (tomar asentamientos gratis acelera), ajustar costos de tecnologías del camino a la cumbre o `poblacionAsentamiento` |
| 5 | A | Revisión de contratos y cierre |

**Ritmo de la cumbre (lo que puede cambiar):** tomar asentamientos sin pagar 60 de cultura / 100 de oro da
ciudades antes → más ciencia → cumbre algo antes (hoy 47–50 de media). El río +1 frena un poco el movimiento;
el puerto más barato y temprano casi no pesa (da +1 oro +1 comida). Los caminos cuestan oro que no va a
edificios: por eso el peso bajo en la simulación. Meta: 15/15 en 60 turnos y media en 40–60.

**Cierra con:** `npx tsc --noEmit`, `npm test` y `npm run build` en verde; simulación de cumbre 15/15; en el iPad,
árbol radial y cuadrícula de compra a 60 fps y manejables con los dedos.
**Probar en el iPad:** `npm run dev -- --host` → investigar Caminos de Piedra → tocar una casilla propia →
"Construir camino"; unir dos ciudades y ver el aviso y el +1 de oro; mover un guerrero por el camino (llega el
doble de lejos) y cruzar un río con y sin puente; entrar con un explorador a un asentamiento libre; con Avelí,
comprar un puerto y luego una barca; tocar la ciencia → árbol radial (arrastrar, pellizcar, tocar).

**Estado (21 dic, cierre técnico):** todo hecho y publicado en `main` (db54e69): `npx tsc --noEmit` 0 errores,
`npm test` 454/454, `npm run build` bien, cumbre 15/15. Revisión del arquitecto: `src/ui` y `src/render` solo leen el
estado (importan `caminos.ts`, `investigacion.ts`, `hex.ts`, `rendimiento.ts` y tipos; `miniaturas.ts` usa el renderer
del mapa y solo lee definiciones; `?demo=mitad` manda acciones legales por `enviar`; `?vitrina=caminos` cambia solo su
copia). Contratos al día: inicio con agua (paso 6), conexión solo en el mundo de la capital, textos reales de la UI,
parámetros `?fps=1|max`, `?demo=mitad`, `?vista=lejos`, `?vitrina=caminos`. **Falta:** que Samir lo pruebe en el
iPad; entonces se marca [x].
**Balance (decisión del integrador, 21 dic):** cumbre con media 44,9; Avelí 40,8 y Kauri 41,6, y 2 de 15 partidas bajo
40 (turnos 36 y 38). **No se toca** ahora: la simulación es de un jugador solo que investiga el camino a la cumbre; se
vuelve a medir con rivales en la etapa 5 (ya está en sus pendientes) y D ajusta entonces si se sale de 40–60.

## Etapa 4d — Mapa vivo: mejoras, caminos por niveles y modelos nuevos [ ] lista, pendiente de prueba de Samir en el iPad

Pedidos de Samir del 21–22 dic, **para hacer justo después de cerrar la 4c**. Contrato: `docs/contratos.md`, "Caminos
por niveles" (formato 5 sin cambio: no hay campo nuevo en el estado). Hasta que M y D terminen, `npx tsc --noEmit` falla
en `src/data/index.ts` (falta `caminos.niveles`) y en `src/engine/caminos.ts` (falta `nivelCamino`): esperado.

**Decidido por el integrador en piloto automático (21 dic), Samir lo revisa:**
- Piedra con **Gremios de Oficio** (velas) y tren con **Ruedas Dentadas** (engranajes), del tronco y en cadena.
- El nivel lo pone el **dueño de la casilla** (sus tecnologías); casilla sin dueño = tierra; un tramo usa el menor nivel
  de sus dos casillas. Cualquier unidad usa el nivel de la casilla.
- Movimiento en **12 avos de punto**: tierra la mitad (6 × costo del terreno), piedra un tercio (4 ×), tren **un cuarto de
  punto fijo** sin importar el terreno: 8 casillas por turno con 2 de movimiento (la mayoría), 12 con 3, 16 con 4.
- "Caminos de Piedra" da caminos de **tierra**: ¿cambiarle el nombre? (pendiente de Samir).

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | A | [x] Contrato de caminos por niveles (`NivelCamino`, `CostoPasoCamino`, `DefNivelCamino`, `reglas.caminos.niveles`, `ApiCaminos.nivelCamino`) y notas de cierre de la 4c |
| 2 | D | **D1** `reglas.json`: `caminos.niveles` exacto del contrato ("Mínimo de datos desde la etapa 4d"). **D2** `src/data/index.ts`: revisar `niveles` con una función (uniones de texto; mensajes en español) en vez de `satisfies`. **D3** descripciones: Caminos de Piedra (caminos de tierra), Gremios de Oficio (calzadas de piedra, más rápidas), Ruedas Dentadas (vías de tren: hasta 8 casillas por turno) |
| 2 | M (tras D1) | **M1** `caminos.ts`: `nivelCamino` exacta (3 pasos del contrato; satisfies `ApiCaminos`) y, si conviene, un `mapaDeNiveles(estado, mundo)` interno por índice como `mapaDeCaminos`. **M2** `acciones/mover.ts`: búsqueda en 12 avos (inicio 12 × mov., camino = costo del menor nivel del tramo, fuera de camino 12 × (c + río), `floor(/12)` al terminar); barcos igual. **M3** comentarios de `mover.ts` al día. Sin cambio en `VERSION_FORMATO` |
| 3 | UI ‖ M | **UI1 Mejoras que transforman la casilla** (hoy solo una cerca o nada): granja = surcos con trigo y granero; pastizal = corral con animales y bebedero; plantación = filas de arbustos o frutales; barcas de pesca = muelle con barca, redes y boyas; aserradero = tocones, troncos apilados, cabaña con sierra y bosque más ralo; cantera = pared de roca tallada con bloques; mina = entrada con vigas, rieles y vagoneta. La flora de la casilla se reemplaza por la mejora. **UI2 Caminos por nivel** (tras M1): tierra = huella de tierra, piedra = adoquines, tren = rieles con durmientes; tramo con el menor nivel; puentes por nivel; tarjeta "Camino de tierra / Calzada de piedra / Vía de tren"; aviso opcional "Tus caminos ahora son de piedra". **UI3 Modelos nuevos** (CC0, en `descargas/`, .zip): KayKit Forest Nature (árboles, arbustos, rocas, flores) para la flora, y Resource Bits (pepitas y lingotes de hierro/oro/cobre, tela, troncos, piedra) para los 14 recursos; descomprimir en una carpeta nueva y vacía, hornear con `scripts/arte/`, anotar en `public/assets/LICENCIAS.md`. **Meta:** ≤ ~60 mil triángulos en vista típica, 60 fps en mediano |
| 4 | P | **P1** `caminos.test.ts`: `nivelCamino` (sin camino → null, sin dueño → tierra, cada tecnología, cambio de dueño baja el nivel, centro de ciudad). **P2** movimiento en 12 avos: mitad/tercio/cuarto, tramo con el menor nivel, tren en montaña = pradera, lo suelto se pierde, río y puente, barcos igual; el oráculo `alcanceEsperado` de `tests/utiles/revisar.ts` pasa a 12 avos (con solo tierra, igual que la 4c). **P3** `datos.test.ts`: reglas de `niveles` del contrato. **P4** simulación de cumbre (15) y anotar en `docs/balance/`. **P5** medir triángulos y llamadas con mejoras en muchas casillas (`?demo=mitad`, `?vista=lejos`) |
| 5 | A | Revisión de contratos y cierre; I sube a Render |

**Cierra con:** `npx tsc --noEmit`, `npm test` y `npm run build` en verde; cumbre 15/15; ≤ ~60 mil triángulos en vista
típica y 60 fps en el iPad.
**Probar en el iPad:** `npm run dev -- --host` → con `?demo=mitad` mirar granjas, minas y muelles; investigar Gremios de
Oficio y ver los caminos pasar a adoquines (un guerrero llega a 6 casillas); con Ruedas Dentadas, rieles y 8 casillas.

**Estado (22 dic, cierre técnico):** todo hecho y publicado en `main` (27081d8): `npx tsc --noEmit` 0 errores, `npm test`
481/481 (repetido por el arquitecto: sale con 0), `npm run build` bien. Revisión del arquitecto: `src/ui` y `src/render`
importan solo `caminos.ts`, `investigacion.ts`, `hex.ts`, `rendimiento.ts` y tipos (más `motor.ts` en `src/ui/partida.ts`,
permitido); `investigacionPerezosa.ts` solo carga la pantalla con import dinámico (no toca el estado); `caminos3d.ts` usa
`nivelCamino` y el menor nivel por tramo como dice el contrato; `?vitrina=niveles|mejoras` cambian solo su copia
(documentado, incluido que `mejoras` cambia el `terreno` de la copia). Contratos al día: puentes de madera/piedra/hierro,
"dueño eliminado" de `nivelCamino`, orden fijo de niveles del render. **Una falla (UI, chica):** `mapa3d.ts` dibuja la
escena de la mejora y la cerca también con **niebla 1** (y oculta el recurso que la escena integra), lo que delata mejoras
que el jugador no ve; el contrato de la etapa 2 dice que la mejora no es "lo recordado". Va como tarea UI0 de la etapa 5.
**Falta:** que Samir la pruebe en el iPad; entonces se marca [x].

**Otros pendientes sueltos (no olvidar):**
- `eraDeJugador` ("Engranajes" con pocas tecnologías en Kauri): P lo revisó, **cumple el contrato** (era = la más alta
  conocida; las eras no bloquean, P4-5). Si Samir quiere que la era del aspecto pida más (p. ej. 2 tecnologías de esa
  era), es un cambio de contrato pequeño: preguntarle al probar la 4c.
- ~~Comentario inexacto en `src/ui/vitrina.ts`~~: corregido en la 4d.
- I: los agentes deben correr pruebas con `npm test` (nunca `npx vitest`) y no usar `python -` con stdin
  (se cuelga; el 21 dic quedó uno colgado 2 horas, y el 22 dic el arquitecto lo repitió por error y lo detuvo
  enseguida). Recordárselo en cada encargo.
- ~~Commit de cierre de las etapas 4 y 4b sin subir~~: subido con la 4c (db54e69).

## Etapa 5 — Rivales y victorias (adelantada, 22 dic; planeada 8–28 mar 2027) [ ] lista, pendiente de prueba de Samir en el iPad

Contrato **formato 6**: `docs/contratos.md` → "Rivales y victorias" y `types.ts` (`ApiIA`, `ApiDiplomacia`, `ApiVictorias`,
`ApiEventos`, `DefPersonalidad`). Samir aceptó P5-1…P5-13 sin cambios; lo que faltaba lo decidió el arquitecto en piloto
automático (marcado **(A)** en el contrato, "Decisiones a revisar" 12): **Samir lo revisa**. Hasta que M y D terminen,
`npx tsc --noEmit` falla (22 errores esperados: `partida.ts`, `acciones/index.ts`, `src/data/index.ts`, `ui/partida.ts`,
`ui/textos.ts`, `scripts/mapa.ts` y pruebas con la config vieja).

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | A | [x] Formato 6 (`types.ts` y "Rivales y victorias") y cierre técnico de la 4d |
| 2 | D ‖ M | [x] **D1** `reglas.json`: `diplomacia { 5, 1, 3 }`, `victorias { umbralCerca: 0.75 }`, `ia` (Fácil 0.35/no/no, Normal 0.1/sí/no, Difícil 0/sí/sí), `horizonte.nombre/descripcion/etapas` (3 etapas con nombre propio: observatorio, faro de señales, nave al alba), `rivalesMinimo` 1 y 2. **D2** `personalidades.json` nuevo: guerrera, constructora y exploradora con los 13 pesos (guerrera: atacar, comprar-militar, frenar-lider altos; constructora: edificios, horizonte, caminos, mejoras; exploradora: explorar, tomar-asentamiento, fundar, puerto), `guerra` (ventaja 1.3 / 1.6 / 1.5; paz tras 14 / 8 / 10 turnos), `reservaOro`, `emblema` y 7 frases cada una, con nombres finales propios. **D3** `lider { nombre, titulo }` en Tarqa, Avelí y Kauri. **D4** `index.ts`: junta `personalidades` y las revisa con una función (13 factores, 3 ids) |
| 2 | M (en este orden) | [x] **M1** `VERSION_FORMATO = 6`; `crearPartida`: `ConfigJugador.personalidad` (humano null, rival sorteado aparte), `'normal'`, `conocidos`/`cercaDeGanar` vacíos y llenado inicial de conocidos sin eventos, avisos `null`; arreglar `scripts/mapa.ts` (`personalidad: null`). **M2** `diplomacia.ts` (`ApiDiplomacia`; mover `enGuerra` de `comun.ts`) y las 4 acciones con sus rechazos en orden; motivo de atacar sin guerra; paso 0 (rechazo automático) y 5(a) (fin de tregua y de avisos) del cierre. **M3** conocidos tras la niebla con `jugador-conocido`. **M4** `victorias.ts` (`ApiVictorias`): Dominio, Ciencia, cerca de ganar (cuentas enteras), medallas, fin si caen todos los humanos; `comprar-etapa-horizonte` con sus 6 rechazos; `Motor.progresoVictorias` llama a la de aquí. **M5** `eventos.ts` (`eventoVisiblePara`). **M6** `accionesValidas` con diplomacia y etapas, en el orden del contrato |
| 3 | IA (tras M2 y D2) | [x] **IA1** `src/engine/ai/index.ts` con `ApiIA` exacta (`decidirTurno`, `jugarTurno`; `satisfies`/prueba de forma). **IA2** puntaje por factor × pesos de la personalidad, candidatos recortados (≈ 12 destinos por unidad), errores con el generador local (`probError`), sin `Math.random`/`Date.now`, sin niebla 0. **IA3** las 3 personalidades y 3 dificultades; frenar y coordinar contra el líder `cerca`; aviso de guerra un turno antes, declarar después o dejar vencer; responder y proponer paz con la regla P5-7. **IA4** economía: investigar con `sugerirInvestigacion` + pesos, especializar, comprar, **asentamientos tomados entrando** (nunca atacar), **caminos** solo para conectar ciudades a la capital (y la guerrera hacia el frente), tope 2 por turno, sin bajar de `reservaOro`, usar piedra/tren al medir distancias, **puerto** en ciudades con agua si quiere barcos o así se conecta, **mejoras** primero en recursos trabajados, etapas del Horizonte. **IA5** `scripts/sim.ts` con los argumentos, el CSV de columnas exactas y el resumen con IC de Wilson del contrato |
| 3 | UI ‖ IA (tras M1, M5) | [x] **UI0** (de la 4d) escena y cerca de mejoras solo con niebla 2 (`mapa3d.ts`). **UI1** al empezar, tras elegir pueblo: número de rivales (de `rivalesMinimo` a `rivales`), dificultad Fácil/Normal/Difícil (por defecto Normal), pueblos de los rivales sorteados sin `Math.random` (con la semilla) y personalidad `null`. **UI2** diplomacia al tocar la **capital** rival (solo conocidos): líder, emblema y frase de su personalidad, estado (paz / guerra / tregua con turnos), botones Declarar guerra / Proponer paz desde `accionesValidas` y motivo si no se puede; propuesta de la IA como aviso con Aceptar/Rechazar. **UI3** panel de victorias al tocar los puntos arriba: barra por vía y pueblo, "?" para no conocidos, marca de "cerca". **UI4** turno rival: `decidirTurno` por rival y aplicar acción a acción; animar solo las visibles (`eventoVisiblePara`, ≈ 0,3 s cada una) con botón **"Saltar"**; al final un **resumen de 3 líneas** (los 3 eventos visibles más importantes: guerra/paz, ciudad perdida o capturada, victoria/cerca de ganar, cumbre, ciudad fundada). Sin trabar la pantalla entre rivales (un cuadro entre cada uno). **UI5** avisos públicos (guerra o paz, ciudad tuya perdida, cumbre terminada, "X está cerca de ganar") uno a la vez; aviso grande de victoria con "Ver final" / "Seguir jugando"; tarjeta de Academia con la etapa siguiente del Horizonte y "Comprar etapa" |
| 4 | P (tras M e IA) | [x] **P1** diplomacia: cada rechazo de las 4 acciones, aviso exigido a la IA y no al humano, tregua de 5 turnos y su fin, aviso que vence, rechazo automático, atacar en paz y tregua rechazado, conocer (evento a los dos). **P2** cada victoria: Dominio (con 2 y con 3 jugadores, rival sin capital, recaptura), Ciencia (etapas, perder la Academia, 6 rechazos de la etapa), Puntuación y medallas tras `'ganada'`, `seguirTrasVictoria: false`, humanos eliminados, límite. **P3** cerca de ganar (una vez por vía, umbral exacto en enteros) y `eventoVisiblePara`. **P4** IA: determinismo (mismo estado → mismas acciones, y tras `JSON.parse(JSON.stringify)`), todas las acciones `ok`, no mira niebla 0 (cambiar casillas con niebla 0 no cambia sus acciones), sin `Math.random` (prueba de imports/texto), cronómetro < 0,5 s por rival en mediano. **P5** `npm run sim -- --partidas 500 --mapa pequeno` y `--mapa mediano` → CSV y resúmenes en `docs/balance/`, con el criterio de P5-13. **P6** cumbre medida con rivales (columna `cumbre_turno_*`; 40–60). **P7** rendimiento con 60+ unidades a la vista en mediano (`calls < 150`). **P8** `accionesValidas` ⇔ `aplicarAccion` con las acciones nuevas; `tests/utiles/azar.ts` con pesos bajos para diplomacia |
| 5 | D (si P falla) | [x] (Avelí en mediano: Puertos Libres y El Gran Faro +10 % → +5 % de oro) Una ronda de ajuste con el informe (pesos de personalidad, costos del Horizonte o de tecnologías); se repite el sim |
| 6 | A | [x] Revisión de contratos y cierre; I sube a Render |

**Decisiones (I) del integrador en piloto automático (22 dic; Samir las revisa; `contratos.md`, decisión a revisar 13):**
- (I) No se avisa la guerra a quien ya te avisó; quien avisa o propone ve lo suyo; si cae el último humano con una
  captura que da Dominio, gana el que capturó.
- (I) "Cerca de ganar" por Ciencia = te falta a lo sumo una etapa (`etapas ≥ max(1, meta − 1)`), sin el 0,75.
  **M** ajusta `progresoCiencia` (`src/engine/victorias.ts`); **IA** puede quitar `faltaUna` de `calcularLideres`
  (`src/engine/ai/plan.ts`); **P** lo prueba (1 de 2 en pequeño y 2 de 3 en mediano ya es "cerca").
- (I) Si una acción de la IA termina la partida, `decidirTurno` acaba ahí, sin `terminar-turno` (ya lo hace la IA).
- (I) El simulador nombra sus archivos `sim-{mapa}-{N}` (Difícil) o `sim-{mapa}-{N}-{dificultad}` (otra), CSV y resumen
  (ya lo hace `scripts/sim.ts`).
- Parámetros `?rivales`, `?dificultad`, `?panel` documentados en "Parámetros de la dirección".
- (I) Costo de oro del Horizonte por tamaño: `reglasPorTamano[tamano].costoOroPorEtapaHorizonte?` (opcional; si está,
  reemplaza entera a `reglas.horizonte.costoOroPorEtapa`). Solo datos, sin subir formato. **M** lo lee en
  `validarComprarEtapa`/`ejecutarComprarEtapa` (`victorias.ts`); **D** pone las listas y su validación (`src/data`) y
  deja la general en orden; **IA** en `calcularReserva` (`ai/puntaje.ts`); **UI** en `ui/contenidos.ts` y
  `ui/progreso.ts`; **P** prueba que cada tamaño cobra su lista.

**Duda de diseño para Samir 1 (no se tocó):** la victoria por **Dominio** sale 0 % en las simulaciones aun con la IA
"campaña" (la guerrera ya captura ciudades, pero no todas las capitales antes del límite: en pequeño la guerra empieza
hacia el turno 20–28 de 40, la ciudad se cura 20 por turno y los defensores se amontonan; en mediano hacen falta 5
capitales). Opciones: (a) dejarlo así (Dominio = victoria rara y épica); (b) Dominio = tener todas las capitales de los
rivales **vivos** + ≥ la mitad de las ciudades del mapa; (c) una ciudad atacada este turno no se cura; (d) b + c.
Recomendación del integrador: **(c)**, es la más simple y no cambia qué significa ganar.
**Respuesta de Samir (22 dic):** la ciudad sí se puede curar → se queda la regla actual; Dominio = victoria rara (a).

**Duda para Samir 2 — P7 (rendimiento con ejército):** `?vitrina=ejercito` (76 unidades en mediano) da 93–98 llamadas (meta < 150, cumple)
y ~90–94 mil triángulos (presupuesto de vista típica 60 mil; el terreno de esa zona ya da 52–64 mil). (I) No se toca hasta
medir fps en el iPad: si baja de ~50 fps, primero rehornear personajes a ~400 triángulos; si no basta, `BatchedMesh`
con recorte por unidad. **Samir:** abrir `?pueblo=aveli&tamano=mediano&semilla=7&vitrina=ejercito&fps=max`, arrastrar y
pellizcar y anotar los fps.

**Pendientes que vienen de las etapas 4, 4b y 4d:**
- ~~P (tras IA): cumbre **con rivales** (P6)~~: hecho. Mediano: llega el 96–99,6 %, mediana turno 43–44, 94,8 % dentro de
  40–60 (5,2 % antes del 40). Pequeño: casi nadie llega (límite 40). No se ajusta ahora (ver etapa 6).
- ~~P: rendimiento con **60+ unidades** (P7)~~: medido; llamadas cumplen, triángulos y fps quedan en la duda 2.
- ~~UI ‖ I: el JS principal pesa 805 KB~~: la 4d partió en trozos (pantallas perezosas y three.js en su propio archivo);
  la pantalla de diplomacia y el panel de victorias nuevos también se cargan perezosos.
- I: confirmar en dev que no sale el 504 en la primera carga (`optimizeDeps.include` con `three/addons/...`).
- Propuesta de unidad única que pida la `tecnologiaOrigen`: **rechazada** en la etapa 4.

**Cierra con:** `npx tsc --noEmit`, `npm test` y `npm run build` en verde; 500 + 500 partidas sin errores y todas terminan;
cada pueblo dentro del criterio de P5-13 (IC de Wilson entero en 1/J ± 10 puntos); IA < 0,5 s por rival en mediano.
**Probar en el iPad:** `npm run dev -- --host` → partida pequeña con 2 rivales en Normal: ver el turno rival animado (y
"Saltar"), tocar la capital de un rival conocido → declarar guerra, pelear, proponer paz; abrir el panel de victorias;
jugar hasta el final. En PowerShell: `npm run sim -- --partidas 20 --mapa pequeno` y mirar `docs/balance/`.

**Estado (22 dic, cierre técnico):** `npx tsc --noEmit` 0 errores y `npm test` 23 archivos, 595/595 (repetidos por el
arquitecto); `npm run build` bien (interfaz-arte). Contra el "Cierra con" (`docs/balance/etapa5-cierre.md`): 500 + 500
partidas con 0 errores y todas terminan; los 3 pueblos dentro de P5-13 en los dos tamaños (pequeño 32,6 / 37,4 / 30,0 %,
mediano Avelí 25,5 [22,6, 28,6], Kauri 15,2 [13,0, 17,8], Tarqa 19,5 [16,9, 22,3]); IA máx. 456 ms por rival en mediano
(última corrida, 3 hilos; media 32 ms; prueba de cronómetro máx. 195 ms). **Cumple.** Revisión del arquitecto, **sin
violaciones**: `src/render` importa solo `hex.ts`, `caminos.ts`, `investigacion.ts` y tipos; `src/ui` además `motor.ts`
(`ui/partida.ts`), `rendimiento.ts`, `diplomacia.ts`, `victorias.ts`, `eventos.ts` y la IA por `import.meta.glob`
(permitidos; nadie importa `generador.ts`); `src/engine` sin `Math.random`, `Date.now`, DOM ni Three.js; IA con `ApiIA`
exacta (`satisfies`), azar local con `semillaIA` (solo lee `estado.rng`) y sin escribir el estado (sus `push`/`sort` son
sobre arreglos propios; `tests/copia-ligera.test.ts` la corre con estados congelados); `costoEtapaHorizonte` en
`victorias.ts`, `ai/puntaje.ts`, `ui/contenidos.ts` y `ui/progreso.ts` (nadie lee `costoOroPorEtapa` directo salvo
`src/data/index.ts` al validar); `?vitrina=ejercito` cambia solo su copia `structuredClone` (documentado en contratos);
máximo del sim con `reduce` (ya no revienta la pila). **Falta:** que Samir la pruebe en el iPad (y las dudas 1 y 2);
entonces se marca [x].

## Etapa 6 — Pulir y crónica (adelantada, 22 dic; planeada 29 mar – 11 abr 2027) [ ] lista, pendiente de prueba de Samir en el iPad (partida mediana completa reanudada)

Contrato: `docs/contratos.md` → "Pulir y crónica" y `types.ts` sección 12 (`ApiGuardado`, `ResultadoCarga`, `ApiCronica`,
`RazonDecisiva`). **Formato sigue en 6** (no cambia la forma del estado; no hay guardados viejos). Lo marcado **(A)** lo
decidió el arquitecto en piloto automático (decisión a revisar 14): **Samir lo revisa**. Resumen de lo (A): foto final si
la partida termina a media ronda; hitos nuevos (guerra, paz, cerca de ganar, etapas del Horizonte); 12 momentos clave
con prioridad; "se decidió en el turno k"; **una** ranura automática `albor:partida-auto` (sin manual), guardada al
empezar tu turno, al terminar y al esconder la página; otro formato → rechazo con mensaje, otros datos → carga con aviso;
sin poda (mediano t60 ≈ 203 000 caracteres, > 10 veces bajo los ~5 MB de Safari); "Seguir partida" en el inicio; los
parámetros de prueba no guardan; la crónica muestra solo a tus conocidos mientras la partida sigue.

**Pendientes que vienen de la etapa 5:**
- ~~A + I: `SoloLectura<EstadoJuego>` en `ResultadoAccion` y `ApiIA.jugarTurno`~~: **aplicado (I)** en `types.ts` y
  contratos; tsc da 14 errores hasta la fila 1 (abajo).
- ~~A: comentario de `ApiIA` sin `victorias.ts`~~: corregido (nombra `costoEtapaHorizonte`).
- D ‖ P: **Kauri en mediano** con margen corto (15,2 % [13,0, 17,8]) y asiento 4 en [10,2, 16,0]: vigilar en la segunda
  ronda; si un cambio de datos lo baja, subir Kauri primero.
- D ‖ P: Puntuación gana el 79,8 % en pequeño (aviso > 70 %); cumbre casi nunca en pequeño y 5 % antes del turno 40 en
  mediano. Entra en el ajuste fino (fila 4).
- Dudas de Samir de la etapa 5: Dominio (duda 1) y fps con ejército (duda 2); si eligen (c) en Dominio, es una regla de
  curación en el motor (M) con su prueba (P) y una fila en contratos (A).

**Decisión (I) del integrador (22 dic):** `cerca-de-ganar` solo sale mientras la partida está `'en-curso'`; con
`'ganada'` o `'terminada'` no se emite, y `partida-terminada` es siempre el último hito (contratos.md, "Victorias" y
"Hitos"). Motor ya lo aplicó; P ajusta `tests/victorias.test.ts:74`.

**Errores de tsc esperados tras el cambio a `SoloLectura` (22 dic, 14) y quién los arregla** (en cada caso: declarar la
variable `SoloLectura<EstadoJuego>`, o copiar con `structuredClone(...) as EstadoJuego` si de verdad se cambia a mano):

| Quién | Archivo (línea) |
| --- | --- |
| IA | `src/engine/ai/index.ts` (111, 171); y `scripts/sim.ts:141` (`let estado: EstadoJuego`) va a fallar cuando `jugarTurno` devuelva el tipo nuevo |
| M | `src/engine/copia-ligera.ts` (99) |
| UI | `src/ui/partida.ts` (161, 162, 182): `let estado` y `partidaActual()` como `SoloLectura<EstadoJuego>` |
| P | `tests/cumbre.test.ts` (72), `tests/partida-completa.test.ts` (116, 153), `tests/rivales.test.ts` (205), `tests/utiles/azar.ts` (106), `tests/utiles/partidas.ts` (100), `tests/utiles/revisar.ts` (147, 191) |

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | IA ‖ M ‖ UI ‖ P | [x] **tsc a 0** con la tabla de arriba (archivos distintos: van en paralelo; son cambios de tipo, sin cambiar lo que hace el código). `npm test` sigue en 595 |
| 2 | M (tras 1) | [x] **M1** hitos nuevos en `acciones/index.ts` (`guerra-declarada`, `paz-firmada`, `cerca-de-ganar`, `compra` solo con `que === 'etapa-horizonte'`). **M2** `terminarPartida` toma la última foto si falta la del turno en curso (nunca dos con el mismo `turno`). **M3** `src/engine/guardado.ts` (`ApiGuardado`): `serializar`, `cargarPartida` con los 6 pasos y los mensajes exactos del contrato, nunca lanza; lista de claves de `EstadoJuego` con `satisfies Record<keyof EstadoJuego, true>`. **M4** `src/engine/cronica.ts` (`ApiCronica`): `momentosClave` y `turnoDecisivo` |
| 2 | UI ‖ M (lo que no espera a M) | [x] **UI1** `src/ui/cronica.ts`: función pura que arma el SVG de una gráfica (series por pueblo, escala 0–máx, marcas, línea del turno decisivo) + selector de 5 variables y leyenda que resalta al tocar. **UI2** pendientes de la etapa 2 ("lo bonito" que quedó de la versión liviana) que el integrador elija |
| 3 | UI (tras M3, M4) | [x] **UI3** `src/ui/fin.ts`: pantalla final con crónica (ganador + frase de `turnoDecisivo`, tabla, gráfica, momentos clave, semilla, botones); solo tú y tus conocidos mientras la partida sigue. **UI4** `src/ui/guardado.ts` (único archivo con `localStorage`, clave `albor:partida-auto`): guardar al empezar tu turno, al terminar, en `visibilitychange`/`pagehide` y al crear partida; `try/catch` con un aviso por partida; nada con parámetros de prueba. **UI5** "Seguir partida" en el inicio (tarjeta con pueblo y turno; motivo si no carga; "Ver la crónica de la última partida" si terminó); al seguir, juegan los rivales que faltan. `cargar(estado)` en `ui/partida.ts`. Capturas de la pantalla final (`scripts/capturas.mjs`) |
| 4 | P (tras M; UI4 para lo de `localStorage`) | [x] **P1** guardado: ida y vuelta (`toEqual` y seguir jugando igual que desde el original), cada rechazo y su mensaje exacto (JSON roto, no objeto, versión no entera, otra versión, claves de más/de menos, casillas o niebla de otro largo, cada tipo de id que falta), `aviso` con otra `versionDatos`, que nunca lance (textos al azar). **P2** crónica: sin `turno` repetido y en orden, foto final a media ronda (victoria por Ciencia con `seguirTrasVictoria: false`), hitos nuevos (y que `compra` normal no entra), `momentosClave` (visibilidad en curso / todo al terminar, descartes, primera ciudad, prioridad y empate, `max` 0) y `turnoDecisivo` (cada razón y `null` en curso). **P3** `reglas-render.test.ts`: `src/ui` puede importar `guardado.ts` y `cronica.ts` del motor; `localStorage` solo en `src/ui/guardado.ts` (prueba de texto). **P4** tamaño: mediano de 5 IA al límite, `serializar(e).length < 1 000 000` |
| 4 | D ‖ P | [x] Ajuste fino de límites y costos para que la partida mediana dure ~1 h (Puntuación < 70 % en pequeño si se puede, Kauri primero); segunda ronda de simulaciones 500 + 500 |
| 5 | A | [x] Revisión de contratos y cierre; I sube a Render |
| 6 | Samir | [ ] Partida completa de prueba en el iPad (mediano), reanudada al menos una vez |

**Decisiones (I) del integrador en la fila 4 (Samir las revisa):**
- UI2 sin tareas: lo "bonito" de la etapa 2 (agua animada, árboles, borde de mesa) ya se hizo en la 4b.
- Ajuste fino de datos: Horizonte pequeño [90, 140]; El Árbol del Consejo (Kauri) +6 oro y +2 ciencia por ciudad.
  Duración medida: la partida mediana se decide hacia el turno 47 de 60 (p25 42, p75 55): no se cambia `limiteTurnos`.
- **No** se agrega `factorCostoTecnologias` por tamaño (propuesta de datos): la cumbre queda como algo del mapa mediano
  (en pequeño llega < 10 % de las veces). Si Samir quiere verla en pequeño, se retoma como cambio de contrato.

**Cierra con:** `npx tsc --noEmit`, `npm test` y `npm run build` en verde; build publicado en Render; una partida mediana
jugada de principio a fin en el iPad, reanudada al menos una vez desde el guardado; la crónica final con sus gráficas.
**Probar en el iPad:** abrir desde el ícono de la pantalla de inicio, empezar una partida, jugar 2–3 turnos, cerrar
Safari (deslizar hacia arriba), volver a abrir → "Seguir partida" con el turno correcto; jugar hasta el final y mirar la
crónica (cambiar de gráfica, tocar un pueblo de la leyenda). En PowerShell: `npm run dev -- --host` y abrir la dirección
de red en Safari (misma Wi-Fi).

**Estado (22 dic, cierre técnico):** `npx tsc --noEmit` 0 errores y `npm test` 28 archivos, 720/720 (repetidos por el
arquitecto). Contra el "Cierra con" (`docs/balance/etapa6-cierre.md`): tsc y pruebas en verde; 500 + 500 con 0 errores y
todas terminan; los 6 pueblos dentro de P5-13; Puntuación 69,2 % en pequeño (meta < 70 %, justo); IA < 0,5 s (un pico de
587 ms por CPU ocupada, repetido solo da 117 ms); mediana se decide hacia el turno 44 de 60; guardado mayor 213 734
caracteres. El informe **no cubre** `npm run build` ni Render (los confirma I al subir) ni la partida en el iPad (Samir).
Revisión del arquitecto, **sin violaciones**: `localStorage` solo en `src/ui/guardado.ts` (fuera de `src/`, solo
`scripts/capturas.mjs` lo escribe desde Playwright para capturas); `src/ui` importa del motor solo lo permitido (más
`guardado.ts` en `ui/guardado.ts` y `cronica.ts` en `ui/fin.ts`); `src/render` solo `hex`, `caminos`, `investigacion` y
tipos; `src/engine` sin `Math.random`, `Date.now`, DOM ni Three.js; `engine/guardado.ts` con los 6 pasos y mensajes
exactos, claves con `satisfies Record<keyof EstadoJuego, true>` y nunca lanza; hitos nuevos (`compra` solo con
`etapa-horizonte`); `cerca-de-ganar` solo `'en-curso'`; foto final si falta; `momentosClave`/`turnoDecisivo` según
contrato; casts a `EstadoJuego` solo sobre copias. **Falta:** la partida mediana reanudada de Samir en el iPad
(fila 6) y la lista "Para Samir" al inicio; entonces se marca [x].

**Etapa 7 (nota):** 12–25 abr 2027, app del iPad con xtool desde WSL (Swift mínimo con el juego web
adentro). Es la única etapa que usa WSL; se instala recién entonces. **Se planea en detalle cuando Samir cierre la
etapa 6** (partida mediana completa reanudada en el iPad); si el USB desde WSL falla, generar el `.ipa` e instalarlo desde Windows,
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
| Etapa 5 (P5-1…P5-13) | Samir aceptó todas las propuestas de `docs/propuesta-etapa5.md` (21 dic): rivales elegibles (1–2 pequeño, 2–4 mediano); dificultad sin bonos; 3 personalidades; paz/guerra/tregua 5 turnos con aviso previo; victorias Dominio, Ciencia y Puntuación; panel de progreso; turno IA < 0,5 s por rival; balance con IC de Wilson 95 % en 500 partidas por tamaño |
| Etapa 5, detalles (arquitecto en piloto automático, 22 dic; **Samir lo revisa**) | Lo marcado (A) en contratos.md, "Rivales y victorias": dificultad por defecto Normal; personalidad sorteada aparte si no se elige; diplomacia solo con pueblos conocidos; toda IA debe avisar antes de declarar (el humano no); propuesta de paz sin responder = rechazo; aviso vale 3 turnos; Dominio pide que todos los vivos tengan capital; "cerca de ganar" en Puntuación = ser líder con 75 % de los turnos; si caen todos los humanos termina la partida; en el sim mediano la meta es 1/5 por aparición; "Ver final" simple hasta la crónica |
| Etapa 6, (A) e (I) (22 dic; **Samir lo revisa**) | Formato sigue en 6; `SoloLectura<EstadoJuego>` en `ResultadoAccion` y `jugarTurno` (I); una ranura automática `albor:partida-auto` guardada al empezar tu turno, al terminar y al esconder la página; otro formato se rechaza con mensaje (sin migraciones); sin poda (mediano ≈ 0,2 M caracteres); "Seguir partida" en el inicio; crónica con 5 gráficas SVG, 12 momentos clave y "se decidió en el turno k" (contratos.md, "Pulir y crónica") |
| Etapa 5, (I) (integrador en piloto automático, 22 dic; **Samir lo revisa**) | No avisar a quien ya te avisó; quien avisa/propone ve lo suyo; Dominio antes del fin por humanos caídos; "cerca" en Ciencia = falta a lo sumo una etapa; turno de IA sin `terminar-turno` si la partida terminó; archivos del sim con `-{dificultad}` si no es Difícil; costo de oro del Horizonte por tamaño (`reglasPorTamano.*.costoOroPorEtapaHorizonte`, opcional) |
| Caminos por niveles (pedido de Samir, 21 dic) | Se aplica al cerrar la 4c: los caminos suben de nivel solos al investigar (tierra con Caminos de Piedra → piedra con una tecnología de Velas → tren con una de Engranajes; arquitecto elige cuáles). Tierra: mitad de costo (como hoy); piedra: un tercio; tren: entre casillas con vía hasta 8 casillas por turno. Sin acción nueva de mejorar; el oro por conexión no cambia. Detalle (integrador, 21 dic): piedra = Gremios de Oficio, tren = Ruedas Dentadas, tren = un cuarto de punto fijo; ver la etapa 4d |
| Tocar una unidad propia | **Un toque solo la selecciona** y marca sus movimientos; el **segundo toque** abre la tarjeta (pedido de Samir, 21 dic: la tarjeta tapaba casillas vecinas) |
| Fauna de Quaternius | Modelos bajo **QAL v1.0** aceptados por Samir (21 dic), además de los CC0 (KayKit, Quaternius) |
| Caminos (etapa 4c) | Samir (21 dic): se **compran con oro** con Caminos de Piedra, en casilla de tierra propia, **5 de oro** fijo, instantáneo, sin gastar compra; la ciudad cuenta como camino. Dan: moverse por camino cuesta **la mitad** (medios puntos, el medio suelto se pierde al terminar el movimiento), **+1 de oro** a cada ciudad unida a la capital (BFS por casillas propias con camino + salto entre puertos, sin exigir la misma agua) y **puente** (anula el +1 de cruzar río, regla nueva para que el puente valga) |
| Puertos (etapa 4c) | Samir (21 dic): sin puerto no se compran barcos (la canoa inicial de Avelí sigue). El puerto pasa a **Pesca** (35 de oro, +1 comida +1 oro, pide agua en el territorio) para que Avelí lo tenga desde el turno 1 sin edificio nuevo; Cascos y Velas da velero armado y costa +1 oro. Dos ciudades con puerto quedan unidas |
| Asentamientos libres (etapa 4c) | Samir (21 dic): **cualquier unidad de tierra que entra lo toma** (queda sin movimiento); ya no se atacan ni se suman por cultura u oro (se quita `sumar-asentamiento`, cambia P-11); solo se pelea contra ciudades de otro jugador. Cuenta como capital si no había |
| Árbol e íconos (etapa 4c) | Samir (21 dic): árbol **radial con figuras**, ramas desde El Fogón Común en el centro, una era por anillo (reemplaza "sin líneas" de la etapa 4); compra de unidades y edificios como **cuadrícula de figuras**; estilo propio de Albor |
| Inspiración de estilo | `CLAUDE.md` permite inspirarse en **principios de estilo** (diorama low-poly, claridad tipo ajedrez, jerarquía de color); sigue prohibido copiar nombres, pueblos, unidades, íconos, modelos o el aspecto concreto de otro juego |

## Riesgos abiertos

| # | Tema | Propuesta |
| --- | --- | --- |
| c | La etapa 2 cae en las semanas fuertes de la tienda (11–31 ene) | Etapa 2 **liviana** (solo mapa, cámara y tarjeta); lo bonito pasa a la etapa 6. Si la semana del 25 ene sigue cargada, la etapa 3 empieza con poco |
| j | Correr TypeScript en Node (consola y `npm run sim`) | Usar Node LTS que ya quita los tipos solo (`node scripts/sim.ts`, sin dependencia nueva; exige imports con `.ts` y TS sin `enum`/`namespace`). Si da problemas, pedir permiso para `tsx` |
| k | ~~Personalidad única del MVP~~ | Resuelto (P5-3): 3 personalidades en formato 6; las otras del diseño entran después (`Personalidad` es ampliable) |

Decisiones del contrato que conviene revisar: ver `docs/contratos.md` → "Decisiones a revisar".
