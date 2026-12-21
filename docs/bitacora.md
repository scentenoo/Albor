# Bitácora del equipo

## 2026-12-21 · arquitecto · Etapa 0 — plan y primer borrador de contratos
**Hice:** `docs/plan.md` (etapas 0–6 con fechas, quién hace qué y en qué orden, pruebas de cierre,
cómo probar en el iPad, nota de la etapa 7, 11 riesgos/decisiones a–k). `src/engine/types.ts`
(estado JSON puro, mundos, niebla, acciones, eventos, previsión de combate, API `crearMotor(datos)
→ Motor`, `JugarTurnoIA`, tipos de datos `Def*`, `Efecto`, reglas). `docs/contratos.md` (flujo,
11 invariantes, productor/consumidor de cada tipo, decisiones a revisar, historial).
Árbol mínimo (era de las Aldeas del tronco) ya en la etapa 3 para probar `investigar` temprano.
**Pruebas que corrí:** ninguna con compilador: en esta PC no hay Node en Windows y **WSL no está
instalado** (`wsl.exe` lo dice). Revisé `types.ts` a mano (sin imports, sin `enum`, solo tipos).
Primer `npx tsc --noEmit` queda para la etapa 0, apenas exista `package.json`.
**Necesito de otros:** Samir: instalar WSL + Node (nvm, LTS) y decidir dónde vive el repo (riesgo g).
Integrador: correr `tsc` sobre `types.ts` al armar el proyecto y avisarme si falla.
**Propuestas de cambio de contrato:** ninguna (borrador inicial aprobado de antemano).

## 2026-12-21 · arquitecto · Etapa 0 — plan ajustado a las decisiones de Samir
**Hice:** `docs/plan.md`: etapa 0 sin WSL (Node LTS en Windows con `winget`, comandos en PowerShell
desde `C:\dev\albor`, firewall para redes privadas), tarea del integrador para crear el Static Site
en Render (`npm ci && npm run build`, `dist`, auto-deploy en `main`, con confirmación de Samir);
quité WSL de las etapas 1–6 y GitHub Pages de todo el plan; WSL queda solo en la etapa 7. La tabla
de riesgos pasa a "Decisiones tomadas (21 dic)" + "Riesgos abiertos" (c, j, k).
`docs/contratos.md`: decisiones 5 (pueblos repetibles) y 6 (estabilidad fuera) marcadas como
confirmadas; sin cambio de contrato. `types.ts` sin cambios (Horizonte 3/2 ya vive en `reglasPorTamano`).
**Pruebas que corrí:** `grep` de "WSL"/"Pages" en el plan (solo quedan en la etapa 7 y en la decisión
de Node). Sin `tsc`: todavía no hay `package.json`.
**Necesito de otros:** datos-pueblos (etapa 1): `etapasHorizonte` 3 en mediano y 2 en pequeño en
`reglas.json`. Integrador: crear el sitio en Render cuando Samir confirme.
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · integrador · Etapa 0 — punto de partida para la próxima sesión
**Hice:** repo movido a `C:\dev\albor` (remote y commits intactos), `.gitattributes` LF, plan y CLAUDE.md ajustados. Node v26.15.1 (LTS) y npm 11.21.3 instalados en Windows.
**Versiones vistas hoy (npm view):** vite 8.4.5, typescript 7.1.2, three 0.188.0, @types/three 0.187.0, vitest 5.1.2. Varias salieron esta semana: fijar versiones exactas y preferir la última que tenga al menos 2 semanas; revisar con Context7 la config de Vite 8 y Vitest 5 antes de escribirla.
**Siguiente:** etapa 0, paso 2 (integrador): package.json, tsconfig estricto, vite.config.ts con `base: './'`, compilar `types.ts` con tsc. Luego interfaz-arte ‖ pruebas-balance. Push y sitio en Render solo con confirmación de Samir.

## 2026-12-21 · pruebas-balance · Etapa 0 — prueba de humo y reglas del motor
**Hice:** `tests/humo.test.ts` (Vitest corre; `EstadoJuego` de `types.ts` usado como tipo, así tsc revisa el contrato).
`tests/reglas-motor.test.ts`: lee todo `src/engine/**/*.ts` (incluye `ai/`) como texto con `import.meta.glob(..., { query: '?raw', import: 'default', eager: true })`,
quita comentarios (respetando cadenas) y falla con "archivo: qué encontró" si hay import de `three`/`render`/`ui`,
`Math.random`, `Date.now`, `new Date(` o globales del navegador (document, window, localStorage, navigator, requestAnimationFrame, HTMLElement, fetch, performance…).
Falla también si no encuentra archivos o falta `types.ts`. El revisor se prueba con cadenas de ejemplo (detecta cada caso; ignora comentarios, cadenas, `estado.window`, claves `location:`).
**Pruebas que corrí:** `npm test` → 2 archivos, 9 pasan / 0 fallan (5 corridas). `npx tsc --noEmit` → sin errores.
**Fallas encontradas:** ninguna. Nota: la primera corrida de `npm test` falló en ambos archivos con
"Cannot read properties of undefined (reading 'config')" en `describe`; no se repitió en 5 corridas seguidas
(probablemente caché inicial de Vitest o un `vite` corriendo en paralelo). Vigilar; si vuelve, revisar versiones vite/vitest — integrador.
**Necesito de otros:** nada.

## 2026-12-21 · interfaz-arte · Etapa 0 — casilla que gira, iPad y PWA
**Hice:** `index.html` (viewport sin zoom con `viewport-fit=cover`, metas de pantalla de inicio, theme-color, fondo oscuro inline contra el destello blanco, rutas relativas), `src/main.ts`, `src/render/escenaDemo.ts` (casilla hexagonal tierra+pasto, `flatShading`, luz de atardecer con sombra, gira ~16 s/vuelta, pixel ratio ≤ 2, se ajusta al girar), `src/ui/estilos.css` (sin rebote/selección/menú largo, `touch-action: none` en el canvas, safe-area), `public/manifest.webmanifest` (standalone, any, íconos 192/512/maskable), `scripts/iconos.mjs` (PNG sin dependencias con zlib) + script `npm run iconos`, PNG en `public/iconos/`. API de three revisada en Context7 (setPixelRatio, setSize, setAnimationLoop, colorSpace sRGB por defecto).
**Pruebas que corrí:** `npx tsc --noEmit` sin errores · `npm run build` OK, `dist/index.html` usa `./assets/...` y `./manifest.webmanifest` (aviso: chunk de 533 kB por Three.js, no es error) · `npm test` 9/9 verde.
**Cómo probarlo en el iPad:** `npm run dev -- --host` → dirección "Network" en Safari: casilla girando, "Albor" arriba a la izquierda sin chocar con la barra; pellizcar y arrastrar no hacen zoom ni rebote; girar el iPad reacomoda. Con el sitio publicado: Compartir → Agregar a pantalla de inicio → ícono de la casilla con sol, abre a pantalla completa.
**Necesito de otros:** integrador: si molesta el aviso de 500 kB, subir `build.chunkSizeWarningLimit` en `vite.config.ts` (no es mi archivo).
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · integrador · Etapa 0 — cierre
**Hice:** `package.json` (versiones exactas: vite 8.4.1, typescript 7.0.2, vitest 5.1.2, three 0.187.0, @types/three 0.187.0), `tsconfig.json` estricto (imports con `.ts`, `erasableSyntaxOnly`, sin `@types/node` por ahora), `vite.config.ts` con `base: './'` y Vitest; `chunkSizeWarningLimit` 800 (Three.js ya pesa ~500 kB). Revisé y commiteé lo de interfaz-arte y pruebas-balance. Push a `main` (con OK de Samir) y Static Site `albor` en Render: `npm ci && npm run build`, `dist`, auto-deploy, `NODE_VERSION=24`. Primer despliegue en vivo en https://albor-lkgj.onrender.com (index, manifest e ícono responden 200).
**Pruebas que corrí:** `npx tsc --noEmit` sin errores (incluye `types.ts`), `npm test` 9/9, `npm run build` con rutas relativas.
**Contratos:** sin cambios en esta etapa; `types.ts` compila en estricto (revisión del arquitecto queda para la etapa 1, su primer uso real).
**Pendiente:** Samir prueba en el iPad (dev y pantalla de inicio). `scripts/sim.ts` necesitará `@types/node` (preguntar antes de instalar) o tipos mínimos propios.
**Siguiente:** etapa 1 (motor ‖ datos-pueblos).

