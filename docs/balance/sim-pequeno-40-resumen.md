# Simulación pequeno, 40 partidas (dificil)

Semillas 1 a 40; 3 jugadores IA por partida; tardó 25 s con 3 hilo(s).
Meta por aparición: 1/3 = 33.3 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [23.3 %, 43.3 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] | **no** |
| kauri | 40 | 17 | 42.5 % | [28.5 %, 57.8 %] | **no** |
| tarqa | 40 | 10 | 25.0 % | [14.2 %, 40.2 %] | **no** |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 40 | 12 | 30.0 % | [18.1 %, 45.4 %] |
| 1 | 40 | 15 | 37.5 % | [24.2 %, 53.0 %] |
| 2 | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 50 | 20 | 40.0 % | [27.6 %, 53.8 %] |
| exploradora | 35 | 11 | 31.4 % | [18.6 %, 48.0 %] |
| guerrera | 35 | 9 | 25.7 % | [14.2 %, 42.1 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 11 | 27.5 % | 38.7 |
| puntuacion | 29 | 72.5 % | 40.0 |

Decididas antes del límite: 11 de 40 (27.5 %). Turno final medio: 39.6.
Guerras declaradas por partida: 2.27; pazes firmadas: 1.10.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 40 | 0 | — |
| kauri | 40 | 4 | 38.3 |
| tarqa | 40 | 1 | 40.0 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 15.1 ms, p95 41.6 ms, máximo 97.0 ms (presupuesto: 500 ms).

## Avisos

- El pueblo aveli no cumple el criterio: IC [20.1 %, 48.0 %].
- El pueblo kauri no cumple el criterio: IC [28.5 %, 57.8 %].
- El pueblo tarqa no cumple el criterio: IC [14.2 %, 40.2 %].
- La vía puntuacion se lleva más del 70 % de las victorias (72.5 %).
