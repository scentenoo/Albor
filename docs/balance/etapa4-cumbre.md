# Etapa 4 — ¿llega cada pueblo a su cumbre en 60 turnos?

Fecha: 2026-12-21 · Autor: pruebas-balance · Datos: los de `src/data` al cierre del paso 3 de la etapa 4.

## Cómo se simuló

- Mapa **mediano** (24×24, límite 60 turnos), **1 jugador**, semillas del mapa **0 a 4**, para Tarqa, Avelí y Kauri (15 partidas).
- Sin IA: acciones al azar con semilla (`aleatorio.ts`, semilla de la prueba = 1000 + semilla del mapa) y esta política
  (`politicaCumbre` en `tests/utiles/azar.ts`):
  1. si puede fundar, funda;
  2. si no está investigando algo del camino a la cumbre, elige la **más barata** del camino (costo real; empate: id);
  3. si no, otra acción válida al azar (sin investigar), o termina el turno (prob. 0,15 o tras 25 acciones).
- "Camino" = la cumbre y sus requisitos cerrados (12 tecnologías en Tarqa y Avelí, 13 en Kauri).
- Prueba oficial: `tests/cumbre.test.ts`. Con `npm test` corre solo la semilla 0 de cada pueblo (3 partidas, ~5 s).
  Las 15 (~30 s), en PowerShell:

```powershell
$env:ALBOR_SIM = 'completa'; npm test -- tests/cumbre.test.ts --silent=false; Remove-Item Env:ALBOR_SIM
```

## Resultado: 15 de 15 llegan

Turno en que se completa la cumbre:

| Pueblo (cumbre) | s0 | s1 | s2 | s3 | s4 | Media | Desv. est. | IC 95 % de la media |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tarqa (La Gran Forja) | 50 | 55 | 50 | 49 | 46 | 50,0 | 3,24 | [46,0 ; 54,0] |
| Avelí (El Gran Faro) | 56 | 48 | 46 | 43 | 44 | 47,4 | 5,18 | [41,0 ; 53,8] |
| Kauri (El Árbol del Consejo) | 42 | 55 | 43 | 51 | 51 | 48,4 | 5,64 | [41,4 ; 55,4] |
| Los 15 | | | | | | 48,6 | 4,58 | |

**Intervalo:** t de Student con n = 5 (4 grados de libertad): media ± t₀.₉₇₅,₄ · s/√5, con t₀.₉₇₅,₄ = 2,776 y s la
desviación estándar muestral (divide por n − 1). Supone turnos aproximadamente normales; con 5 datos es solo orientativo.

## Lectura

- Ninguna partida queda cerca del límite por arriba: la más tardía es el turno 56 (Avelí, semilla 0, con 1 sola ciudad).
- Las tres medias están a menos de 3 turnos entre sí y sus intervalos se superponen casi enteros: con n = 5 no hay
  diferencia que se pueda distinguir entre pueblos.
- El turno parece depender más de cuántas ciudades se fundan al azar (1–4 al final) que del pueblo; no se midió aparte.
- Ojo para la etapa 5 (lo mismo que anotó datos-pueblos): esta política investiga solo el camino. Un jugador o una IA que
  también investiga el tronco llegará más tarde; hay que volver a medir con rivales.