## 2026-12-21 · integrador · Etapa 0 — prueba de Samir en el iPad
**Resultado:** se ve bien en el iPad. Para que `npm` corra en PowerShell hizo falta
`Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` (o usar `npm.cmd`).
**Pedido de Samir:** acercar/alejar y moverse por el mapa. Ya está en la etapa 2, paso 2
(arrastrar = cámara, pellizcar = zoom); se hace ahí, sobre el mapa real.

## 2026-12-21 · arquitecto · Etapa 1 — contrato formato 2 (generación de mapas)
**Hice:** con OK del integrador, `types.ts` y `contratos.md` a formato 2: `DefTerreno.generacion` (`banda` + `climas?`, uniones `BandaAltura` y `Clima`), `ReglasGenerales.generacion` (`ReglasGeneracion`: fracciones por orden, ríos, origen, distancias, vestigios, asentamientos, visión inicial, intentos), en `ReglasPorTamano` `distanciaMinimaInicios`/`vestigios`/`asentamientosLibres`/`rios`, `Jugador.inicio: Lugar`, `DatosJuego.especializaciones` como `Partial`, firmas `ApiHex`/`ApiAleatorio`/`ApiNiebla`. En `contratos.md`: pasos del generador, mínimo de datos para `crearPartida` en la etapa 1 (con reglas de tolerancia), tabla de funciones auxiliares, invariante 12 e historial. En `plan.md`, el criterio de cierre de la etapa 1 apunta a `distanciaMinimaInicios`.
**Pruebas que corrí:** `npx tsc --noEmit` → sin errores. `npm test` → 1.ª y 2.ª corrida: 2 archivos fallan con "Cannot read properties of undefined (reading 'config')" en `describe` (sin tests corridos, sin otro node abierto); 3 corridas siguientes: 9/9 verde. Es la misma falla intermitente que anotó pruebas-balance en la etapa 0.
**Necesito de otros:** datos-pueblos: `generacion` en cada terreno (al menos uno por banda), `reglas.generacion` y los 4 campos nuevos por tamaño, plantilla con `unidadesIniciales: []`. Motor: generador según "Generación del mapa", `Jugador.inicio`, `hex.ts`/`aleatorio.ts`/`niebla.ts` con las firmas `Api*`. Pruebas-balance: `const revisar: ApiHex = hex;` y la invariante 12. Integrador: investigar la falla intermitente de Vitest (¿caché de vite tras cambiar archivos?).
**Propuestas de cambio de contrato:** ninguna pendiente (todo lo de arriba ya aplicado con OK).

## 2026-12-21 · integrador · Etapa 1 — contrato formato 2 aprobado; falla intermitente de Vitest
**Hice:** revisé y aprobé el contrato formato 2 del arquitecto (generación de mapas). Instalé
`@types/node` 24.19.4 (aprobado por Samir; tipos de Node 24, el que usa Render).
**Falla de Vitest:** "Cannot read properties of undefined (reading 'config')" en `describe`, en los
dos archivos a la vez, apareció 4 veces en tandas de ~1 minuto tras cambios (instalación, contrato)
y luego pasó sola. No se reprodujo a propósito (ni editando src/engine, ni borrando cachés, ni
corriendo uno o dos archivos). Sospechosa principal: la caché en disco de módulos de Vitest 5
(`node_modules/.vitest-cache`, activa por defecto). Quedó apagada con `test.fsModuleCache: false`.
**Si vuelve a aparecer:** con la caché apagada, la causa es otra; anotar la hora, qué cambió antes y
la traza completa (`npx vitest run 2>&1`), y avisar al integrador.

## 2026-12-21 · datos-pueblos · Etapa 1, paso 1 — datos del mapa
**Hice:** en `src/data/`: `terrenos.json` (10, con `generacion`; las 5 bandas cubiertas), `recursos.json` (5 básicos, 4 estratégicos, 5 de lujo), `mejoras.json` (granja, pastizal, plantación, barcas de pesca `pesqueria`, aserradero, cantera, mina; sin `requiereTecnologia`), `reglas.json` (`reglas` + `reglasPorTamano`), `plantilla-pueblo.json` e `index.ts` (`datos: DatosJuego`, versión `mvp-1`; banda, clima y categoría se validan con una función tipada, el resto con `satisfies`, sin `any`).
**Decisiones para Samir:** montaña **transitable** (mov. 3, defensa +50 %, vista +2; colinas vista +1) para que Tarqa "vea desde las alturas"; agua `transitable: true` (la separa `esAgua`); pantano defensa −10 %; cada mejora admite todos los terrenos de los recursos que la usan. Ids a crear después: `explorador` (premio de vestigio), `mecanica-celeste` (Horizonte), `plantilla-inicial`/`plantilla-cumbre`.
**Generación:** agua 0,35 · montaña 0,08 · colina 0,15 · frío 0,20 · seco 0,15 · húmedo 0,25 · recursos 0,15 · ríos 3–8 casillas · origen ≥3 en radio 2 · margen 2 · vestigio ≥3 · asentamiento ≥4 del inicio y entre sí · visión 2 · 50 intentos. Pequeño: 16×16, 40 turnos, 2 rivales, Horizonte 2, inicios ≥6, 6 vestigios, 3 asentamientos, 3 ríos. Mediano: 24×24, 60 turnos, 4 rivales, Horizonte 3, inicios ≥7, 10 vestigios, 5 asentamientos, 5 ríos. Holgura: un empaquetado voraz dentro del margen pone 6 inicios en pequeño (hacen falta 3) y 12 en mediano (hacen falta 5).
**Pruebas que corrí:** `npx tsc --noEmit` → sin errores; `npm test` → 9/9; `node -e "import('./src/data/index.ts')…"` → los 10 terrenos; script aparte: ids únicos, clave = id, referencias y terrenos de mejoras correctos.
**Necesito de otros:** pruebas-balance: la prueba de datos de la etapa 1 (todavía ninguna prueba importa `src/data/index.ts` desde Vitest). Motor: que una unidad pueda entrar en montaña (costo 3) aunque tenga menos movimiento, o avisar si la dejamos intransitable.
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · motor · Etapa 1, pasos 1 y 2 — hex, azar, niebla, generador y crearPartida
**Hice:** `src/engine/hex.ts` (ApiHex, odd-r, anillo desde SO sin producir -0), `aleatorio.ts` (mulberry32 puro), `niebla.ts`, `nombres.ts` (sufijos II, III), `generador.ts` (9 pasos del contrato) y `motor.ts` (`crearMotor`; `crearPartida` completo, lo demás lanza "Pendiente: etapa N"). `scripts/mapa.ts` + script `npm run mapa` en package.json.
**Decisiones:** ruido de valor con 3 octavas (escalas 8/4/2) sobre `hexAPixel`, altura que baja hacia el borde (borde casi siempre mar), temperatura = 70 % latitud + 30 % ruido. Ríos: nacen al azar en colina/montaña y bajan a la vecina más baja no visitada hasta tocar agua/río o `largoMaximoRio`. Inicios: al azar entre los válidos; desde el 2.º, solo entre la mitad más lejana a los ya puestos. Terrenos y recursos se recorren por id ordenado. Repetir pueblo = nombre "X II" y color aclarado/oscurecido.
**Pruebas que corrí:** `npx tsc --noEmit` sin errores. Script propio (scratchpad): semillas 0–99 en pequeño y mediano → 0 errores, 100 mapas distintos por tamaño, todos al primer intento, misma semilla = mismo estado, JSON ida y vuelta igual, invariante 12 y distancias OK (~2 ms pequeño, ~4 ms mediano). `npm run mapa -- --semilla 42` y `--semilla 7 --tamano mediano` OK. `npm test`: 2 primeras corridas (11:43:47 y 11:43:54) con la falla "reading 'config'" en ambos archivos, justo tras crear archivos nuevos en src/engine; luego 3 corridas 9/9 verde.
**Necesito de otros:** pruebas-balance: pruebas oficiales de hex/determinismo/invariante 12 (mi script sirve de guía). Integrador: la falla de Vitest volvió con `fsModuleCache: false`.
**Ajuste (pedido del integrador):** el inicio exige terreno con `generacion.banda` 'llano' o 'colina' (antes la semilla 7 mediano ponía a j3 en montaña). Semillas 0–99 por tamaño: 0 errores, todas al primer intento; `tsc` sin errores. Arquitecto: anotarlo en contratos.md, paso 6.
**Propuestas de cambio de contrato:** (1) paleta de colores para pueblos repetidos en datos (hoy se deriva aclarando/oscureciendo). (2) ¿oro/cultura iniciales en `ReglasGenerales`? Hoy empiezan en 0.

