# Simulación mediano, 40 partidas (dificil)

Semillas 1 a 40; 5 jugadores IA por partida; tardó 187 s con 3 hilo(s).
Meta por aparición: 1/5 = 20.0 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [10.0 %, 30.0 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 65 | 29 | 44.6 % | [33.2 %, 56.7 %] | **no** |
| kauri | 68 | 1 | 1.5 % | [0.3 %, 7.9 %] | **no** |
| tarqa | 67 | 10 | 14.9 % | [8.3 %, 25.3 %] | **no** |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 40 | 2 | 5.0 % | [1.4 %, 16.5 %] |
| 1 | 40 | 13 | 32.5 % | [20.1 %, 48.0 %] |
| 2 | 40 | 9 | 22.5 % | [12.3 %, 37.5 %] |
| 3 | 40 | 9 | 22.5 % | [12.3 %, 37.5 %] |
| 4 | 40 | 7 | 17.5 % | [8.7 %, 32.0 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 74 | 22 | 29.7 % | [20.5 %, 40.9 %] |
| exploradora | 64 | 17 | 26.6 % | [17.3 %, 38.5 %] |
| guerrera | 62 | 1 | 1.6 % | [0.3 %, 8.6 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 38 | 95.0 % | 49.4 |
| puntuacion | 2 | 5.0 % | 60.0 |

Decididas antes del límite: 38 de 40 (95.0 %). Turno final medio: 50.0.
Guerras declaradas por partida: 8.03; pazes firmadas: 3.08.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 65 | 59 | 43.8 |
| kauri | 68 | 62 | 42.8 |
| tarqa | 67 | 61 | 42.3 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 52.8 ms, p95 162.9 ms, máximo 456.8 ms (presupuesto: 500 ms).

## Avisos

- El pueblo aveli no cumple el criterio: IC [33.2 %, 56.7 %].
- El pueblo kauri no cumple el criterio: IC [0.3 %, 7.9 %].
- El pueblo tarqa no cumple el criterio: IC [8.3 %, 25.3 %].
- El asiento 1 gana demasiado: p̂ = 32.5 %.
- La vía ciencia se lleva más del 70 % de las victorias (95.0 %).
