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