## 2026-12-21 · arquitecto · Etapa 1, paso 4 — revisión de contratos
**Hice:** en `contratos.md`, la regla aprobada (el inicio exige terreno con `generacion.banda` 'llano' o 'colina') en el paso 6 y la invariante 12, más su fila en el historial. En `types.ts` corregí solo comentarios, sin tocar tipos (`Jugador.inicio`, `DefTerreno.transitable`, `densidadRecursos` es una probabilidad por casilla, `radioOrigen`). Marqué el paso 4 en `plan.md`. Revisé hex, aleatorio, niebla, nombres, generador, motor, data/index y scripts/mapa: **cumplen el contrato**.
**Pruebas que corrí:** `npx tsc --noEmit` → sin errores. tsc sobre un archivo del scratchpad: `hex`/`aleatorio`/`niebla` se asignan a `ApiHex`/`ApiAleatorio`/`ApiNiebla` sin exports de más, `crearMotor` calza con `CrearMotor`, `datos` con `DatosJuego`, y `EstadoJuego` no tiene campos opcionales → sin errores. Node, 30 semillas × 2 tamaños, con `datos` y `config` congelados en profundidad (`Object.freeze`): estado JSON puro (sin undefined, -0 ni clases), ida y vuelta igual, misma semilla da el mismo estado, `Casilla.hex` coincide con el índice, inicios en llano/colina, la banda calza con `esAgua`, claves en orden → 0 fallas. Sin `Math.random`/`Date.now` y sin ids de terreno escritos a mano en el motor. No corrí `npm test` (P trabaja en paralelo).
**Necesito de otros:** motor (etapa 3): las unidades iniciales no deben caer sobre un asentamiento ni un vestigio, y es mejor que eviten la montaña. datos-pueblos (menor): el comentario de `index.ts` dice que `satisfies` avisa si sobra un campo, pero con un JSON importado no avisa; una clave de más pasaría sin error, así que hay que cubrirlo en la prueba de datos. pruebas-balance: en la prueba de datos, revisar que las bandas `costa`/`agua-profunda` vayan con `esAgua: true` y las de tierra con `false`, y que no haya claves desconocidas.
**Propuestas de cambio de contrato:** etapa 2: `pixelAHex` en `ApiHex` y `DefTerreno.aspecto?` (color y relieve). Etapa 3 (formato 3): `oroInicial`/`culturaInicial` en `ReglasGenerales`, una función `rendimientoCasilla` y el bono del río. Etapa 4: `DefPueblo.coloresAlternos?` para pueblos repetidos. Detalle en el informe al integrador.

## 2026-12-21 · pruebas-balance · Etapa 1, paso 3 — pruebas de hex, azar, mapa y datos
**Hice:** `tests/hex.test.ts` (`ApiHex`; vecinos, distancia, anillo, hexesEnRadio, índice↔hex, vecinosEnMapa en esquinas, hexAPixel), `tests/aleatorio.test.ts` (`ApiAleatorio`; secuencia, [0,1), extremos, pureza, chi-cuadrado con 9 y 5 g.l. al 0,1 %), `tests/mapa.test.ts` (`ApiNiebla`; 100 semillas × 2 tamaños: determinismo, mapas distintos, JSON ida y vuelta, formato 2, invariante 11 y 12, inicio en llano/colina, distancias, margen, origen, costa/agua profunda, cantidades exactas, niebla; no mutar datos ni config; 13 configs malas + banda vacía + unidad inexistente → Error), `tests/datos.test.ts` (ids sin repetir en el texto, clave = id, referencias, bandas, fracciones, números del plan; con lo pedido por arquitecto: claves desconocidas con listas atadas a los tipos por `satisfies`, banda de agua ↔ `esAgua`, hay terreno de inicio posible). `it.todo` para explorador/mecanica-celeste (etapa 3/4) y plantilla-inicial/cumbre (etapa 4).
**Pruebas que corrí:** `npx tsc --noEmit` sin errores. `npx vitest run` 11:54:00 y 11:54:13: los 6 archivos con "reading 'config'" (salida en el scratchpad, `vigia/falla-pruebas-115408.txt`), justo después de crear 4 archivos nuevos en tests/. 11:55:33 y siguientes (`npm test`): 122 pasan, 0 fallan, 3 todo; ~4–5 s en total.
**Fallas encontradas:** ninguna en código ajeno. La falla intermitente de Vitest volvió con `fsModuleCache: false`: se dispara al crear archivos nuevos y se va sola en ~1 min — integrador.
**Necesito de otros:** nada.

