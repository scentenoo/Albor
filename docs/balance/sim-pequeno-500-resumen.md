# Simulación pequeno, 500 partidas (dificil)

Semillas 1 a 500; 3 jugadores IA por partida; tardó 193 s con 3 hilo(s).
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
| 1 | 500 | 177 | 35.4 % | [31.3 %, 39.7 %] |
| 2 | 500 | 152 | 30.4 % | [26.5 %, 34.6 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 510 | 165 | 32.4 % | [28.4 %, 36.5 %] |
| exploradora | 501 | 219 | 43.7 % | [39.4 %, 48.1 %] |
| guerrera | 489 | 116 | 23.7 % | [20.2 %, 27.7 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 101 | 20.2 % | 38.7 |
| puntuacion | 399 | 79.8 % | 40.0 |

Decididas antes del límite: 101 de 500 (20.2 %). Turno final medio: 39.7.
Guerras declaradas por partida: 2.55; pazes firmadas: 1.27.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 500 | 1 | 40.0 |
| kauri | 500 | 47 | 39.1 |
| tarqa | 500 | 29 | 38.4 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 9.6 ms, p95 29.4 ms, máximo 125.1 ms (presupuesto: 500 ms).

## Avisos

- La vía puntuacion se lleva más del 70 % de las victorias (79.8 %).
