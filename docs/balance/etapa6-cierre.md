# Etapa 6 — cierre de balance (segunda ronda, tras el ajuste fino de datos)

Corrido el 22 dic 2026 por pruebas-balance, en la máquina de Samir (4 núcleos), con los datos del ajuste fino
(sin commit aún): `reglasPorTamano.pequeno.costoOroPorEtapaHorizonte` [90, 140] y El Árbol del Consejo de Kauri
(+3 cultura, +6 oro, +2 ciencia por ciudad).

```powershell
npm run sim -- --partidas 500 --mapa pequeno --hilos 3   # 195 s
npm run sim -- --partidas 500 --mapa mediano --hilos 3   # 1597 s (27 min)
```

Archivos (sobrescritos): `sim-pequeno-500.csv`, `sim-pequeno-500-resumen.md`, `sim-mediano-500.csv`,
`sim-mediano-500-resumen.md`. Semillas 1–500, IA Difícil, `seguirTrasVictoria: false`.

Criterio (P5-13): el IC 95 % de Wilson de cada pueblo cae **entero** en 1/J ± 10 puntos, por aparición
(pequeño J = 3 → [23,3 %, 43,3 %]; mediano J = 5 → [10 %, 30 %]).

## 1. Victorias por pueblo

| mapa | pueblo | apariciones | victorias | p̂ | IC 95 % (Wilson) | ¿cumple? | etapa 5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pequeño | aveli | 500 | 158 | 31,6 % | [27,7 %, 35,8 %] | sí | 32,6 % |
| pequeño | kauri | 500 | 177 | 35,4 % | [31,3 %, 39,7 %] | sí | 37,4 % |
| pequeño | tarqa | 500 | 165 | 33,0 % | [29,0 %, 37,2 %] | sí | 30,0 % |
| mediano | aveli | 824 | 199 | 24,2 % | [21,4 %, 27,2 %] | sí | 25,5 % |
| mediano | kauri | 854 | 139 | 16,3 % | [14,0 %, 18,9 %] | sí | 15,2 % |
| mediano | tarqa | 822 | 162 | 19,7 % | [17,1 %, 22,6 %] | sí | 19,5 % |

**Los 6 cumplen.** Pequeño queda muy parejo (31,6 / 35,4 / 33,0 %; meta 33,3 %). En mediano, de los 500 triunfos:
Avelí 39,8 %, Tarqa 32,4 %, Kauri 27,8 % (etapa 5: 42,0 / 32,0 / 26,0). Kauri sube poco (+1,1 puntos, dentro del
ruido: los IC se traslapan); el +6 oro/+2 ciencia de la cumbre no la acerca a 20 %, pero ya estaba dentro del criterio.
Ojo: en mediano un pueblo puede salir dos veces en una partida, así que las apariciones no son del todo
independientes (el IC real es algo más ancho).

**Por asiento** (no es criterio): pequeño 34,0 / 35,4 / 30,6 %; mediano 20,2 / 26,6 / 22,4 / 17,4 / 13,4 %
(el último asiento sigue algo abajo, como en la etapa 5).

## 2. Vías de victoria

| mapa | Dominio | Ciencia | Puntuación | turno de victoria por Ciencia (mín / mediana / máx) | turno final (mín / p25 / mediana / p75 / máx) |
| --- | --- | --- | --- | --- | --- |
| pequeño (límite 40) | 0 | 154 (30,8 %) | 346 (**69,2 %**) | 32 / 39 / 40 | 32 / 40 / 40 / 40 / 40 |
| mediano (límite 60) | 0 | 163 (32,6 %) | 337 (67,4 %) | 48 / 57 / 60 | 48 / 59 / 60 / 60 / 60 |

- **Meta Puntuación < 70 % en pequeño: se cumple, justo** (69,2 %; IC Wilson [65,0 %, 73,0 %], así que no es
  seguro que esté bajo 70 %; en la etapa 5 era 79,8 %). Mediano baja de 69,6 % a 67,4 %.
- **Dominio sigue en 0 de 1000** (duda de diseño ya anotada en `plan.md`).
- Guerras declaradas por partida: 2,50 en pequeño, 11,57 en mediano.

## 3. Errores, partidas sin terminar y tiempo de la IA

- **Errores: 0** en las 1000 partidas. **Partidas sin terminar: 0** (todas con ganador y turno final ≤ límite).
- Turno de un rival (`ms_ia_*`, con 3 hilos):