## 2026-12-21 · integrador · Etapa 1 — cierre
**Hice:** revisé y commiteé lo de motor, datos-pueblos, pruebas-balance y arquitecto. Decisiones de
Samir anotadas en el plan: montaña transitable, números del mapa, río +1 de comida (etapa 3).
Regla del integrador: el inicio va en banda llano o colina.
**Falla intermitente de Vitest — causa encontrada:** no era la caché. Pasa cuando Vitest arranca
con la carpeta actual escrita `c:\dev\albor` (c minúscula): carga su módulo dos veces y todas las
pruebas fallan con "reading 'config'". Desde `C:\dev\albor` nunca falla (el vigía: 49 corridas, 0
fallas). Reproducido a voluntad con un script que lanza Vitest con cada ruta. Arreglo:
`npm test` pasa por `scripts/vitest.mjs`, que arranca Vitest con la letra en mayúscula; la caché
vuelve a estar encendida. **Usar siempre `npm test`**, no `npx vitest` (ese sigue fallando desde
"c:").
**Pruebas que corrí:** `npx tsc --noEmit` sin errores; `npm test` 6 archivos, 122 pasan, 3 todo
(desde "c:" y desde "C:"); `npm run build` bien; 100 semillas por tamaño sin errores.
**Pendientes para la etapa 2 (contrato, los aprueba el integrador al empezarla):**
`DefTerreno.aspecto` (color y relieve), `pixelAHex` en ApiHex, reglas de niebla para la UI.
**Etapa 3:** oro/cultura inicial, `rendimientoCasilla` con río +1 comida, unidades iniciales fuera de
vestigios/asentamientos/montaña, paleta de colores para pueblos repetidos (etapa 4).

## 2026-12-21 · arquitecto · Etapa 2 — contrato del mapa en pantalla
**Hice:** con OK del integrador (b1–b3, c3), formato sigue en 2. `types.ts`: `DefTerreno.aspecto?: AspectoTerreno` (`color` "#rrggbb"; `relieve` en radios de casilla, 0 = nivel del mar, rango −0,5..1,5, agua ≤ 0 < tierra), `ApiHex.pixelAHex(p, tamano)` (redondeo cúbico; ida y vuelta exacta, borde → una de las casillas, siempre la misma; no filtra mapa; sin -0), comentario de `versionFormato`. `contratos.md`: sección "Mapa en pantalla: render y UI" (un solo dueño del estado en la UI, qué importa render y ui, jugador de la pantalla, semilla `?semilla=` o `crypto`, config de la etapa, cámara en `inicio`, tabla de niebla 0/1/2, "lo recordado" = terreno/río/recurso, tarjeta, tabla de aspecto por banda, cómo tocar), regla de `versionFormato`, historial. `plan.md`: paso 0 (M ‖ D) y pruebas de P en la etapa 2.
**Pruebas que corrí:** `npm test` → 6 archivos, 122 pasan, 3 todo. `npx tsc --noEmit` → 2 errores esperados (guardias del contrato): `tests/hex.test.ts` falta `pixelAHex` en `hex.ts`; `tests/datos.test.ts` el esquema de claves no tiene `aspecto`. Se van con lo de motor y pruebas-balance.
**Necesito de otros:** motor: `pixelAHex` en `hex.ts`. datos-pueblos: `aspecto` en los 10 terrenos. pruebas-balance: `aspecto` en el esquema de `datos.test.ts` y sus reglas; pruebas de `pixelAHex`; prueba de imports de `src/render`. interfaz-arte: mapa, cámara, niebla y tarjeta según "Mapa en pantalla".
**Propuestas de cambio de contrato:** ninguna; para la UI de la etapa 2 el contrato alcanza.

## 2026-12-21 · datos-pueblos · Etapa 2, paso 0 — aspecto de los terrenos
**Hice:** `aspecto { color, relieve }` en los 10 terrenos de `src/data/terrenos.json` (paleta cálida de maqueta; la banda llano con 6 tonos distintos: verde claro, verde hoja, verde azulado, oliva turbio, arena, gris paja). Relieve: océano −0,35 < costa −0,10 < pantano 0,05 < pradera/desierto/tundra 0,12 < bosque/selva 0,15 < colinas 0,40 < montaña 0,90. `src/data/index.ts` ahora valida `aspecto` al cargar (color `#rrggbb` en minúsculas, relieve en −0,5..1,5, agua ≤ 0 < tierra).
**Pruebas que corrí:** `npx tsc --noEmit` → 1 error en `tests/datos.test.ts:47` (falta `aspecto` en el esquema de claves). `npm test` → 121 pasan, 1 falla: "sin claves desconocidas" marca `terrenos.*.aspecto` como clave desconocida (misma causa).
**Necesito de otros:** pruebas-balance: agregar `aspecto: { color: true, relieve: true }` al esquema de `DefTerreno` en `tests/datos.test.ts`.
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · motor · Etapa 2, paso 0 — pixelAHex
**Hice:** `pixelAHex(p, tamano)` en `src/engine/hex.ts` según `ApiHex`: fórmula inversa de `hexAPixel` (punta arriba), redondeo cúbico (se recalcula la coordenada que más se movió; empates con orden fijo q > r > s), `+ 0` final para no devolver -0, sin revisar el mapa. Comentario para Samir sobre el redondeo cúbico y la diferencia con `round()` de Python.
**Pruebas que corrí:** script aparte en el scratchpad (no en tests/): ida y vuelta de 117 128 casillas (q, r en −60..60, 8 tamaños de 0,001 a 1000) sin fallas ni -0; 200 000 puntos al azar dan siempre el centro más cercano; borde y vértice repetidos dan la misma casilla. `npx tsc --noEmit` → solo queda el error esperado de `tests/datos.test.ts` (`aspecto`); el de `hex.test.ts` desapareció. `npm test` → 121 pasan, 3 todo, 1 falla esperada en `datos.test.ts` (claves `aspecto`, trabajo de pruebas-balance).
**Necesito de otros:** pruebas-balance: pruebas oficiales de `pixelAHex` (ida y vuelta, puntos dentro, bordes, sin -0).
**Propuestas de cambio de contrato:** ninguna

## 2026-12-21 · pruebas-balance · Etapa 2, paso 3 — pixelAHex, aspecto y reglas del render
**Hice:** `tests/datos.test.ts`: `aspecto` en el esquema de `DefTerreno` (arregla el error de tsc) y su validación (color "#rrggbb" minúsculas, relieve en −0,5..1,5, agua ≤ 0 < tierra) con prueba del propio revisor. `tests/hex.test.ts`: `pixelAHex` — ida y vuelta en las 576 casillas de 24×24 con 7 tamaños (0,1 a 1000) y fuera del mapa; 4 puntos por casilla y tamaño sorteados con `aleatorio.ts` (semilla 7) a < 0,85 de la apotema; puntos al 99,9 % del borde; mitades de lado y vértices (misma respuesta al repetir y una de las 2 o 3 casillas que los tocan); nunca −0. Nuevo `tests/reglas-render.test.ts`: lista blanca de imports de `src/render` (types, hex, niebla, three, src/render) y de `src/ui`+`main.ts` (además motor.ts, data/index.ts, .css); búsqueda de escrituras en el estado (raíces `estado`, `datos` y nombres declarados con tipos del estado; límites documentados en el archivo: alias sin tipo, desestructurar, funciones que mutan → eso lo cubre tsc con `SoloLectura`); sin `Math.random`. `limpiarCodigo` pasó a `tests/utiles/codigo.ts` (lo comparten reglas-motor y reglas-render).
**Pruebas que corrí:** `npm test` → 148 pasan, 1 falla, 3 todo. `npx tsc --noEmit` → sin errores.
**Fallas encontradas:** `tests/reglas-render.test.ts` "encuentra archivos .ts en src/ui" — `src/ui/` todavía no tiene ningún .ts (solo `estilos.css`); es la guardia contra pasar en vacío, debe ponerse verde cuando interfaz-arte agregue la tarjeta — interfaz-arte. Los 4 archivos nuevos de `src/render` ya cumplen las reglas.
**Necesito de otros:** integrador: volver a correr `npm test` cuando interfaz-arte termine. Medición manual de fps en el iPad sigue pendiente (Samir).

