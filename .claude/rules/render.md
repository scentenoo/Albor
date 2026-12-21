---
paths:
  - "src/render/**/*.ts"
  - "src/ui/**/*.ts"
  - "public/assets/**/*"
---

# Reglas de Render y Arte 3D — Albor (Three.js 0.187.0 / Safari iPad 60 fps)

1. Leer `docs/biblia-arte.md` antes de modificar luces, materiales o mallas.
2. Prohibido usar `THREE.PCFSoftShadowMap` (eliminado en r186) o `THREE.Clock` (deprecado en r183). Usar `THREE.PCFShadowMap` con `shadowMap.autoUpdate = false` y `Timer`.
3. Reemplazar primitivas y `G_GEMA` por los `.glb` definidos en `public/assets/assets.json` (escala horneada, pivote `y = 0`, atlas `128×128`, `meshopt`).
4. Agrupar variantes de flora, fauna, recursos y edificios en `BatchedMesh` / `InstancedMesh` compartiendo material; mantener `renderer.info.render.calls < 150` y `60 fps` en iPad.
5. Respetar `reglas-render.test.ts` (`src/render/` nunca importa `motor.ts` ni `generador.ts`) y usar `azarDecorativo` de `aspecto.ts` (cero `Math.random`).
6. Verificación visual obligatoria antes de cerrar cada pase:
   - Exponer `canvas.dataset.ready = "1"` tras el primer frame.
   - Tomar y revisar capturas con Playwright (`--no-sandbox --disable-dev-shm-usage --use-gl=swiftshader`) de: (a) `?vista=mapa&semilla=42`, (b) primer plano de ciudad + unidades + recursos + fauna, (c) vista proporción iPad 4:3.
   - Confirmar cero errores de consola, cero piezas flotando, siluetas legibles y contraste claro.
