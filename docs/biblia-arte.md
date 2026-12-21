# Biblia de Arte y Plan de Etapa 4b — Albor (`docs/biblia-arte.md`)

> **Contrato técnico y visual para Claude Code (`interfaz-arte` + `integrador`).**  
> **Base real auditada:** commit `c37aecb` (Etapa 4 completa, formato 4, Three.js `0.187.0`, Safari iPad 60 fps).  
> **Objetivo:** Reemplazar el *programmer art* actual (gemas genéricas, hexágonos vacíos y primitivas en `piezas.ts`) por un diorama *low-poly* limpio, vivo y tácticamente legible estilo *The Battle of Polytopia* + *Dorfromantik*, conservando 100 % del motor, contratos y rendimiento a 60 fps en iPad.

---

## 1. Diagnóstico exacto de `src/render/` (qué conservar vs. qué cambiar)

### Lo que funciona muy bien y se CONSERVA
- **`escena.ts`:** Bucle de render bajo demanda (`pedirDibujo()`), DPR adaptativo (`2 → 1.5` si cae por debajo de 55 fps) y `antialias` desactivado a DPR 2.
- **`aspecto.ts`:** Hash determinista `azarDecorativo` (ideal para sembrar árboles, rocas y fauna sin `Math.random`) y niebla azul pizarra (`?niebla=1`).
- **`mapa3d.ts`:** Arquitectura instanciada (`InstancedMesh`), diferenciación por pueblo (`techo`, `detalleUnidad`, `emblema`), progresión visual por era (`aldeas → caminos → velas → engranajes`) y separación limpia de `src/engine/`.

### Por qué hoy se ve feo (causas raíz a corregir en Etapa 4b)
1. **Fondo y luz fangosos (`escena.ts`):** El fondo marrón oscuro (`#2a1d17`) sumado a una iluminación naranja demasiado cargada (`HemisphereLight(0xffe2b8, 0x3a2a20, 1.6)` + `DirectionalLight(0xffb878, 2.2)`) apaga los verdes de pradera/bosque y ensucia el amarillo de Avelí (`#ffc21a`). Además no hay `toneMapping` configurado.
2. **Cero anclaje al suelo:** Sin sombras (ni siquiera *blob shadows* falsas), las casas, unidades y recursos flotan visualmente sobre los hexágonos.
3. **Terrenos vacíos (`terrenos.json`):** `bosque`, `selva`, `pradera`, `pantano`, `desierto`, `tundra` y `montana` son solo prismas de color plano sin árboles, arbustos, rocas, nieve ni animales.
4. **Recursos reducidos a una gema (`G_GEMA` en `mapa3d.ts`):** `trigo`, `peces`, `madera`, `caballos`, `hierro`, `frutos`, etc. comparten la misma gema rotada coloreada por categoría.
5. **Unidades y ciudades construidas con primitivas en código (`piezas.ts`):** Las 8 `SILUETAS` y 4 `FORMAS_TECHO` construidas con `mergeGeometries` de cajas/conos/cilindros tienen estética de prototipo.

---

## 2. Dirección de arte estilo Polytopia para Albor

- **Claridad tipo ajedrez:** Cada casilla debe leerse al instante. Una sola figura estilizada y compacta por unidad, con silueta exagerada según rol (escudo/lanza grande en infantería, arco/ballesta clara en distancia, montura clara en jinete, casco/velas inconfundibles en barcos).
- **Consistencia total de sombreado:** Todo el mapa usa `flatShading: true` y el mismo tamaño de faceta *low-poly*. Prohibido mezclar esferas lisas con modelos facetados.
- **Jerarquía de valor tonal (Rec. 709) y presupuesto 60-30-10:**
  - **Fondo / Agua (`oceano`, `costa`, niebla):** Tonos fríos de bajo contraste; cambiar el fondo de `#2a1d17` a un azul pizarra/cielo profundo limpio (`#1e2c3a` o `#243447`) que armonice con la niebla `?niebla=1`.
  - **Terreno y flora (60–70 %):** Colores naturales de saturación moderada para que el mapa sea descansado y nunca tape a las unidades.
  - **Unidades y asentamientos (20–30 %):** Acentos saturados de facción (**Tarqa** `#e8401c`, **Avelí** `#ffc21a`, **Kauri** `#ff3d9a`, o color asignado si se repite pueblo como «Tarqa del Norte»). La **silueta/techo/emblema** identifica al pueblo y el **color (`setColorAt`)** identifica al jugador.
  - **UI y casillas activas (5–10 %):** Contraste máximo en selección y previsión de combate; objetivos táctiles ≥ 44×44 pt y texto ≥ 11 pt en iPad.