## 2026-12-21 · interfaz-arte · Etapa 2, pasos 1 y 2 — mapa 3D, cámara táctil y tarjeta
**Hice:** `src/ui/partida.ts` es el único lugar que guarda la partida (semilla de `?semilla=` o `crypto.getRandomValues`, `?tamano=pequeno`, config de la etapa). `src/render/`: `escena.ts` (luz de atardecer, sin sombras, pixel ratio ≤ 2, dibuja solo cuando algo cambia), `camara.ts` (límites del mapa, zoom 5..mapa entero, inclinación según zoom), `mapa3d.ts` (casillas en `InstancedMesh` con altura = relieve × tamaño, agua transparente al nivel del mar, ríos como franjas azules, recursos como gemas por categoría, chozas de asentamiento y piedras de vestigio solo con niebla 2, unidades, bandera de inicio, mesa debajo, anillo de selección), `aspecto.ts` (lee `aspecto` con la tabla por banda de respaldo; niebla 0 = mismo color y relieve; niebla 1 apagada; variación de tono por índice+semilla, sin Math.random). `src/ui/`: `gestos.ts` (pointer events: 1 dedo arrastra, 2 pellizcan, tocar < 10 px selecciona, rueda del ratón), `tarjeta.ts` (contenido según el contrato, botón × de 44 px, respeta zona segura, sigue a la casilla), `fps.ts` (`?fps=1`, dibuja todos los cuadros y muestra fps y peor cuadro). Se borró `escenaDemo.ts`.
**Pruebas que corrí:** `npx tsc --noEmit` sin errores · `npm test` 149 pasan, 3 todo (la guardia de `src/ui` ya está verde) · `npm run build` ok, rutas `./`. Captura con Chrome sin pantalla: mapa, niebla, agua, río, recursos y bandera se ven.
**Cómo probarlo en el iPad:** `npm run dev -- --host` → `http://IP:5173/?semilla=42` (mismo mapa siempre) y `...?semilla=42&fps=1` para medir. Arrastrar, pellizcar, tocar casillas vistas (tarjeta) y tocar niebla (se cierra).
**Pasa a la etapa 6 (colchón):** agua animada, árboles en bosque/selva, sombras, canto de mesa más trabajado.
**Necesito de otros:** Samir: medir fps en el iPad con `?fps=1` en el mapa mediano y opinar del color de la niebla (marrón grisáceo).
**Propuestas de cambio de contrato:** para los árboles (etapa 6) sin escribir ids de terreno en el render: un campo opcional `aspecto.decoracion?: 'arboles' | 'palmeras' | 'rocas'`.

## 2026-12-21 · interfaz-arte · Etapa 2 — ajustes de rendimiento y 3 nieblas a elegir
**Hice:** Rendimiento: sin suavizado (MSAA) cuando el pixel ratio es 2 (era el mayor costo de llenado; `?aa=1|0` lo fuerza); pixel ratio automático que baja de 2 a 1.5 si 60 cuadros seguidos promedian < 55 fps (nunca sube; `?dpr=1|1.5|2` lo fija); el agua ya no es una tapa transparente encima (dos capas): la casilla sube al nivel del mar con el color mezclado, así el iPad no dibuja dos veces cada píxel de mar; prisma de casilla propio sin tapa de abajo (16 triángulos en vez de 24); un solo material Lambert compartido. `?fps=1` muestra además llamadas, triángulos, dpr y aa; `?vista=mapa` empieza alejado. Niebla: `?niebla=1` azul pizarra (por defecto), `2` casi negro con borde tostado según distancia a lo explorado, `3` bruma gris azulada a relieve 0.5. Niebla 1 (vista antes) sin cambios.
**Cifras (Chrome sin pantalla, semilla 42, vista inicial):** antes 5 llamadas · 13.9 mil triángulos; después 5 llamadas · 9.3 mil (semilla 7 con mar: 7 llamadas antes eran 8). Las llamadas ya eran pocas: el cuello en el iPad es el llenado (dpr 2 + MSAA + agua transparente).
**Pruebas que corrí:** `npx tsc --noEmit` sin errores · `npm test` 149 pasan, 3 todo · `npm run build` ok.
**Cómo probarlo en el iPad:** `npm run dev -- --host` → `?semilla=42&fps=1` (automático), luego `&dpr=2`, `&dpr=1.5`, `&dpr=2&aa=1` para comparar fps; `&vista=mapa` para el peor caso. Nieblas: `?semilla=42&niebla=1`, `=2`, `=3`.
**Necesito de otros:** Samir: elegir niebla y anotar fps de cada URL.
**Propuestas de cambio de contrato:** si gana la niebla 2, aclarar en "Mapa en pantalla" que el color de la niebla 0 puede variar solo según la distancia a lo explorado (no delata terreno).

## 2026-12-21 · integrador · Etapa 2 — cierre
**Prueba de Samir en el iPad:** 60 fps en el mapa mediano tras los ajustes (antes 50). Eligió la
niebla 1 (azul pizarra), que ya es la de por defecto. La bandera queda simple hasta la etapa 4.
Empezar viendo solo radio 2 le parece bien.
**Pruebas que corrí:** `npx tsc --noEmit` sin errores; `npm test` 149 pasan, 3 todo; `npm run build` bien.
**Contratos:** sin cambios después de la revisión del arquitecto de esta etapa; el render cumple
las reglas (imports, solo lectura, sin Math.random), cubiertas por `tests/reglas-render.test.ts`.
**Pendientes:** etapa 4: bandera y aspecto por pueblo. Etapa 6: agua animada, árboles, sombras,
mesa más trabajada; propuesta `aspecto.decoracion` ('arboles' | 'palmeras' | 'rocas') para los
árboles sin ids de terreno en el render (decidir en la etapa 6).

