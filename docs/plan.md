# Plan de la versión web de Albor (MVP)

Mantiene: **arquitecto** (con OK del integrador). Fuente: `docs/diseno.md`. Última revisión: 2026-12-21.

**Ritmo:** ~7 h por semana (1 a 1,5 h al día, 5 días). **Libres:** 24, 25 y 31 dic, 1 ene.
**Hito:** versión web jugable el **11 abr 2027**. Si el semestre empieza antes, se estiran las
etapas 5 y 6 al mismo ritmo: cambia la fecha, no el orden.

**Agentes:** arquitecto (A) · motor (M) · datos-pueblos (D) · ia-rivales (IA) · interfaz-arte (UI) ·
pruebas-balance (P) · integrador (I, sesión principal: reparte, revisa, corre todo y hace commits).
"‖" = va en paralelo. Toda etapa cierra con: P corre todo → A revisa contratos → I marca la casilla.

## Resumen

| Estado | Etapa | Fechas | Se entrega |
| --- | --- | --- | --- |
| [ ] | 0. Preparar la web | 22–28 dic 2026 | Proyecto Vite+TS, un hexágono 3D publicado y en la pantalla de inicio del iPad |
| [ ] | 1. Motor | 29 dic 2026 – 10 ene 2027 | Mapa hex con semilla, terrenos y recursos; consola con Node |
| [ ] | 2. Mapa en pantalla (liviana) | 11–24 ene 2027 | Mapa 3D, cámara con los dedos, tocar casilla → tarjeta |
| [ ] | 3. Turnos y ciudades | 25 ene – 14 feb 2027 | Unidades, combate previsto, ciudades, compras, terminar turno |
| [ ] | 4. Investigación y pueblos | 15 feb – 7 mar 2027 | Árbol completo en datos, aparición, inspiración, consejero |
| [ ] | 5. Rivales y victorias | 8–28 mar 2027 | IA, guerra y paz, 3 victorias, simulador CSV |
| [ ] | 6. Pulir y crónica | 29 mar – 11 abr 2027 | Crónica con gráficas, guardado, partida completa en el iPad |

---

## Etapa 0 — Preparar la web (22–28 dic 2026) [ ]

Hecho hoy (21 dic): primer borrador de contratos (`src/engine/types.ts`, `docs/contratos.md`) y este plan.

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | Samir | Instalar WSL (en esta PC **no está instalado**) y Node; elegir dónde vive el repo (ver riesgos f, g) |
| 2 | I | `package.json` con Vite, TypeScript, Three.js, Vitest; `tsconfig` estricto; `vite.config.ts` con `base: './'`; scripts `dev`, `build`, `test`, `sim` |
| 3 | UI ‖ P | UI: `index.html` + un prisma hexagonal low-poly que gira, `manifest.webmanifest`, ícono hecho con código. P: prueba de humo de Vitest y prueba "el motor no importa DOM/Three ni usa Math.random" |
| 4 | I | Publicación estática en GitHub Pages (Actions oficiales, sin dependencias nuevas) |

**Cierra con:** `npx tsc --noEmit` sin errores · `npm test` verde · `npm run build` da `dist/` con rutas relativas.

**Probar en el iPad** (terminal de WSL):
```bash
# una sola vez (PowerShell como administrador): wsl --install   → reiniciar, crear usuario Ubuntu
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash   # revisar versión actual
nvm install --lts && node -v
cd ~/albor && npm install
npm run dev -- --host        # muestra "Network: http://192.168.x.x:5173"
```
- Safari del iPad (misma Wi-Fi) → esa dirección. WSL2 usa una red propia: si no abre, activar en
  `C:\Users\<usuario>\.wslconfig` `[wsl2]` `networkingMode=mirrored`, `wsl --shutdown`, y permitir el
  puerto 5173 en el firewall de Windows; usar entonces la IP de Windows (`ipconfig`).
- Publicado: `https://<usuario>.github.io/albor/` → Compartir → **Agregar a pantalla de inicio** → abrir
  desde el ícono: debe verse a pantalla completa, sin zoom ni rebote.

## Etapa 1 — Motor (29 dic 2026 – 10 ene 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | M ‖ D | M: `hex.ts` (vecinos, distancia, anillos, índice↔hex, hex→píxel), `aleatorio.ts` (mulberry32 sobre `estado.rng`), generador de mapa por semilla, `crearMotor`/`crearPartida` con terreno, ríos, recursos, vestigios, asentamientos libres y posiciones de inicio. D: `terrenos.json`, `recursos.json`, `mejoras.json`, `reglas.json` y `plantilla-pueblo.json` |
| 2 | M | Niebla inicial por jugador; script de consola que imprime el mapa en texto (cómo correr TS en Node: ver riesgo j) |
| 3 | P | Pruebas: hex, misma semilla = mismo mapa, otra semilla = otro, JSON ida y vuelta, ids de datos válidos |
| 4 | A | Revisión de contratos (primer uso real de `types.ts`) |

