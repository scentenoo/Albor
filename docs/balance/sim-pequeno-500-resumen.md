# Simulación pequeno, 500 partidas (dificil)

Semillas 1 a 500; 3 jugadores IA por partida; tardó 206 s con 3 hilo(s).
Meta por aparición: 1/3 = 33.3 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [23.3 %, 43.3 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 500 | 163 | 32.6 % | [28.6 %, 36.8 %] | sí |
| kauri | 500 | 187 | 37.4 % | [33.3 %, 41.7 %] | sí |
| tarqa | 500 | 150 | 30.0 % | [26.1 %, 34.2 %] | sí |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 500 | 171 | 34.2 % | [30.2 %, 38.5 %] |
| 1 | 500 | 178 | 35.6 % | [31.5 %, 39.9 %] |
| 2 | 500 | 151 | 30.2 % | [26.3 %, 34.4 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 510 | 164 | 32.2 % | [28.2 %, 36.3 %] |
| exploradora | 501 | 220 | 43.9 % | [39.6 %, 48.3 %] |
| guerrera | 489 | 116 | 23.7 % | [20.2 %, 27.7 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 105 | 21.0 % | 38.7 |
| puntuacion | 395 | 79.0 % | 40.0 |

Decididas antes del límite: 105 de 500 (21.0 %). Turno final medio: 39.7.
Guerras declaradas por partida: 2.55; pazes firmadas: 1.26.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 500 | 1 | 40.0 |
| kauri | 500 | 46 | 39.1 |
| tarqa | 500 | 29 | 38.4 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 10.3 ms, p95 31.8 ms, máximo 212.0 ms (presupuesto: 500 ms).

## Avisos

- La vía puntuacion se lleva más del 70 % de las victorias (79.0 %).
