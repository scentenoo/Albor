# Simulación pequeno, 500 partidas (dificil)

Semillas 1 a 500; 3 jugadores IA por partida; tardó 195 s con 3 hilo(s).
Meta por aparición: 1/3 = 33.3 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [23.3 %, 43.3 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 500 | 158 | 31.6 % | [27.7 %, 35.8 %] | sí |
| kauri | 500 | 177 | 35.4 % | [31.3 %, 39.7 %] | sí |
| tarqa | 500 | 165 | 33.0 % | [29.0 %, 37.2 %] | sí |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 500 | 170 | 34.0 % | [30.0 %, 38.3 %] |
| 1 | 500 | 177 | 35.4 % | [31.3 %, 39.7 %] |
| 2 | 500 | 153 | 30.6 % | [26.7 %, 34.8 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 510 | 178 | 34.9 % | [30.9 %, 39.1 %] |
| exploradora | 501 | 208 | 41.5 % | [37.3 %, 45.9 %] |
| guerrera | 489 | 114 | 23.3 % | [19.8 %, 27.3 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 154 | 30.8 % | 38.6 |
| puntuacion | 346 | 69.2 % | 40.0 |

Decididas antes del límite: 154 de 500 (30.8 %). Turno final medio: 39.6.
Guerras declaradas por partida: 2.50; pazes firmadas: 1.23.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 500 | 1 | 40.0 |
| kauri | 500 | 39 | 39.1 |
| tarqa | 500 | 20 | 38.9 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 9.7 ms, p95 29.8 ms, máximo 128.1 ms (presupuesto: 500 ms).

## Avisos

Ninguno: cumple el criterio de P5-13.
