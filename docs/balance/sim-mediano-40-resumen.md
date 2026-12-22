# Simulación mediano, 40 partidas (dificil)

Semillas 1 a 40; 5 jugadores IA por partida; tardó 179 s con 3 hilo(s).
Meta por aparición: 1/5 = 20.0 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [10.0 %, 30.0 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 65 | 17 | 26.2 % | [17.0 %, 38.0 %] | **no** |
| kauri | 68 | 12 | 17.6 % | [10.4 %, 28.4 %] | sí |
| tarqa | 67 | 11 | 16.4 % | [9.4 %, 27.1 %] | **no** |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 40 | 8 | 20.0 % | [10.5 %, 34.8 %] |
| 1 | 40 | 10 | 25.0 % | [14.2 %, 40.2 %] |
| 2 | 40 | 10 | 25.0 % | [14.2 %, 40.2 %] |
| 3 | 40 | 5 | 12.5 % | [5.5 %, 26.1 %] |
| 4 | 40 | 7 | 17.5 % | [8.7 %, 32.0 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 74 | 24 | 32.4 % | [22.9 %, 43.7 %] |
| exploradora | 64 | 13 | 20.3 % | [12.3 %, 31.7 %] |
| guerrera | 62 | 3 | 4.8 % | [1.7 %, 13.3 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 21 | 52.5 % | 54.8 |
| puntuacion | 19 | 47.5 % | 60.0 |

Decididas antes del límite: 21 de 40 (52.5 %). Turno final medio: 57.3.
Guerras declaradas por partida: 10.57; pazes firmadas: 4.08.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 65 | 62 | 44.0 |
| kauri | 68 | 68 | 43.4 |
| tarqa | 67 | 67 | 43.0 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 45.2 ms, p95 126.7 ms, máximo 306.3 ms (presupuesto: 500 ms).

## Avisos

- El pueblo aveli no cumple el criterio: IC [17.0 %, 38.0 %].
- El pueblo tarqa no cumple el criterio: IC [9.4 %, 27.1 %].