---

## 3. Kits 3D CC0 recomendados y optimización obligatoria

### Kits base gratuitos (CC0 1.0 Universal)
1. **Terreno, aldeas, edificios y naturaleza:** [KayKit — Medieval Hexagon Pack](https://kaylousberg.itch.io/kaykit-medieval-hexagon) (200+ piezas gratis, `.GLTF`, atlas único `1024×1024` reducible a `128×128`).
2. **Bosques, arbustos, pasto y rocas:** [KayKit — Forest Nature Pack](https://kaylousberg.itch.io/kaykit-forest) (100+ piezas gratis, mismo atlas).
3. **Unidades y armas:** [KayKit — Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) (5 personajes + 25+ armas, mismo atlas) y [KayKit — RPG Tools Bits](https://kaylousberg.itch.io/rpg-tools-bits) (herramientas para colono/trabajadores).
4. **Recursos de mapa:** [KayKit — Resource Bits](https://kaylousberg.itch.io/resource-bits) (75+ props: madera, piedra, hierro, carbón, textiles, oro, etc., mismo atlas).
5. **Fauna (animales de pradera, bosque y agua):** [Quaternius — Farm Animal Pack (Poly Pizza)](https://poly.pizza/bundle/Farm-Animal-Pack-1kUvRTPLzT) (ovejas, caballos, vacas — CC0 en Poly Pizza), [Quaternius — Animated Animal Pack (Poly Pizza)](https://poly.pizza/bundle/Animated-Animal-Pack-ILAPXeUYiS) (ciervos, lobos, aves) y [Quaternius — Animated Fish Pack](https://quaternius.com/packs/animatedfish.html) (peces).
   - *Nota legal:* No subir los ZIP completos de Quaternius al repo público por la licencia [QAL v1.0 (ago 2026)](https://quaternius.com/license.html); incluir solo los `.glb` optimizados necesarios y guardar copia local de la ficha CC0 de Poly Pizza.

### Comando de optimización (`gltf-transform`)
Todo modelo antes de entrar a `public/assets/glb/` debe tener **escala horneada**, **pivote en la base (`y = 0`)** y pasar por:

```bash
npx @gltf-transform/cli optimize entrada.glb public/assets/glb/salida.glb \
  --compress meshopt \
  --texture-size 128 \
  --texture-compress webp \
  --flatten false \
  --join false \
  --simplify-lock-border true
```

---

## 4. Mapeo 1 a 1 del contenido real de Albor (Etapa 4)

### 4.1 Los 10 terrenos (`src/data/terrenos.json`) — Vegetación, relieve y fauna
Todas las posiciones de flora y fauna se siembran deterministamente con `azarDecorativo` (sin `Math.random`) respetando un radio libre en el centro del hexágono cuando haya ciudad o unidad:

| ID terreno | Color base | Tratamiento visual del hexágono | Vegetación y props (anillo/clusters) | Fauna ambiental (opcional por semilla) |
| :--- | :--- | :--- | :--- | :--- |
| `pradera` | `#9cba5e` | Bisel limpio, ligera variación tonal por hex | 2–4 matas de pasto + flores diminutas | Ovejas o ciervos (15 % de casillas libres) |
| `bosque` | `#5f8c44` | Suelo musgoso ligeramente más oscuro | 4–6 pinos/robles (2–3 variantes) + 1–2 rocas | Aves planeando arriba (ocasional) |
| `selva` | `#2f7a5a` | Suelo húmedo verde profundo | 4–6 árboles frondosos/palmas densas + arbustos | Aves tropicales en círculo |
| `pantano` | `#6e7448` | Relieve bajo (`0.05`) + charcos oscuros planos | Juncos, troncos caídos y rocas bajas (lectura clara de −10 % def / 3 mov) | — |
| `desierto` | `#e0c27a` | Arena cálida con ligera variación de valor | 1–2 rocas areniscas / arbustos secos / palmera junto a río | — |
| `tundra` | `#c8c2ab` | Suelo gris-crema frío con parches claros | 1–3 pinos con copa nevada + rocas claras | Ciervo/reno ocasional |
| `colinas` | `#b39a5c` | Escalón medio (`0.4`) con faldón de tierra/roca | 2–3 rocas redondeadas + arbustos en los bordes | Ovejas/cabras ocasionales |
| `montana` | `#8e8078` | **Escalón alto (`0.9`) con meseta superior plana** (es transitable y fundable) | Corona de picos rocosos y nieve **alrededor del borde**, dejando centro plano `y = 0` para unidades/ciudades | Águila/ave en órbita alta |
| `costa` | `#4fa3b8` | Agua opaca turquesa (`-0.1`) + borde de espuma clara donde toca tierra | Espuma costera estática/UV + oleaje suave en *vertex shader* | Peces/ondas en casillas con `peces` |
| `oceano` | `#2a5f8a` | Agua opaca profunda (`-0.35`) | Oleaje suave en *vertex shader* (sin addon `Water` ni transparencia costosa) | Aletas/ondas muy esporádicas |

### 4.2 Los 14 recursos (`src/data/recursos.json`) — Reemplazar `G_GEMA`
Eliminar la gema genérica para los 14 recursos y asignar un prop reconocible a primera vista (conservando un aro sutil o brillo en el suelo solo para distinguir si está sin explotar vs. mejorado):

- **Básicos:** `trigo` (parche de espigas doradas), `frutos` (arbustos con bayas rojas/naranjas), `peces` (cardumen + anillo de espuma en agua), `madera` (troncos apilados + tocón), `piedra` (cantera de bloques grises).
- **Estratégicos:** `hierro` (roca oscura con vetas metálicas/pico), `caballos` (2 caballos *low-poly* de Quaternius pastando), `salitre` (cristales blancos/crema sobre roca), `carbon` (montículo de rocas negras brillantes + vagoneta/pico).
- **Lujo:** `especias` (arbustos aromáticos con flores intensas), `sal` (cristales salinos claros junto a costa/llano), `tintes` (flores vivas + tinajas), `gemas` (aquí sí va un cúmulo cristalino prismático!), `seda` (árboles claros + fardos/banderines).

### 4.3 Los 3 pueblos (`src/data/pueblos/`), edificios y unidades

| Pueblo (Color) | Identidad arquitectónica (`techo` + `emblema`) | Edificios únicos y cumbre visibles en ciudad | Unidades únicas (`detalleUnidad`) |
| :--- | :--- | :--- | :--- |
| **Tarqa** (`#e8401c`) | Techo `dos-aguas` robusto de piedra/madera, emblema `montana`, humo en chimeneas | `casa-de-canteros` (torreón de piedra), `galeria-honda` (entrada de mina), cumbre `la-gran-forja` (yunque/horno monumental) | `casco` · `hondero-de-altura`, `centinela-del-paso`, `rompemuros` (ariete/armadura pesada) |
| **Avelí** (`#ffc21a`) | Techo `cupula` costera clara, emblema `ola`, tonos arena/marfil en muros | `casa-de-la-sal` (almacén costero), `lonja-de-las-mareas` (muelle/mercado), cumbre `el-gran-faro` (faro alto con luz cálida) | `panuelo` · `canoa-de-balancin`, `nave-de-escolta`, `nave-ferrada` (casco blindado) |
| **Kauri** (`#ff3d9a`) | Techo `conico` de madera/hojas, emblema `hoja`, vegetación abrazando las casas | `poste-de-los-linajes` (tótem tallado), `jardin-de-sanacion` (pabellón con flora), cumbre `el-arbol-del-consejo` (gran árbol ceremonial) | `plumas` · `rastreador-de-fronda`, `cerbatanero`, `guardian-del-bosque` |

- **Edificios base (`edificios.json`):** Integrar piezas reconocibles dentro del racimo de la ciudad al construirse: `monumento` (monolito/estela), `granero` (silo/granero), `biblioteca` (edificio con tablillas/techo azulado), `muralla` (6 tramos almenados de KayKit rodeando el hexágono), `mercado` (puestos con toldo), `templo` (santuario), `cuartel` (armería/torre), `puerto` (muelle orientado hacia un hexágono adyacente de `costa`), `observatorio` (torre con cúpula astronómica — clave para mostrar avance de Ciencia/Horizonte).
- **Unidades base (`unidades.json`):** Mapear las 12 unidades a siluetas claras usando KayKit Adventurers + accesorios + barcos estilizados: `colono` (herramienta/mochila), `explorador` (capa/bastón), `guerrero` (espada+escudo), `arquero` (arco), `jinete` (caballo+lanza), `lancero` (lanza larga), `guardia-de-hierro` (armadura/escudo grande), `ballestero` (ballesta), `tirador-de-mecha` (mosquete/sombrero), `bombarda` (cañón con ruedas), `barca` (vela cuadrada) y `velero-armado` (dos mástiles con cañones).
- **Animación ligera sin *skeletal skinning*:** Mantener pivotes jerárquicos `Object3D` (`basePivot` en `y = 0` → `bodyPivot`) con *squash-and-stretch* preservando volumen (`sx = sz = 1 / Math.sqrt(sy)`): respiración *idle*, salto parabólico al moverse, golpe + destello al atacar, rebote (`0.01 → 1.1 → 1.0`) al construir, y humo instanciado subiendo de ciudades y Forjas.

---

## 5. Reglas técnicas obligatorias para Three.js `0.187.0` (60 fps iPad)

1. **Iluminación nueva (`src/render/escena.ts`):**
   - Fondo `#243447` (en vez de `#2a1d17`).
   - `HemisphereLight(0xdbeeff, 0x7a6a53, 1.0)` + `DirectionalLight(0xfff1d6, 2.2)`.
   - `renderer.toneMapping = THREE.ACESFilmicToneMapping`; `renderer.toneMappingExposure = 1.05`.
   - `scene.fog = new THREE.FogExp2(0x4b5d6e, 0.010)` (ajustable con `?niebla=1`).
2. **Sombras r187 sin matar FPS:**
   - **Prohibido `THREE.PCFSoftShadowMap`** (eliminado en r186). Usar **`THREE.PCFShadowMap`** con `sun.shadow.mapSize.set(1024, 1024)`, `sun.shadow.radius = 3`, `sun.shadow.normalBias = 0.02` y **`renderer.shadowMap.autoUpdate = false`** (marcar `renderer.shadowMap.needsUpdate = true` únicamente cuando cambie el estado del tablero).
   - **Blob shadows instanciadas** (`CanvasTexture` radial en `MeshBasicMaterial({ transparent: true, depthWrite: false })` en `y = 0.001`) bajo unidades, árboles y fauna; `castShadow = false` en flora pequeña y fauna.
3. **Draw calls y lotes:**
   - Usar **`BatchedMesh`** (soporta múltiples geometrías + `setColorAt` con opacidad `Vector4` desde r183) para agrupar variantes de árboles, rocas, recursos, casas y fauna que compartan el mismo atlas `128×128` en un solo *draw call*.
   - Mantener **`renderer.info.render.calls < 150`** en mapa mediano (`24×24`).
   - Usar **`Timer`** en lugar de `Clock` (deprecado en r183).
   - Prohibido `EffectComposer`, Bloom, SSAO, `MeshPhysicalMaterial` y el addon `Water`.
   - Mantener `.dispose()` completo al recrear partida y respetar `reglas-render.test.ts` (`src/render` no importa `motor.ts` ni `generador.ts`).

---

## 6. Regla para `.claude/rules/render.md` y plan de ejecución de Etapa 4b

Copia este bloque en `.claude/rules/render.md` (manteniendo `CLAUDE.md` por debajo de 200 líneas):

```markdown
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
```

### Orden recomendado para ejecutar Etapa 4b en rama `etapa-4b-arte`
- **Pase 1 (Luz, atmósfera y terreno vivo):** Actualizar `escena.ts` (fondo, `HemisphereLight` + sol + `ACESFilmicToneMapping` + `PCFShadowMap` estático + *blob shadows*), dar cima plana a `montana`, espuma a `costa` y poblar los 10 terrenos con árboles/rocas/juncos en `BatchedMesh` usando `azarDecorativo`.
- **Pase 2 (Recursos reales y fauna):** Eliminar `G_GEMA` y mapear los 14 recursos de `recursos.json` + fauna ambiental (ovejas, ciervos, caballos, aves, peces) con micro-animaciones ligeras.
- **Pase 3 (Ciudades, edificios, barcos y unidades de Tarqa, Avelí y Kauri):** Conectar los `.glb` de edificios base/únicos, cumbres y unidades manteniendo el sistema de `techo`/`emblema`/`detalleUnidad` y *squash-and-stretch*, validar todas las pruebas (`npm test`, `npm run build`) y medir `?fps=1` en el iPad antes de hacer merge a `main`.
