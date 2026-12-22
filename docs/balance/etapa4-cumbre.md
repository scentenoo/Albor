# Etapa 4 — ¿llega cada pueblo a su cumbre en 60 turnos?

Fecha: 2026-12-21 · Autor: pruebas-balance · Datos: los de `src/data` al cierre del paso 3 de la etapa 4.

## Cómo se simuló

- Mapa **mediano** (24×24, límite 60 turnos), **1 jugador**, semillas del mapa **0 a 4**, para Tarqa, Avelí y Kauri (15 partidas).
- Sin IA: acciones al azar con semilla (`aleatorio.ts`, semilla de la prueba = 1000 + semilla del mapa) y esta política
  (`politicaCumbre` en `tests/utiles/azar.ts`):
  1. si puede fundar, funda;
  2. si no está investigando algo del camino a la cumbre, elige la **más barata** del camino (costo real; empate: id);
  3. si no, otra acción válida al azar (sin investigar), o termina el turno (prob. 0,15 o tras 25 acciones).
- "Camino" = la cumbre y sus requisitos cerrados (12 tecnologías en Tarqa y Avelí, 13 en Kauri).
- Prueba oficial: `tests/cumbre.test.ts`. Con `npm test` corre solo la semilla 0 de cada pueblo (3 partidas, ~5 s).
  Las 15 (~30 s), en PowerShell:

```powershell
$env:ALBOR_SIM = 'completa'; npm test -- tests/cumbre.test.ts --silent=false; Remove-Item Env:ALBOR_SIM
```

## Resultado: 15 de 15 llegan

Turno en que se completa la cumbre:

| Pueblo (cumbre) | s0 | s1 | s2 | s3 | s4 | Media | Desv. est. | IC 95 % de la media |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tarqa (La Gran Forja) | 50 | 55 | 50 | 49 | 46 | 50,0 | 3,24 | [46,0 ; 54,0] |
| Avelí (El Gran Faro) | 56 | 48 | 46 | 43 | 44 | 47,4 | 5,18 | [41,0 ; 53,8] |
| Kauri (El Árbol del Consejo) | 42 | 55 | 43 | 51 | 51 | 48,4 | 5,64 | [41,4 ; 55,4] |
| Los 15 | | | | | | 48,6 | 4,58 | |

**Intervalo:** t de Student con n = 5 (4 grados de libertad): media ± t₀.₉₇₅,₄ · s/√5, con t₀.₉₇₅,₄ = 2,776 y s la
desviación estándar muestral (divide por n − 1). Supone turnos aproximadamente normales; con 5 datos es solo orientativo.

## Lectura

- Ninguna partida queda cerca del límite por arriba: la más tardía es el turno 56 (Avelí, semilla 0, con 1 sola ciudad).
- Las tres medias están a menos de 3 turnos entre sí y sus intervalos se superponen casi enteros: con n = 5 no hay
  diferencia que se pueda distinguir entre pueblos.
- El turno parece depender más de cuántas ciudades se fundan al azar (1–4 al final) que del pueblo; no se midió aparte.
- Ojo para la etapa 5 (lo mismo que anotó datos-pueblos): esta política investiga solo el camino. Un jugador o una IA que
  también investiga el tronco llegará más tarde; hay que volver a medir con rivales.

## Formato 5 (etapa 4c: caminos, puertos, asentamientos tomados al entrar)

Fecha: 2026-12-21 · Datos: `src/data` con el formato 5 (puerto en Pesca, `reglas.caminos`, `movimiento.extraRio` 1).
Misma simulación y mismas semillas (mapa 0–4, azar 1000 + semilla), con dos cambios en la política al azar
(`tests/utiles/azar.ts`): sin `sumar-asentamiento` (ya no existe: los asentamientos se toman al entrar con
`mover-unidad`) y `construir-camino` con peso 0,05 por casilla. Ojo: los mapas no son los mismos que antes (el
inicio de Avelí ahora toca agua) y el azar elige entre otras listas, así que **no** son las mismas partidas.

### Resultado: 15 de 15 llegan

| Pueblo (cumbre) | s0 | s1 | s2 | s3 | s4 | Media | Desv. est. | IC 95 % de la media | Antes (formato 4) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tarqa (La Gran Forja) | 50 | 56 | 57 | 49 | 50 | 52,4 | 3,78 | [47,7 ; 57,1] | 50,0 |
| Avelí (El Gran Faro) | 40 | 40 | 36 | 43 | 45 | 40,8 | 3,42 | [36,6 ; 45,0] | 47,4 |
| Kauri (El Árbol del Consejo) | 42 | 47 | 41 | 38 | 40 | 41,6 | 3,36 | [37,4 ; 45,8] | 48,4 |
| Los 15 | | | | | | 44,9 | 6,37 | [41,4 ; 48,5] | 48,6 |

Mismo intervalo que arriba: t de Student, media ± t · s/√n; por pueblo n = 5 (t₀.₉₇₅,₄ = 2,776); los 15 juntos
n = 15 (t₀.₉₇₅,₁₄ = 2,145; mezcla pueblos, solo orientativo).