| mapa | media | máx. por partida (mediana / p95) | máx. absoluto | partidas con algún turno > 500 ms |
| --- | --- | --- | --- | --- |
| pequeño | 9,7 ms | 46,8 / 74,7 ms | 128,1 ms (semilla 480) | 0 |
| mediano | 31,8 ms | 171,4 / 266,0 ms | 587,0 ms (semilla 363) | 1 |

  La semilla 363 se repitió sola (`--partidas 1 --desde 363 --hilos 1`, CSV temporal borrado): **mismo resultado
  de partida** (Avelí por Puntuación, mismos puntos) y **116,5 ms** de máximo. El pico de 587 ms fue por la CPU
  ocupada (3 hilos del sim); como en la etapa 5 (semilla 49), no es un turno lento de la IA. Criterio < 500 ms: cumple.

## 4. Cumbre (`cumbre_turno_*`)

| mapa | pueblo | apariciones | llegaron | % | turno (mín / mediana / máx) |
| --- | --- | --- | --- | --- | --- |
| pequeño | aveli | 500 | 1 | 0,2 % | 40 |
| pequeño | kauri | 500 | 39 | 7,8 % | 35 / 40 / 40 |
| pequeño | tarqa | 500 | 20 | 4,0 % | 37 / 39 / 40 |
| mediano | aveli | 824 | 790 | 95,9 % | 36 / 44 / 60 |
| mediano | kauri | 854 | 846 | 99,1 % | 36 / 43 / 60 |
| mediano | tarqa | 822 | 819 | 99,6 % | 33 / 43 / 54 |

La cumbre sigue siendo cosa del mediano; en pequeño casi nadie llega (propuesta de datos-pueblos de un
`factorCostoTecnologias` por tamaño: decide arquitecto/Samir).

## 5. Duración: turno decisivo (`turnoDecisivo` de `src/engine/cronica.ts`)

El CSV no trae el turno decisivo, así que se repitieron partidas iguales a las del simulador (mismos pueblos,
config y semillas) con un script en el scratchpad (no en `src/`), llamando `turnoDecisivo` al final.
Muestra chica: **mediano semillas 1–60, pequeño 1–90** (no son las 500).

| mapa | partidas | todas: p25 / **mediana** / p75 (mín–máx) | Puntuación (`lider-desde`) | Ciencia (`cerca-de-ganar`) |
| --- | --- | --- | --- | --- |
| mediano (60 turnos) | 60 | 41 / **44** / 49,25 (15–60) | 33 partidas: 45 / 49 / 55 | 27 partidas: 39,5 / 42 / 43,5 |
| pequeño (40 turnos) | 90 | 19 / **34** / 38 (3–40) | 60 partidas: 14,75 / 20,5 / 34,25 | 30 partidas: 37 / 38 / 39 |

- Razones: mediano 32 `lider-desde`, 27 `cerca-de-ganar`, 1 `victoria`; pequeño 60 `lider-desde`, 30 `cerca-de-ganar`.
- En mediano la partida se decide hacia el turno 44 de 60 (~73 %): queda un tramo final de ~15 turnos ya decidido.
  Datos-pueblos midió antes del ajuste t47 (p25 42, p75 55) con 24 partidas; con 60 la mediana es 44.
- En pequeño, cuando gana Puntuación, el líder ya no suelta el 1.º lugar desde ~t20 de 40 (la mitad de la partida);
  hay partidas decididas en t3–t5 según `lider-desde`. Es la duda de "ya se sabe quién gana" a mitad de partida
  en pequeño; no es criterio de esta etapa, queda para Samir/diseño.
- En la muestra de 60 medianas Ciencia gana 45 % (27 de 60), más que en las 500 (32,6 %): es efecto de la muestra chica.

## 6. Pruebas

- P4 ya no depende del balance: la partida mediana de 5 IA (semilla 1) va con `seguirTrasVictoria: true`, siempre
  llega al turno 60, y se mide el `serializar()` más grande de **todos** los estados. Resultado: Kauri (j0) gana por
  Ciencia en t57 y se sigue hasta t60; estado más grande = el final, **213 734 caracteres** (fotos 45 860, hitos 29 670,
  265 hitos), < 1 000 000.
- `npx tsc --noEmit` 0 errores · `npm test` 28 archivos, **720 pasan / 0 fallan**.