## 2026-12-21 · arquitecto · Etapa 3 — contrato formato 3 (turnos y ciudades)
**Hice:** con OK previo del integrador. `types.ts` (solo tipos): `AsentamientoLibre.vida`; eventos `ingresos`, `unidad-movida`, `ciudad-especializada`, `turno-iniciado` sin ingreso; previsión con `fuerzaAtacante`/`fuerzaDefensor`/`atacanteAvanza`; `ReglasGenerales` + `oroInicial`, `culturaInicial`, `rendimientoRio`, `rendimientoCiudadBase`, `rendimientoPorHabitante`, `poblacionInicialCiudad`, `distanciaMinimaCiudades`, `distanciaSumarAsentamiento`, `vidaAsentamiento`, `visionCiudad`, `curacion`, `unidadCompradaPuedeActuar`, `mejorasCuentanComoCompra`; `ReglasCombate`; `ApiRendimiento` + `RendimientoCiudad` (`src/engine/rendimiento.ts`); config de 1 a 1+rivales jugadores. `contratos.md`: sección "Turnos y ciudades" (cuentas sin `Math.exp`, efectos de jugador/ciudad, rendimiento, cierre del turno en orden exacto, fin al límite y `puntos`, unidades iniciales, mover, vestigios, fundar, compras, frontera, especializar, investigar, sumar, fórmula de combate, niebla, `accionesValidas` y uso en la UI, mínimo de datos) e historial. `plan.md`: etapa 3 con orden de motor y reparto.
**Pruebas que corrí:** `npx tsc --noEmit` → 4 errores esperados (se van con el trabajo de otros): `src/data/index.ts:95` y `:111` (faltan reglas nuevas en `reglas.json`), `src/engine/generador.ts:518` (falta `vida` en asentamientos), `tests/datos.test.ts:83` (esquema de reglas). `npm test` → 7 archivos, 149 pasan, 3 todo (`tests/mapa.test.ts:91` pedirá formato 3 cuando motor suba la versión).
**Necesito de otros:** datos-pueblos: reglas nuevas, unidades, edificios, especializaciones, 4 tecnologías + eras, plantilla real. Motor: pasos 1a–1j y 2 del plan. Pruebas-balance: esquemas y formato 3, `rendimiento.ts` en imports de `src/ui`. Interfaz-arte: paso 3 según "accionesValidas y lo que usa la UI".
**Preguntas para Samir (provisionales en el contrato):** P-1 casillas trabajadas automáticas · P-2 sin consumo de comida · P-3 una unidad por casilla · P-4 unidad comprada sin mover ese turno · P-5 mejoras fuera del límite de compras · P-6 heridas bajan la fuerza (hasta −50 %) · P-7 curación 10/20 · P-8 a distancia no captura · P-9 cuerpo a cuerpo avanza y captura asentamientos · P-10 fundar en llano/colina a ≥3 · P-11 sumar con una unidad al lado · P-12 colono + guerrero al inicio · P-13 cambiar investigación no pierde ciencia · P-14 sin mantenimiento · P-15 reglas menores (siempre un paso, atacar gasta el movimiento, explorador y colono no atacan, colono atacado se pierde, empate a 0 deja al atacante en 1).
**Propuestas de cambio de contrato:** ninguna fuera de lo aplicado; ajustes según respondan P-1…P-15.
**Actualización (respuestas de Samir, 21 dic):** P-1…P-15 decididas; cambios: se funda también en montaña (P-10) y colono/explorador atacan con su fuerza baja (P-15; `fuerza ≥ 1` en datos). `contratos.md`, `plan.md` ("Decisiones tomadas") y comentario de `DefUnidad.fuerza` al día. `tsc`: los mismos 4 errores esperados; `npm test`: 149 pasan, 3 todo.

## 2026-12-21 · datos-pueblos · Etapa 3, paso 1 — reglas, unidades, edificios, especializaciones, tronco de las Aldeas
**Hice:** `reglas.json` con todos los campos nuevos de `ReglasGenerales` y `ReglasCombate`; nuevos `unidades.json` (colono 2/2 mov/60 oro, explorador 5/3/30, guerrero 12/2/40, arquero 7 y 12 a distancia, alcance 2, 2/55), `edificios.json` (monumento "Piedra de los Relatos" +2 cultura 40, granero +2 comida 50, biblioteca "Casa de las Tablillas" +2 ciencia 60, muralla +6 defensa 60), `especializaciones.json` (forja y academia, niveles 3/5/7, solo efectos de ciudad), `tecnologias-tronco.json` (El Fogón Común 20 = inicial → monumento; Surcos y Semillas 30 → granero; Marcas en el Barro 40 → biblioteca; Vigías y Cercos 40 → arquero y muralla; las 3 piden el Fogón), `eras.json` (4, orden 1..4). Plantilla: `tecnologiaInicial: "fogon-comun"`, `unidadesIniciales: ["colono", "guerrero"]`. `index.ts` arma todo y valida uniones (clase, era, capa, especialización, vía, `apareceCon`) y cada `Efecto` campo por campo, sin `any` ni casts.
**Lógica de los números (se ajustan en la etapa 5):** ciudad base {comida 1, oro 3, ciencia 2, cultura 1} + por habitante {oro 1, ciencia 1}; `comidaParaCrecer` sube a 15 + 6×pob (con 10 + 5 el nivel 3, población 5, llegaba hacia el turno 13; así, hacia el 19-20). Oro: ~5/turno con una ciudad y ~12-15 con dos o tres → algo de 30-60 cada 2-3 turnos; `oroInicial` 40 da para un guerrero o explorador ya, el colono hacia el turno 4-5. Ciencia 3-6/turno → el tronco de las Aldeas (110) cae hacia el turno 20-25. Cultura 1 (+2 con monumento) → radio 2 (30) hacia el turno 10-15; sumar asentamiento 60 de cultura o 100 de oro. Combate: guerrero 12 contra asentamiento 8 (vida 100, cura 10) lo toma solo en ~4 turnos y queda casi muerto; con un arquero, en 2-3. Ciudad: 10 + 1×población, cura 20.
**Ids pendientes:** `explorador` queda resuelto; `plantilla-inicial` ya no se usa (es `fogon-comun`). Siguen hasta la etapa 4: `mecanica-celeste` (Horizonte) y `plantilla-cumbre`.
**Pruebas que corrí:** `npx tsc --noEmit` → sin errores en `src/data`; quedan los 2 de otros (`src/engine/generador.ts:518`, `vida` de asentamientos; `tests/datos.test.ts:83`, esquema de reglas). `npm test` → 146 pasan, 3 fallan, 3 todo: `datos.test.ts` "sin claves desconocidas" (las claves nuevas de reglas) y `mapa.test.ts:110` ×2 (espera `tecnologiasConocidas` vacío; ahora es `["fogon-comun"]`). Script de referencias cruzadas en el scratchpad (requiereTecnologia ↔ desbloquea, ids únicos, fuerzas, niveles, costos por era): sin fallas.
**Necesito de otros:** pruebas-balance: esquema de reglas nuevas, esquemas y validación de unidades/edificios/tecnologías/especializaciones/eras, quitar la tolerancia de `mapa.test.ts:110` y el `it.todo` del explorador. Motor: `vida` de asentamientos.
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · motor · Etapa 3, pasos 1a–1j y 2 — turnos, ciudades, combate e investigar
**Hice:** formato 3 en `src/engine/`: `partida.ts` (crearPartida: 1..1+rivales, oro/cultura inicial, colono+guerrero con la regla de casilla, niebla inicial + visión), `generador.ts` (vida de asentamientos), `rendimiento.ts` (`ApiRendimiento` exacta), `vision.ts` (niebla tras cada acción, 2→1), `turno.ts` (cierre en el orden del contrato, `RegistroTurno`, `puntos`, fin al límite y por eliminación), `combate.ts` (`calcularCombate` = preverCombate = atacar), `acciones/` (mover con camino del contrato y vestigios, fundar, 3 compras, frontera, especializar, investigar, sumar, `index.ts` con aplicarAccion y accionesValidas filtradas por el mismo `validar`), `comun.ts`, `util.ts` (`redondear`). `motor.ts` solo conecta; sugerirInvestigacion y progresoVictorias lanzan "Pendiente: etapa 4/5".
**Decisiones mínimas (contrato callado):** unidad del vestigio y unidad inicial no caen en ciudad de otro jugador; en el vestigio la unidad ya está en su destino al repartir (el explorador no cae encima); `unidad-movida` va antes de los `vestigio-encontrado`; `turnosParaCrecer` ≥ 1; investigar la misma que ya se investiga → rechazo ("Ya estás investigando…"); mover al lugar donde está → rechazo; ciudad sin nombres en datos → "Ciudad N"; naval → rechazo "etapa 4"; `fuerzaMilitar` queda con decimales (fórmula sin redondeo).
**Pruebas que corrí:** `npx tsc --noEmit` → solo `tests/datos.test.ts:83` (esquema de reglas). `npm test` → 144 pasan, 5 fallan, 3 todo; las 5 esperan formato 2: `datos.test.ts` claves nuevas; `mapa.test.ts` `versionFormato` 2, `tecnologiasConocidas: []` (ahora existe `fogon-comun`) y niebla inicial sin la visión de las unidades (paso 9). Scratchpad: 50 partidas de 1 jugador en pequeño, acciones al azar con semilla (aleatorio.ts) hasta el turno 40, revisando en cada paso que TODA acción de accionesValidas da ok, muestras fuera de la lista dan ok: false, entrada congelada a fondo sin cambios, JSON ida y vuelta, previsto = evento = estado en cada ataque, misma semilla = misma partida (5 repetidas): sin fallas. Una partida tarda ~0,5 s (6 s revisando todas las acciones). Escenarios de combate a mano (2 jugadores en guerra editando una copia): unidad, heridas, ambos a 0, arquero, captura de ciudad, unidad que cae en ciudad: todo coincide.
**Necesito de otros:** pruebas-balance: pasar `mapa.test.ts` a formato 3 (versión 3, tecnología inicial, niebla inicial = radio ∪ visión de unidades) y el esquema de reglas de `datos.test.ts`.
**Propuestas de cambio de contrato:** escribir en contratos.md las decisiones mínimas de arriba; `fuerzaMilitar` ¿redondear(×10)/10 como las fuerzas? Ningún número de `reglas.json` hace injugable la partida; al azar se llega a 1–2 ciudades y las 4 tecnologías (130 de ciencia) se acaban hacia la mitad, luego la ciencia no tiene destino hasta la etapa 4.

