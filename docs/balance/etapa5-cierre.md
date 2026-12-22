# Etapa 5 — cierre de balance (P5, P6, P7)

Corrido el 22 dic 2026 por pruebas-balance, en la máquina de Samir (4 núcleos), con el código de `eab0b21`.

```powershell
npm run sim -- --partidas 500 --mapa pequeno --hilos 3   # 206 s
npm run sim -- --partidas 500 --mapa mediano --hilos 3   # 1647 s (27 min)
```

Archivos: `sim-pequeno-500.csv` y `sim-pequeno-500-resumen.md`; `sim-mediano-500.csv` (el resumen de mediano
**no se escribió**: el script se cayó al final, ver "Fallas"). Las cuentas de mediano de abajo salen del CSV,
con la misma fórmula de Wilson del simulador (z = 1,96).

Criterio (P5-13): el IC 95 % de Wilson de cada pueblo cae **entero** en 1/J ± 10 puntos, por aparición
(pequeño J = 3 → [23,3 %, 43,3 %]; mediano J = 5 → [10 %, 30 %], decisión (A)).

## 1. Victorias por pueblo

**Actualizado tras el ajuste de datos-pueblos (22 dic 2026):** Puertos Libres y El Gran Faro de Avelí pasan de
+10 % a +5 % de oro cada uno (nada más cambió). Se volvieron a correr las 500 + 500 partidas (mediano 1599 s,
pequeño 193 s); ahora sí se escribió `sim-mediano-500-resumen.md`. Las cifras de esta sección y de la 2 son las nuevas;
las demás secciones son de la corrida anterior (cambian poco: cumbre de Avelí en mediano 788 de 824, turno medio 44,7).

| mapa | pueblo | apariciones | victorias | p̂ | IC 95 % (Wilson) | ¿cumple? |
| --- | --- | --- | --- | --- | --- | --- |
| pequeño | aveli | 500 | 163 | 32,6 % | [28,6 %, 36,8 %] | sí |
| pequeño | kauri | 500 | 187 | 37,4 % | [33,3 %, 41,7 %] | sí (igual que antes) |
| pequeño | tarqa | 500 | 150 | 30,0 % | [26,1 %, 34,2 %] | sí |
| mediano | aveli | 824 | 210 | 25,5 % | [22,6 %, 28,6 %] | sí (antes 27,2 % [24,3, 30,3]: no) |
| mediano | kauri | 854 | 130 | 15,2 % | [13,0 %, 17,8 %] | sí (antes 15,6 %) |
| mediano | tarqa | 822 | 160 | 19,5 % | [16,9 %, 22,3 %] | sí (antes 17,4 %) |

En mediano, de los 500 triunfos: Avelí 42,0 %, Tarqa 32,0 %, Kauri 26,0 % (antes 44,8 / 28,6 / 26,6). Ojo: en mediano un pueblo puede aparecer
dos veces en la misma partida, así que las apariciones no son del todo independientes (el IC real es algo más ancho).

**Por asiento** (no debería importar): pequeño 34,2 / 35,6 / 30,2 %; mediano 19,4 / 25,8 / 23,4 / 18,6 / 12,8 %
(el asiento 4, el último en jugar, queda en [10,2 %, 16,0 %]: dentro de 20 ± 10, pero conviene mirarlo).

**Por personalidad** (no es criterio, sirve a ia-rivales):

| mapa | constructora | exploradora | guerrera |
| --- | --- | --- | --- |
| pequeño | 32,2 % [28,2, 36,3] | 43,9 % [39,6, 48,3] | 23,7 % [20,2, 27,7] |
| mediano | 20,5 % [17,9, 23,4] | 27,5 % [24,6, 30,6] | 11,9 % [9,9, 14,3] (igual) |

## 2. Vías de victoria y duración