### Comparación con la anterior

- **Media de los 15: 48,6 → 44,9** (−3,7 turnos). Ninguna media de pueblo baja de 40, pero **Avelí (40,8) y Kauri
  (41,6) quedan justo en el borde** de la meta 40–60, y **2 partidas terminan la cumbre antes del turno 40**: Avelí
  semilla 2 (turno 36) y Kauri semilla 3 (turno 38). Los límites inferiores de sus intervalos (36,6 y 37,4) caen bajo 40.
- Avelí −6,6 y Kauri −6,8 turnos (diferencia de medias con error estándar ≈ 2,8–2,9: más de 2 errores, es un cambio
  real y no solo ruido). Tarqa +2,4 (error ≈ 2,2: no se distingue del ruido).
- Ahora los pueblos **sí se separan**: Tarqa 52,4 contra ~41 de los otros dos (diferencia ≈ 11 turnos, error ≈ 2,3).
  En 4 de las 5 partidas Tarqa terminó con **1 sola ciudad** (no compró colonos al azar y no entró a ningún
  asentamiento: le quedaron los 5 en la semilla 0), mientras Avelí y Kauri tuvieron 2–6. Es la política al azar, no
  un error: Tarqa sí puede comprar colonos (revisado a mano). Sigue valiendo lo de antes: el turno depende sobre todo
  de cuántas ciudades se juntan.
- Lo que más acelera es tomar asentamientos gratis (antes costaban 60 de cultura o 100 de oro), como anticipaba el plan.

### Qué propongo (decide datos-pueblos / integrador)

- Es el caso del paso 4 de la etapa 4c en el borde: medias ≥ 40, pero 2/15 partidas < 40. Si se quiere margen,
  subir un poco el costo del camino a la cumbre de Avelí y Kauri (p. ej. +10 % en sus 3–4 últimas propias) o
  `generacion.poblacionAsentamiento` de 2 a 1. Volver a medir con rivales en la etapa 5 (con rivales los
  asentamientos se reparten y la cumbre se atrasa), antes de tocar números.

## 4d (caminos por niveles: tierra, piedra, tren)

Fecha: 2026-12-21 · Datos: `reglas.caminos.niveles` (tierra terreno 6 · piedra Gremios de Oficio terreno 4 · tren Ruedas
Dentadas fijo 3, en 12 avos de punto). Misma simulación, mismas semillas y misma política que en la 4c
(`ALBOR_SIM=completa`, 15 partidas). El registro de cada partida ahora anota además el turno de Gremios y Ruedas,
los caminos construidos y los tramos recorridos por nivel.

### Resultado: 15 de 15 llegan, turno por turno igual que en la 4c

| Pueblo (cumbre) | s0 | s1 | s2 | s3 | s4 | Media | Desv. est. | IC 95 % de la media | 4c |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tarqa (La Gran Forja) | 50 | 56 | 57 | 49 | 50 | 52,4 | 3,78 | [47,7 ; 57,1] | 52,4 |
| Avelí (El Gran Faro) | 40 | 40 | 36 | 43 | 45 | 40,8 | 3,42 | [36,6 ; 45,0] | 40,8 |
| Kauri (El Árbol del Consejo) | 42 | 47 | 41 | 38 | 40 | 41,6 | 3,36 | [37,4 ; 45,8] | 41,6 |
| Los 15 | | | | | | 44,9 | 6,37 | [41,4 ; 48,5] | 44,9 |

(Intervalo t de Student como arriba: por pueblo n = 5, t = 2,776; los 15, n = 15, t = 2,145, solo orientativo.)

### Lectura

- **El movimiento más rápido no cambia nada aquí**: las 15 partidas son idénticas a las de la 4c (mismos turnos,
  ciudades y número de acciones). En ninguna se investigó Gremios de Oficio ni Ruedas Dentadas (no están en el camino
  a ninguna cumbre y la política investiga solo ese camino), no se construyó ningún camino (Caminos de Piedra tampoco
  está en ese camino) y no hubo ningún tramo recorrido por camino (tierra/piedra/tren = 0/0/0).
- Es lo esperado con solo tierra: el contrato pide que 12 avos con 6 × c dé lo mismo que los medios puntos, y aquí se
  ve en partidas largas reales (la búsqueda nueva elige los mismos caminos y deja el mismo movimiento).
- Consecuencia: esta simulación **no mide** el efecto de piedra y tren en el balance. Lo prueban las pruebas de
  `tests/caminos.test.ts` (tierra 4, piedra 6, tren 8 casillas; partidas al azar con las tecnologías dadas a mano),
  pero su peso en quién gana solo se verá con rivales y una IA que investigue y construya caminos (etapa 5).
- Siguen los avisos de la 4c: Avelí y Kauri justo sobre 40 y 2/15 partidas bajo 40 (Avelí s2 turno 36, Kauri s3
  turno 38). Sin cambio que proponer por la 4d.
