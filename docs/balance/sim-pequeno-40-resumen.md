# Simulación pequeno, 40 partidas (dificil)

Semillas 1 a 40; 3 jugadores IA por partida; tardó 31 s con 3 hilo(s).
Meta por aparición: 1/3 = 33.3 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [23.3 %, 43.3 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 40 | 11 | 27.5 % | [16.1 %, 42.8 %] | **no** |
| kauri | 40 | 19 | 47.5 % | [32.9 %, 62.5 %] | **no** |
| tarqa | 40 | 10 | 25.0 % | [14.2 %, 40.2 %] | **no** |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] |
| 1 | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] |
| 2 | 40 | 14 | 35.0 % | [22.1 %, 50.5 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 50 | 16 | 32.0 % | [20.8 %, 45.8 %] |
| exploradora | 35 | 13 | 37.1 % | [23.2 %, 53.7 %] |
| guerrera | 35 | 11 | 31.4 % | [18.6 %, 48.0 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 1 | 2.5 % | 39.0 |
| puntuacion | 39 | 97.5 % | 40.0 |

Decididas antes del límite: 1 de 40 (2.5 %). Turno final medio: 40.0.
Guerras declaradas por partida: 2.20; pazes firmadas: 1.10.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 40 | 3 | 38.3 |
| kauri | 40 | 7 | 39.1 |
| tarqa | 40 | 1 | 40.0 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 18.2 ms, p95 52.8 ms, máximo 193.4 ms (presupuesto: 500 ms).

## Avisos

- El pueblo aveli no cumple el criterio: IC [16.1 %, 42.8 %].
- El pueblo kauri no cumple el criterio: IC [32.9 %, 62.5 %].
- El pueblo tarqa no cumple el criterio: IC [14.2 %, 40.2 %].
- La vía puntuacion se lleva más del 70 % de las victorias (97.5 %).
- Menos de 1 de cada 10 partidas se decide antes del límite (2.5 %).
