# Simulación mediano, 500 partidas (dificil)

Semillas 1 a 500; 5 jugadores IA por partida; tardó 1599 s con 3 hilo(s).
Meta por aparición: 1/5 = 20.0 %; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [10.0 %, 30.0 %].

## Por pueblo

| pueblo | n | victorias | p̂ | IC 95 % (Wilson) | ¿balanceado? |
| --- | --- | --- | --- | --- | --- |
| aveli | 824 | 210 | 25.5 % | [22.6 %, 28.6 %] | sí |
| kauri | 854 | 130 | 15.2 % | [13.0 %, 17.8 %] | sí |
| tarqa | 822 | 160 | 19.5 % | [16.9 %, 22.3 %] | sí |

## Por asiento

| asiento | n | victorias | p̂ | IC 95 % (Wilson) |
| --- | --- | --- | --- | --- |
| 0 | 500 | 97 | 19.4 % | [16.2 %, 23.1 %] |
| 1 | 500 | 129 | 25.8 % | [22.2 %, 29.8 %] |
| 2 | 500 | 117 | 23.4 % | [19.9 %, 27.3 %] |
| 3 | 500 | 93 | 18.6 % | [15.4 %, 22.2 %] |
| 4 | 500 | 64 | 12.8 % | [10.2 %, 16.0 %] |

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
| ciencia | 152 | 30.4 % | 56.5 |
| puntuacion | 348 | 69.6 % | 60.0 |

Decididas antes del límite: 152 de 500 (30.4 %). Turno final medio: 58.9.
Guerras declaradas por partida: 11.58; pazes firmadas: 5.06.

## Cumbre (turno en que se completa)

| pueblo | apariciones | llegaron | turno medio |
| --- | --- | --- | --- |
| aveli | 824 | 788 | 44.7 |
| kauri | 854 | 847 | 43.5 |
| tarqa | 822 | 819 | 42.9 |

## Errores y tiempos de la IA

Errores: 0.
Tiempo por turno de un rival: media 31.7 ms, p95 100.1 ms, máximo 456.3 ms (presupuesto: 500 ms).

## Avisos

Ninguno: cumple el criterio de P5-13.
