# Simulación mediano, 40 partidas (dificil)

Semillas 1 a 40; 5 jugadores IA por partida; tardó 206 s con 3 hilo(s).
Meta por aparición: 1/5 = 20.0 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [10.0 %, 30.0 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 65 | 17 | 26.2 % | [17.0 %, 38.0 %] | **no** |
| kauri | 68 | 9 | 13.2 % | [7.1 %, 23.3 %] | **no** |
| tarqa | 67 | 14 | 20.9 % | [12.9 %, 32.1 %] | **no** |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 40 | 10 | 25.0 % | [14.2 %, 40.2 %] |
| 1 | 40 | 7 | 17.5 % | [8.7 %, 32.0 %] |
| 2 | 40 | 11 | 27.5 % | [16.1 %, 42.8 %] |
| 3 | 40 | 8 | 20.0 % | [10.5 %, 34.8 %] |
| 4 | 40 | 4 | 10.0 % | [4.0 %, 23.1 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 74 | 18 | 24.3 % | [16.0 %, 35.2 %] |
| exploradora | 64 | 14 | 21.9 % | [13.5 %, 33.4 %] |
| guerrera | 62 | 8 | 12.9 % | [6.7 %, 23.4 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 19 | 47.5 % | 56.2 |
| puntuacion | 21 | 52.5 % | 60.0 |

Decididas antes del límite: 19 de 40 (47.5 %). Turno final medio: 58.2.
Guerras declaradas por partida: 11.13; pazes firmadas: 4.35.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 65 | 63 | 44.0 |
| kauri | 68 | 68 | 43.5 |
| tarqa | 67 | 66 | 42.9 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 50.8 ms, p95 151.6 ms, máximo 564.8 ms (presupuesto: 500 ms).

## Avisos

- El pueblo aveli no cumple el criterio: IC [17.0 %, 38.0 %].
- El pueblo kauri no cumple el criterio: IC [7.1 %, 23.3 %].
- El pueblo tarqa no cumple el criterio: IC [12.9 %, 32.1 %].
