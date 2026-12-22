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
| 0 | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] |
| 1 | 40 | 14 | 35.0 % | [22.1 %, 50.5 %] |
| 2 | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 50 | 19 | 38.0 % | [25.9 %, 51.8 %] |
| exploradora | 35 | 11 | 31.4 % | [18.6 %, 48.0 %] |
| guerrera | 35 | 10 | 28.6 % | [16.3 %, 45.1 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 10 | 25.0 % | 38.5 |
| puntuacion | 30 | 75.0 % | 40.0 |

Decididas antes del límite: 10 de 40 (25.0 %). Turno final medio: 39.6.
Guerras declaradas por partida: 2.20; pazes firmadas: 1.02.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 40 | 0 | — |
| kauri | 40 | 3 | 38.0 |
| tarqa | 40 | 1 | 40.0 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 15.2 ms, p95 41.7 ms, máximo 141.7 ms (presupuesto: 500 ms).

## Avisos

- El pueblo aveli no cumple el criterio: IC [20.1 %, 48.0 %].
- El pueblo kauri no cumple el criterio: IC [28.5 %, 57.8 %].
- El pueblo tarqa no cumple el criterio: IC [14.2 %, 40.2 %].
- La vía puntuacion se lleva más del 70 % de las victorias (75.0 %).