## 2026-12-21 · arquitecto · Etapa 3 — decisiones mínimas de motor al contrato y revisión
**Hice:** con OK del integrador, en `contratos.md` ("Turnos y ciudades"): unidad inicial o de vestigio nunca en ciudad ajena; al moverse la unidad queda en su destino antes de repartir vestigios y `unidad-movida` va antes de los `vestigio-encontrado`; `turnosParaCrecer` = `max(1, techo)` o `null`; rechazos de investigar la misma, mover a la misma casilla y navales ("Los barcos llegan en la etapa 4."); nombre de resguardo "Ciudad {k+1}"; `fuerzaMilitar` = `redondear(S×10)/10`. Historial: "3 (sin cambio)". `types.ts`: solo comentarios de `fuerzaMilitar` y `turnosParaCrecer`. `plan.md`: paso 2b de motor.
**Revisión de `src/engine` contra "Turnos y ciudades" e invariantes:** cierre del turno, rendimiento, niebla, mover, vestigios, fundar, compras, frontera, especializar, investigar, sumar, combate y orden de `accionesValidas` cumplen. Único incumplimiento: `turno.ts:60/69` `fuerzaMilitar` sin redondear (motor, ya aprobado). Riesgos menores, no incumplimientos: `acciones/index.ts:47` lista fija `['academia','forja']` (si crece la unión `Especializacion`, tsc no avisa); `combate.ts:245` el `unidad-subio-rango` del atacante lleva el lugar previo al avance.
**Pruebas que corrí:** `npx tsc --noEmit` → solo `tests/datos.test.ts:83` (esquema de reglas, de pruebas-balance). `npm test` no (pruebas-balance trabaja en paralelo).
**Necesito de otros:** motor: redondeo de `fuerzaMilitar`. Pruebas-balance: el esquema de `datos.test.ts:83`.
**Propuestas de cambio de contrato:** aclarar si una ciudad **capturada** a otro jugador cuenta como `capitalOriginal` del captor cuando este aún no tiene (hoy el contrato calla y el motor no la asigna; solo la fundada o sumada).

## 2026-12-21 · motor · Etapa 3, paso 2b — ajustes tras la revisión
**Hice:** `turno.ts` `fuerzaMilitar` = `redondear(S×10)/10` (suma sin redondear y redondeo al final); `acciones/index.ts` las especializaciones salen de un `Record<Especializacion, true>` con `satisfies` (tsc avisa si la unión crece), en orden alfabético; `combate.ts` el atacante avanza antes de ganar experiencia, así `unidad-subio-rango` lleva la casilla final. Capturar una ciudad no toca `capitalOriginal`; solo `crearCiudad` lo pone si es null (fundar, sumar o asentamiento vencido).