| mapa | Dominio | Ciencia | Puntuación | turno de victoria por Ciencia (mín / mediana / máx) | turno final (mín / mediana / máx) |
| --- | --- | --- | --- | --- | --- |
| pequeño (límite 40) | 0 (0 %) | 101 (20,2 %) | 399 (79,8 %) | 33 / 39 / 40 | 33 / 40 / 40 |
| mediano (límite 60) | 0 (0 %) | 152 (30,4 %) | 348 (69,6 %) | 48 / 57 / 60 | 48 / 60 / 60 |

- **Dominio 0 de 1000** (duda de diseño ya anotada para Samir en `plan.md`).
- Puntuación pasa del 70 % en pequeño (79,8 %); en mediano queda justo debajo (69,6 %).
- Ciencia la ganan sobre todo las constructoras (pequeño 68 de 101, mediano 126 de 152); en mediano Avelí se lleva
  87 de las 152 de Ciencia (antes 94 de 156).
- Margen en Puntuación ((1.º − 2.º) / 1.º): mediana 33,7 % en pequeño, 19,4 % en mediano; ningún empate.
- Guerras declaradas por partida: 2,55 en pequeño, 11,56 en mediano; ninguna partida sin guerra.

## 3. Errores, partidas que no terminan y tiempo de la IA

- **Errores: 0** en las 1000 partidas. **Todas terminan** (ganador en las 1000; turno final ≤ límite).
- Turno de un rival (`ms_ia_*`, con 3 hilos):

| mapa | media | máx. por partida (mediana / p95) | máx. absoluto | partidas con algún turno > 500 ms |
| --- | --- | --- | --- | --- |
| pequeño | 10,3 ms | 48,6 / 86,7 ms | 212 ms (semilla 65) | 0 |
| mediano | 32,6 ms | 172,5 / 279,2 ms | 532,9 ms (semilla 49) | 1 |

  La semilla 49 corrió mientras yo pasaba pruebas al mismo tiempo (CPU ocupada). Repetida sola
  (`--partidas 1 --desde 49 --hilos 1`) da el mismo resultado de partida y **380,5 ms** de máximo: < 500 ms.
- Prueba nueva `tests/ia.test.ts` (cronómetro, mediano, 5 IA Difícil, semilla 3, 1 hilo): 299 turnos, media 35,7 ms,
  p95 113,7 ms, **máx. 194,8 ms**. La prueba exige < 2 s el máximo y < 0,5 s la mediana (holgado a propósito).

## 4. P6 — cumbre con rivales (`cumbre_turno_*`)

| mapa | pueblo | apariciones | llegaron | % [IC 95 %] | turno (mín / mediana / máx) |
| --- | --- | --- | --- | --- | --- |
| pequeño | aveli | 500 | 1 | 0,2 % [0,0, 1,1] | 40 |
| pequeño | kauri | 500 | 46 | 9,2 % [7,0, 12,1] | 35 / 40 / 40 |
| pequeño | tarqa | 500 | 29 | 5,8 % [4,1, 8,2] | 34 / 39 / 40 |
| mediano | aveli | 824 | 791 | 96,0 % [94,4, 97,1] | 36 / 44 / 60 |
| mediano | kauri | 854 | 846 | 99,1 % [98,2, 99,5] | 36 / 43 / 60 |
| mediano | tarqa | 822 | 819 | 99,6 % [98,9, 99,9] | 33 / 43 / 54 |

En mediano la cumbre llega dentro de 40–60 en 2329 de 2456 casos (94,8 %); 127 (5,2 %) llegan antes del 40.
La mediana (43–44) está en la parte baja del rango. En pequeño casi nadie llega (límite 40): es esperable con 40 turnos,
pero si se quiere que la cumbre se vea en pequeño, es cosa de datos-pueblos (costos por tamaño).

## 5. P7 — rendimiento con 60+ unidades

**No se puede medir todavía sin tocar la interfaz.** Las llamadas de dibujo solo existen en el navegador
(`canvas.dataset.llamadas`, que lee `npm run capturas`), y ninguna vista arma 60+ unidades: `?demo=mitad` tiene tope
de 5 unidades propias (`MAX_UNIDADES` en `src/ui/demoMitad.ts`) y las vitrinas son pocas piezas.
Referencia de hoy (Chromium con swiftshader, `npm run capturas -- --solo chromium --vistas h-mitad-rivales,e-mitad-revelado`):
`h-mitad-rivales` (mediano con rivales, turno 25) **68 llamadas / 36 133 triángulos**; `e-mitad-revelado` **81 / 59 261**;
0 errores de consola. Lejos de 150, pero con pocas unidades.