**Cierra con:** pruebas verdes; 100 semillas generan mapas válidos (cada jugador con terreno de origen,
sin inicios a menos de N casillas).
**Probar:** en WSL `npm test` y el script de consola; en el iPad todavía no hay nada nuevo que ver.

## Etapa 2 — Mapa en pantalla, versión liviana (11–24 ene 2027) [ ]

Choca con las semanas fuertes de la tienda (11–31 ene): se reduce el alcance (ver riesgo c).

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | UI | `src/render/`: casillas con `InstancedMesh`, altura por terreno, agua simple, luz de atardecer, borde de mesa; pixel ratio máx. 2 |
| 2 | UI | Táctil con pointer events: arrastrar = cámara, pellizcar = zoom, tocar = seleccionar → tarjeta de casilla (terreno, recurso) |
| 3 | P | Prueba de que `src/render` no importa nada que escriba el estado; medición manual de fps |
| — | Colchón | Si falta tiempo: agua animada, árboles y borde de mesa pasan a la etapa 6 |

**Cierra con:** mapa mediano (24×24) a ~60 fps en el iPad; build estático funciona.
**Probar:** `npm run dev -- --host` → Safari; arrastrar, pellizcar, tocar casillas. Publicar a Pages.

## Etapa 3 — Turnos y ciudades (25 ene – 14 feb 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | M ‖ D | M: `aplicarAccion`/`accionesValidas` para mover, atacar (`preverCombate`), fundar, comprar unidad/edificio/mejora, expandir frontera, especializar, terminar turno; ingresos, crecimiento, niveles, radio 1→2→3, vestigios, asentamientos libres. D: `unidades.json`, `edificios.json`, `especializaciones.json` (Forja y Academia) y la **era de las Aldeas del tronco** (4 tecnologías) |
| 2 | M | Acción `investigar` mínima: barra de ciencia y desbloqueos (sin aparición, inspiración ni consejero) |
| 3 | UI | Línea de oro/ciencia/cultura, tarjetas de ciudad y unidad, botón grande de terminar turno, previsión de combate antes de atacar, lista simple de investigación |
| 4 | P | Pruebas: previsto = ocurrido, crecimiento, especialización a nivel 3, compras, determinismo con acciones repetidas, el estado no se muta |

**Árbol mínimo ya aquí:** sí. Comprar unidades y edificios depende de `requiereTecnologia`, y la ciencia
es uno de los 3 números globales; si no hay nada que investigar, ese número no sirve hasta marzo.
Con solo 4 tecnologías del tronco se prueba temprano el contrato de `investigar` y la etapa 4
solo suma contenido y reglas (aparición, inspiración, requisitos, consejero), no plomería.

**Cierra con:** partida de 1 jugador (sin rivales) que se juega 40 turnos en pequeño y termina.
**Probar:** `npm run dev -- --host` → fundar, comprar, mover, pelear contra un asentamiento libre, terminar turnos.

## Etapa 4 — Investigación y pueblos (15 feb – 7 mar 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | D ‖ M | D: tronco completo (16), árboles propios de Tarqa, Avelí y Kauri (un JSON cada uno, 3 por era = 12 con cumbre), 9 de terreno, unidades y edificios únicos, ventajas. M: aparición por exploración, inspiración (−30 %), requisito de recurso estratégico, `sugerirInvestigacion` (3 con motivo), efectos de ventajas |
| 2 | UI | Pantalla completa del árbol al tocar la ciencia (3 capas, eras en columnas), aviso "nueva rama apareció", colores y techos por pueblo |
| 3 | P | Validación de datos (ids únicos, requisitos existentes, forma de cada árbol), aparición, inspiración, requisitos |

**Cierra con:** cada pueblo puede llegar a su cumbre en una partida de 60 turnos (simulación simple
con acciones al azar con semilla, sin IA).
**Probar:** tocar el número de ciencia → árbol; explorar hasta ver costa/montaña y ver aparecer ramas.

## Etapa 5 — Rivales y victorias (8–28 mar 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | M | Guerra y paz (declarar, proponer, responder), victorias Dominio, Ciencia (etapas Horizonte en Academias), Puntuación, `progresoVictorias`, "seguir jugando", final al límite |
| 2 | IA (tras 1) | `src/engine/ai/`: puntajes de acciones, 1 personalidad, 2 dificultades, frenar al que va a ganar; `scripts/sim.ts` con CSV |
| 2 | UI ‖ IA | Pantalla de diplomacia al tocar la capital rival, panel de progreso de victorias, resumen corto del turno rival |
| 3 | P | Pruebas de cada victoria y del límite; `npm run sim -- --partidas 500 --mapa mediano` → informe en `docs/balance/` con tasa por pueblo e intervalo de confianza |
| 4 | D | Ajustes de balance según el informe (una ronda; una segunda en la etapa 6 si hace falta) |

