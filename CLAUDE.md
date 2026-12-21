# Albor — juego de estrategia por turnos (MVP web para Safari del iPad)

Juego **original**: no copiar nombres, pueblos, unidades, íconos, modelos ni el aspecto concreto de ningún
juego existente. Sí se vale inspirarse en principios de estilo (diorama low-poly, claridad tipo ajedrez,
jerarquía de color) como los de Polytopia o Dorfromantik; la guía de arte está en `docs/biblia-arte.md`.
Usuario: Samir. Estudia Estadística, programa en Python, TypeScript es nuevo para él → explicar en español
y dejar comentarios cortos donde algo no sea obvio viniendo de Python. Usa Windows con Node LTS:
dar comandos de **PowerShell** (WSL solo en la etapa 7, app nativa). Repo en `C:\dev\albor`. Juega en iPad (Safari): todo debe verse y manejarse bien con los dedos.

## Al empezar cada sesión
1. Leer `docs/plan.md` (etapa actual y pendientes) y lo último de `docs/bitacora.md`.
2. Leer **solo la sección** de `docs/diseno.md` que la etapa necesita, no el documento entero.

## Stack
TypeScript estricto + Vite (`base: './'`) · Three.js · HTML/CSS simple sobre el canvas (sin framework de UI) ·
Vitest · Playwright (aprobado, `@playwright/test` 1.65.2, para capturas) · PWA (manifest + service worker
opcional) · modelos `.glb` CC0 (KayKit, Quaternius) optimizados con `npx @gltf-transform/cli` (aprobado).
Revisar la documentación actual de cada librería antes de usar su API. **Preguntar a Samir antes de
instalar cualquier dependencia fuera de esta lista.**

## Carpetas
- `src/engine/` motor puro (sin DOM ni Three.js; corre en Node). `src/engine/types.ts` = contratos.
- `src/engine/ai/` IA rival · `scripts/sim.ts` simulador sin pantalla
- `src/data/` JSON de pueblos (un archivo por árbol propio), tecnologías, unidades, edificios, terrenos
- `src/render/` mapa 3D (solo lee el estado) · `src/ui/` tarjetas, recursos, árbol, diplomacia, crónica
- `tests/` pruebas · `docs/` diseño, plan, contratos, bitácora, `balance/`

## Equipo de agentes (`.claude/agents/`)
La sesión principal es el **integrador**: reparte cada etapa, revisa entregas, corre todas las pruebas,
resuelve conflictos y hace los commits. Subagentes y sus carpetas:
arquitecto (plan, contratos, types.ts) · motor (src/engine salvo ai/ y types.ts) · datos-pueblos (src/data) ·
ia-rivales (src/engine/ai, scripts/sim.ts) · interfaz-arte (src/render, src/ui, index.html, estilos, public) ·
pruebas-balance (tests, docs/balance; reporta fallas, no arregla código ajeno).
- **Los contratos mandan:** solo arquitecto cambia `types.ts`/`docs/contratos.md`, con OK del integrador.
- Cada subagente toca solo sus carpetas y termina con un informe corto en `docs/bitacora.md`.
- Paralelizar solo lo independiente; no lanzar agentes sin tarea concreta.

## Reglas del motor
- Determinista: generador con semilla dentro del estado; **nunca `Math.random`** en el motor.
- Todo cambio de estado por **acciones serializables**; el estado sobrevive a JSON.stringify/parse.
- Coordenadas hexagonales **axiales**. Cada mapa es un **mundo** con id (por ahora uno).
- Combate determinista: lo previsto antes de atacar es exactamente lo que pasa.
- Toda partida termina en el límite de turnos (pequeño 16×16/40, mediano 24×24/60).

## iPad y build
Pixel ratio máx. 2, InstancedMesh para casillas/árboles, meta 60 fps en mediano. Pointer events:
arrastrar = cámara, pellizcar = zoom, tocar = seleccionar; nada depende del hover. `npm run build` da una
carpeta estática con rutas relativas que funciona sin servidor propio y sin service worker.

## Comandos
- `npm run dev -- --host` → abrir la dirección de red en Safari del iPad (misma Wi-Fi)
- Publicado: Render (sitio estático, repo privado, se despliega solo con cada push a `main`)
- `npm test` (Vitest) · `npx tsc --noEmit` · `npm run build`
- `npm run sim -- --partidas 500 --mapa mediano` → CSV en `docs/balance/`

## Forma de trabajo por etapa
Antes: 3–4 líneas de qué se hará y quién. Pasos pequeños con commits claros. Al cierre: pruebas-balance
corre todo, arquitecto revisa contratos, se marca la etapa en `docs/plan.md` y se informa a Samir qué
quedó, cómo probarlo en el iPad, pruebas nuevas y pendientes. Cambios al diseño: proponer y esperar OK.
