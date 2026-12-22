# Simulación mediano, 500 partidas (dificil)

Semillas 1 a 500; 5 jugadores IA por partida; tardó 1597 s con 3 hilo(s).
Meta por aparición: 1/5 = 20.0 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [10.0 %, 30.0 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 824 | 199 | 24.2 % | [21.4 %, 27.2 %] | sí |
| kauri | 854 | 139 | 16.3 % | [14.0 %, 18.9 %] | sí |
| tarqa | 822 | 162 | 19.7 % | [17.1 %, 22.6 %] | sí |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 500 | 101 | 20.2 % | [16.9 %, 23.9 %] |
| 1 | 500 | 133 | 26.6 % | [22.9 %, 30.6 %] |
| 2 | 500 | 112 | 22.4 % | [19.0 %, 26.3 %] |
| 3 | 500 | 87 | 17.4 % | [14.3 %, 21.0 %] |
| 4 | 500 | 67 | 13.4 % | [10.7 %, 16.7 %] |

## Por personalidad

| personalidad | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| constructora | 828 | 170 | 20.5 % | [17.9 %, 23.4 %] |
| exploradora | 841 | 231 | 27.5 % | [24.6 %, 30.6 %] |
| guerrera | 831 | 99 | 11.9 % | [9.9 %, 14.3 %] |

## Vías de victoria

| vía | partidas | proporción | turno medio |
| --- | --- | --- | --- |
| dominio | 0 | 0.0 % | — |
| ciencia | 163 | 32.6 % | 56.5 |
| puntuacion | 337 | 67.4 % | 60.0 |

Decididas antes del límite: 163 de 500 (32.6 %). Turno final medio: 58.8.
Guerras declaradas por partida: 11.57; pazes firmadas: 5.03.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 824 | 790 | 44.8 |
| kauri | 854 | 846 | 43.4 |
| tarqa | 822 | 819 | 42.9 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 31.9 ms, p95 101.4 ms, máximo 587.0 ms (presupuesto: 500 ms).

## Avisos

Ninguno: cumple el criterio de P5-13.