**Cierra con:** 500 partidas sin errores, todas terminan; ningún pueblo fuera de ~1/3 ± 10 puntos.
**Probar:** partida pequeña completa contra 2 rivales en Safari; en WSL `npm run sim -- --partidas 20 --mapa pequeno`.

## Etapa 6 — Pulir y crónica (29 mar – 11 abr 2027) [ ]

| Orden | Quién | Qué |
| --- | --- | --- |
| 1 | UI ‖ M | UI: crónica con gráficas turno a turno (población, ciencia, oro, territorio, fuerza militar), pantalla de victoria, guardado automático en el navegador cada turno, pendientes de la etapa 2. M: hitos de crónica, carga de partidas guardadas con `versionFormato` |
| 2 | D ‖ P | Ajuste fino de límites y costos para que la partida mediana dure ~1 h; segunda ronda de simulaciones |
| 3 | Samir | Partida completa de prueba en el iPad (mediano) |

**Cierra con:** todas las pruebas verdes, build publicado, una partida mediana jugada de principio a
fin en el iPad, reanudada al menos una vez desde el guardado.
**Probar:** abrir desde el ícono de la pantalla de inicio, jugar, cerrar Safari, volver y seguir.

**Etapa 7 (nota):** 12–25 abr 2027, app del iPad con xtool desde WSL (Swift mínimo con el juego web
adentro). Se planea en detalle al cerrar la etapa 6; si el USB desde WSL falla, generar el `.ipa` e
instalarlo desde Windows, y mientras tanto sigue sirviendo la versión de la pantalla de inicio.

---

## Riesgos y decisiones pendientes para Samir

| # | Tema | Propuesta |
| --- | --- | --- |
| a | El diseño dice "el MVP llega a 32×32", pero la tabla del MVP dice pequeño y mediano | Se sigue **pequeño y mediano**; grande queda para después (`TamanoMapa` es ampliable) |
| b | La estabilidad de ciudades no está en la lista del MVP | **Dejarla fuera**. Sin ella los lujos dan oro/cultura con su mejora, y el freno a expandirse es el costo de colonos y el de cultura por radio. Versión mínima posible después: −1 por ciudad, +1 por lujo distinto, rinde −25 % si es negativa |
| c | La etapa 2 cae en las semanas fuertes de la tienda (11–31 ene) | Etapa 2 **liviana** (solo mapa, cámara y tarjeta); lo bonito pasa a la etapa 6. Si la semana del 25 ene sigue cargada, la etapa 3 empieza con poco |
| d | Árbol propio: el diseño muestra 3 por era = 12 con cumbre; el diseño pide "12 a 14" y "3 o 4 por era y una cumbre" | Cumple. Se arranca con 12 por pueblo; la prueba de forma acepta 3 o 4 por era |
| e | Proyecto Horizonte: 4 etapas en general, 2 en pequeño | **3 en mediano** (4 queda para grande). Está en `reglasPorTamano`, se ajusta con simulaciones |
| f | Node en WSL | Instalar con **nvm** la LTS actual (`nvm install --lts`), no con `apt` (trae versiones viejas). Primero instalar WSL: en esta PC no está |
| g | El proyecto vive en OneDrive (Windows) | `node_modules` son miles de archivos que OneDrive sincroniza, y desde WSL `/mnt/c` es lento. **Recomiendo clonar el repo en WSL** (`~/albor`) y trabajar ahí (Claude Code también desde WSL); los documentos se respaldan con GitHub. Alternativa: dejarlo en OneDrive y excluir `node_modules` de la sincronización |
| h | Mediano pide 4 rivales pero el MVP tiene 3 pueblos | **Repetir pueblos** con otro color y nombre ("Tarqa del Norte"); el contrato ya separa `color`/`nombre` del pueblo. Alternativa: mediano con 2 rivales hasta tener más pueblos |
| i | GitHub Pages gratis pide repo público | Repo público (no hay secretos) o publicar en otro hosting estático |
| j | Correr TypeScript en Node (consola y `npm run sim`) | Usar Node LTS que ya quita los tipos solo (`node scripts/sim.ts`, sin dependencia nueva; exige imports con `.ts` y TS sin `enum`/`namespace`). Si da problemas, pedir permiso para `tsx` |
| k | Personalidad única del MVP | Se llama `equilibrada`; las 6 del diseño entran después |

Decisiones ya tomadas en el contrato que conviene revisar: ver `docs/contratos.md` → "Decisiones a revisar".