## 2026-12-21 · interfaz-arte · Etapa 3 — partida jugable en pantalla
**Hice:** partida de 1 jugador (pequeño por defecto, `victoriasActivas: ['puntuacion']`), `src/ui/partida.ts` es el único lugar del estado (`enviar` lo reemplaza; si se rechaza, aviso con el motivo). 3D: siluetas por clase (colono con atado, explorador con sombrero y bastón, guerrero con escudo y lanza, arquero con capucha y arco) sobre ficha (clara = aún puede actuar), barras de vida, ciudades con 2+nivel casas, techo según `aspecto.techo`, torre en la capital, muralla, fronteras con el color del dueño, resaltes de mover/atacar/casillas trabajadas; geometrías compartidas e InstancedMesh (10–14 llamadas de dibujo en mediano). UI: línea de recursos con "+N" y turno, tarjetas de casilla/unidad/ciudad/previsión (todo de `accionesValidas`, `preverCombate`, `rendimientoCiudad`, `costoCompra`; botón apagado se puede tocar y dice por qué), investigación a pantalla completa, botón Terminar turno + Siguiente unidad, avisos uno a la vez, letreros de ciudades, pantalla final con puntos y Nueva partida.
**Pruebas que corrí:** `npm test` 214 pasan; `npx vite build` ok; `npx tsc --noEmit` solo falla en `tests/combate.test.ts` (5 errores TS7024, archivo nuevo de pruebas-balance, no mío). En Chrome sin pantalla (semilla 42): fundar, comprar, investigar, mover y 40 turnos hasta el final y Nueva partida, sin errores en consola.
**Cómo probarlo en el iPad:** `npm run dev -- --host` → "Siguiente unidad" o tocar el colono → Fundar ciudad → tocar la ciudad y comprar → tocar Ciencia y elegir → mover el guerrero (casillas claras) junto a un asentamiento y tocarlo (rojo) para ver la previsión → terminar turnos hasta el 40. `?fps=1` para medir.
**Necesito de otros:** pruebas-balance: arreglar los tipos de `tests/combate.test.ts` (si no, `npm run build` falla en tsc). Datos: el color de "plantilla" (#8a8a8a) hace las piezas grises y apagadas.
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · pruebas-balance · Etapa 3, paso 4 — pruebas de turnos, ciudades y combate
**Hice:** al día `datos.test.ts` (esquemas de reglas nuevas, `ReglasCombate`, unidades, edificios, tecnologías, especializaciones, eras; revisor de `Efecto` por tipo con ámbito ciudad; `desbloquea` ⇔ `requiereTecnologia` en los dos sentidos; tronco de 4 con la inicial; fuerza ≥ 1 y colono < explorador < guerrero; niveles = `nivelesEspecializacion`; P-n en `reglas.json`; quité el `it.todo` del explorador) y `mapa.test.ts` (formato 3, tecnología inicial, oro/cultura, unidades iniciales con su regla de casilla, niebla = radio ∪ visión, partida de 1 jugador). Nuevos: `combate.test.ts` (fórmula del contrato escrita aparte vs `preverCombate`, y previsto = ocurrido: heridas, terreno, rango, ambos a 0, a distancia sin captura, captura de asentamiento y de ciudad, unidad en ciudad, colono perdido, colono/explorador atacan, experiencia y rango, rechazos), `turno.test.ts` (orden del cierre, ingresos, crecer y niveles, especializar, curación 10/20, asentamientos por ronda, investigar sin perder progreso, orden de jugadores, eliminado, fin al límite, empate, 'ganada', puntos, `RegistroTurno` con `fuerzaMilitar` a 1 decimal, frontera), `acciones.test.ts` (mover con la búsqueda del contrato escrita aparte, P-3/P-15, vestigios, niebla 2→1, fundar en montaña sí y agua no, distancia ≥ 3, compras y su límite, mejoras fuera del límite, sumar, `ApiRendimiento` y río +1), `partida-completa.test.ts` (3 partidas de 1 jugador a 40 turnos, 1 de 2 jugadores en guerra y 4 escaramuzas armadas, con azar de `aleatorio.ts`: listadas ⇔ aceptadas, orden de `accionesValidas`, muestras no listadas rechazadas, entrada congelada, JSON ida y vuelta, niebla, invariantes, previsto = ocurrido, repetición = mismo estado; ~7 s). Ayudas en `tests/utiles/partidas.ts` y `revisar.ts`. `reglas-motor`: prohíbe `Math.exp/pow/log*` y `**` (sin excepciones: generador.ts y hex.ts no los usan; `Math.sqrt` de hex.ts se permite). `reglas-render`: `rendimiento.ts` permitido en `src/ui`, no en `src/render`.
**Pruebas que corrí:** `npm test` → 11 archivos, 284 pasan, 0 fallan, 2 todo (etapa 4); ~9 s. `npx tsc --noEmit` → sin errores.
**Fallas encontradas:** ninguna en código ajeno.
**Necesito de otros:** nada. (Nota: el chequeo de "todas las acciones listadas se aceptan" va completo cada 150 pasos y por muestra el resto, para que el archivo no tarde 20 s.)

## 2026-12-21 · integrador · Etapa 3 — pasos 1-4 integrados
**Hice:** revisé y commiteé motor (ajustes 2b), interfaz-arte (partida jugable en pantalla) y
pruebas-balance (284 pruebas). Decisión del integrador: una ciudad capturada a otro jugador nunca
pasa a ser capitalOriginal; un asentamiento libre vencido sí puede serlo si el jugador aún no
tenía capital (cuenta como sumado). Falta anotarlo en contratos.md al cierre.
**Pruebas que corrí:** `npx tsc --noEmit` sin errores; `npm test` 11 archivos, 284 pasan, 2 todo;
`npm run build` bien.
**Pendiente para cerrar la etapa:** Samir juega 40 turnos en el iPad. Ajustes de UI vistos en
capturas: la tarjeta de ciudad tapa "Siguiente unidad"; los avisos se montan sobre la tarjeta.

**Ajuste (integrador):** color del pueblo de prueba "plantilla" #8a8a8a → #9b4fd1 (violeta), a pedido de Samir; los pueblos reales llegan en la etapa 4.

## 2026-12-21 · integrador · Etapa 3 — cierre
**Prueba de Samir en el iPad:** partida de 1 jugador jugada; "funciona bien".
**Pruebas que corrí:** `npx tsc --noEmit` sin errores; `npm test` 11 archivos, 284 pasan, 2 todo;
`npm run build` bien.
**Pendientes que pasan a la etapa 4:** arquitecto anota en contratos.md la regla de capitalOriginal
(ciudad capturada nunca; asentamiento vencido sí si no había capital). UI: la tarjeta de ciudad
tapa "Siguiente unidad" y los avisos se montan sobre la tarjeta (ajuste chico). Las 4 tecnologías
se acaban antes del turno 40 (se resuelve con el árbol completo de la etapa 4).

## 2026-12-21 · interfaz-arte · Etapa 4 — ajuste: tarjetas y avisos no se tapan
**Hice:** `tarjeta.ts` limita alto y posición para no bajar de la franja de los botones de turno ni del aviso (se desplaza con el dedo si no cabe); avisos abajo a la izquierda de los botones, centrados en ese hueco (`avisos.ts` mide `.zona-turno`, avisa para recolocar la tarjeta); contador de fps arriba a la izquierda.
**Pruebas que corrí:** `npx tsc --noEmit` sin errores; `npm test` todo pasa; `npm run build` bien. Chrome sin pantalla 1180×820 y 820×1180: tarjeta de ciudad + aviso sin choques con botones, aviso ni recursos.
**Cómo probarlo en el iPad:** fundar, tocar la ciudad y tocar una compra apagada: el aviso sale abajo a la izquierda, la tarjeta termina sobre "Siguiente unidad"; girar el iPad y repetir.
**Necesito de otros:** nada. **Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · arquitecto · Etapa 4 — contrato formato 4 (investigación y pueblos)
**Hice:** con OK previo del integrador (lo técnico). `types.ts` (solo tipos): `Jugador.inspiraciones` (formato 4), evento `inspiracion`, `CondicionAparicion` con listas, `Efecto` + `movimiento-terreno`/`defensa-terreno`/`movimiento-extra`/`curacion-extra`/`puntos` y − `unidad-naval-inicial`, `DefPueblo` + `tecnologiaOrigen?`/`coloresAlternos?`/`nombresAlternos?`/`soloPruebas?`/`aspecto.emblema?`, `ArchivoPueblo`, `ApiInvestigacion`/`InfoTecnologia`/`EstadoTecnologia`, comentario de `capitalOriginal`. `contratos.md`: regla de `capitalOriginal`; sección "Investigación y pueblos" (forma de las 3 capas, árbol del jugador, 7 pasos de `investigar` con motivos, aparición con niebla ≥ 1, inspiración con costo en enteros, requisito de recurso, barcos, efectos nuevos, pueblos repetidos, consejero con tabla de puntajes y motivos, cumbre, UI, mínimo de datos) e historial. `plan.md`: etapa 4 con reparto y orden; 2 decisiones nuevas.
**Pruebas que corrí:** `npx tsc --noEmit` → 8 errores esperados: `src/data/index.ts:198` (`unidad-naval-inicial`), `:248` y `:249` (`terreno`/`recurso` → listas), `src/engine/partida.ts:110` (falta `inspiraciones`), `src/ui/textos.ts:105` (switch de eventos sin `inspiracion`), `tests/datos.test.ts:80` (esquema de `DefPueblo`), `:441` y `:444` (efectos). `npm test` → 11 archivos, 284 pasan, 2 todo.
**Necesito de otros:** datos-pueblos, motor, interfaz-arte y pruebas-balance: lo de la etapa 4 en `plan.md`.
**Preguntas para Samir (provisionales en el contrato):** P4-1 inspiración permanente al controlar el recurso · P4-2 recurso estratégico solo al elegir, en territorio sin mejora, nunca en tronco ni propio · P4-3 cumbre = efecto fuerte + 50 puntos · P4-4 barcos solo por agua, sin embarcar, Avelí con canoa inicial · P4-5 las eras no bloquean · P4-6 ramas ocultas no se ven (solo "quedan N") · P4-7 elegir pueblo al empezar · P4-8 doctrinas fuera de la etapa 4.
**Propuestas de cambio de contrato:** ninguna fuera de lo aplicado; ajustes según respondan P4-1…P4-8.