Cómo cerrarlo: interfaz-arte agrega una vista de medida (p. ej. `?vitrina=ejercito`: 60–80 unidades de los 3 pueblos
y de varios tipos a la vista en mediano, o `?demo=mitad&unidades=60`) y una línea en `VISTAS` de `scripts/capturas.mjs`;
luego se corre `npm run capturas -- --vistas <esa>` y se mira `llamadas < 150` (y los fps a ojo en el iPad con `?fps=1`).
Queda **pendiente**.

**Medida (22 dic 2026, interfaz-arte).** Vista nueva `?vitrina=ejercito` (`src/ui/vitrina.ts`, sobre una copia
`structuredClone` del estado): en el centro del mapa mediano, 64 unidades de tierra de los 3 pueblos (los 10 tipos comunes
+ los únicos, 1 de cada 6 herida) + 12 barcos (los 5 tipos) + 4 ciudades, todo con niebla 2 sin `?revelar`.
`npm run capturas -- --vistas i-ejercito,i-ejercito-lejos` (1024×768, dpr 2, `?pueblo=aveli&tamano=mediano&semilla=7`):

| vista | unidades en pantalla | llamadas | triángulos | fps del contador |
| --- | --- | --- | --- | --- |
| `i-ejercito` (zoom normal del juego) | ~55 | **98** | 89 352 | no sirve (swiftshader / WebKit sin GPU: 2–12) |
| `i-ejercito-lejos` (las 76 a la vista) | 76 | **93** | 93 610 | idem |
| la misma zona sin unidades (medida aparte) | 0 | 58 / 55 | 52 321 / 63 579 | — |

0 errores de consola en Chromium y WebKit (en WebKit `i-ejercito` da las mismas 98 / 89 352; `-lejos` no alcanzó a medir).
**Llamadas: cumple** (< 150; las unidades suman ~40 llamadas, una `InstancedMesh` por tipo y detalle de pueblo que comparten
material, así que no hizo falta arreglar nada). **Triángulos: no cumple** el presupuesto de 60 mil: el terreno de esa
zona (montañas y bosque) ya da 52–64 mil y las 76 unidades + fichas suman ~37 mil (~490 por unidad; los personajes
horneados tienen 500–950). Las `InstancedMesh` se recortan enteras, no por instancia: las unidades fuera de cuadro
también cuentan. Opciones (decide el integrador): rehornear personajes a ~400 triángulos (`scripts/arte/todo.sh`,
`--simplify-ratio`), o `BatchedMesh` con recorte por objeto. Los fps reales hay que mirarlos en el iPad con `?fps=max`.

## 6. Fallas y qué toca a quién

1. `scripts/sim.ts:343` (ia-rivales): `Math.max(...ms)` con todos los tiempos de turno (≈ 150 000 en 500 partidas
   medianas) revienta la pila (`RangeError: Maximum call stack size exceeded`); el CSV se guarda pero el resumen no.
   Arreglo probable: calcular el máximo con un bucle o `reduce` (y revisar si `percentil` hace lo mismo).
2. ~~Mediano: Avelí fuera del criterio por 0,3 puntos~~ **Resuelto** por datos-pueblos: Puertos Libres y El Gran Faro
   +10 % → +5 % de oro; Avelí 25,5 % [22,6, 28,6]. Subir la 3.ª etapa de mediano (1400 → 1700) no sirvió: Avelí ganaba por
   Puntuación lo que perdía por Ciencia.
3. Dominio 0 % en los dos mapas: duda de diseño para Samir (ya en `plan.md`), no se toca aquí.
4. Puntuación 79 % en pequeño (> 70 %): aviso, no criterio.
