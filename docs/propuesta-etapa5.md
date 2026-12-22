# Propuesta de la Etapa 5 — Rivales y victorias

Borrador del arquitecto (21 dic 2026). **Nada de esto está aplicado**: los contratos siguen en el
formato 5 mientras dura la etapa 4c. Samir responde cada pregunta con la letra (o "la recomendada") y
recién entonces se escribe el formato 6.

Qué ya existe en el contrato y no se pregunta: partidas que empiezan en **paz**; acciones
`declarar-guerra`, `proponer-paz`, `responder-paz`; vías `dominio`, `ciencia` y `puntuacion`; "seguir
jugando" tras ganar hasta el límite de turnos; la IA no mira casillas que no ha visto.

---

## Rivales y dificultad

**P5-1. ¿Cuántos rivales y se pueden elegir?**
- a) Fijo: 2 en pequeño, 4 en mediano (lo que hay hoy en `reglas.json`).
- b) **Se elige al empezar: 1 o 2 en pequeño, 2 a 4 en mediano; por defecto el máximo.** *(recomendada)*
- c) Libre de 0 a 6 en cualquier mapa.

*Por qué b:* el motor ya acepta menos rivales; jugar contra 1 sirve para aprender y probar en el iPad,
y no abre mapas llenos que no hemos medido.

**P5-2. ¿Qué cambia entre Fácil y Difícil?**
- a) Solo bonos: Difícil empieza con más oro y ciencia.
- b) **Solo mejor juego: Fácil se equivoca a propósito (a veces elige la 2.ª o 3.ª mejor acción, no
  frena al líder); Difícil elige siempre la mejor y se coordina contra quien va ganando. Sin bonos.** *(recomendada)*
- c) Mejor juego y además +10 % de oro en Difícil.

*Por qué b:* es lo que pide el diseño ("inteligente, no tramposa") y deja las ventajas para un tercer
nivel futuro. Los "errores" se sacan del azar con semilla, así que una partida se puede repetir igual.

**P5-3. ¿Cuántas personalidades en el MVP?**
- a) Una sola, `equilibrada` (lo que dice el plan hoy).
- b) **Tres: guerrera, constructora y exploradora.** *(recomendada)*
- c) Las seis del diseño.

*Por qué b:* la IA puntúa acciones; una personalidad es solo un juego de **pesos** distinto (la
guerrera valora atacar y comprar tropas; la constructora, edificios, Horizonte y caminos; la
exploradora, fundar, tomar asentamientos y explorar). Es barato y se siente. Seis multiplican las
simulaciones de balance. Los nombres finales los propone datos-pueblos.

**P5-4. ¿Cómo se nota la personalidad?**
- a) No se dice: se descubre jugando.
- b) **Se dice al conocerlo (una frase del líder y un emblema en su tarjeta de diplomacia) y se ve en
  lo que hace.** *(recomendada)*
- c) Se muestra desde el inicio en la pantalla de elegir pueblo.

*Por qué b:* da información útil sin llenar la pantalla, y premia explorar.

---

## Diplomacia

**P5-5. ¿Qué estados hay?**
- a) Solo paz y guerra.
- b) **Paz, guerra y tregua: al firmar la paz quedan 5 turnos de tregua en que nadie puede volver a
  declarar guerra.** *(recomendada)*
- c) Además alianza (pelear juntos contra un tercero).

*Por qué b:* sin tregua, la IA podría firmar paz y atacar al turno siguiente; `tregua` ya existe en el
contrato, solo falta su duración en las reglas. La alianza pide confianza y votos: mejor después.

**P5-6. ¿Cómo empieza una guerra?**
- a) Al instante, con la acción `declarar-guerra`, sin aviso.
- b) **Al instante, pero la IA avisa un turno antes ("Tarqa mira tus fronteras con recelo") cuando
  ya decidió atacarte.** *(recomendada)*
- c) Atacar sin declarar la declara sola.

*Por qué b:* el humano tiene un turno para reaccionar y la IA se siente con intención, no al azar.
Atacar sin declarar (c) sigue rechazado, como hoy: la previsión de combate exige estar en guerra.

**P5-7. ¿Cuándo acepta la IA una paz?**
- a) Nunca mientras vaya ganando la guerra; siempre si va perdiendo.
- b) **Por puntaje: acepta si su fuerza militar cerca del frente es menor que la tuya o si lleva 10+
  turnos en guerra; dice el motivo en una frase.** *(recomendada)*
- c) Al azar con semilla.

---

## Victorias

**P5-8. ¿Qué victorias hay en el MVP?**
- a) **Dominio (todas las capitales originales), Ciencia (2 o 3 etapas del Proyecto Horizonte en
  Academias) y Puntuación al límite. La cumbre sigue siendo un empujón, no una victoria.** *(recomendada)*
- b) Las tres de (a) más una Cultura sencilla (la mayor cultura acumulada durante 10 turnos).
- c) Las tres de (a) más Economía (reserva de oro).

*Por qué a:* ya están en el contrato y en los datos; Cultura y Economía bien hechas necesitan
influencia y rutas comerciales, que aún no existen. Quedan para después sin cambiar el formato
(`ViaVictoriaFutura`).

**P5-9. ¿Si gana un rival, qué pasa?**
- a) Termina la partida y sale la crónica.
- b) **Aviso grande "Kauri ganó por Ciencia" con dos botones: "Ver crónica" o "Seguir jugando"
  hasta el límite (puedes ganar otra vía como medalla).** *(recomendada)*

**P5-10. ¿Cómo se ve el progreso de cada victoria?**
- a) Un panel con barras exactas de todos los pueblos, siempre.
- b) **Un panel (al tocar los puntos arriba) con una barra por vía y por pueblo, pero solo de los
  pueblos que ya conociste; los demás salen como "?".** *(recomendada)*
- c) Solo el tuyo; de los rivales, nada.

*Por qué b:* el diseño quiere que sepas "a quién frenar", y conocer rivales vale la pena. Las barras
ya las da `progresoVictorias` ("2 de 3 capitales", "1 de 2 etapas").

---

## Lo que ves del rival

**P5-11. ¿Qué avisos salen?** (uno a la vez, abajo al centro)
- a) Solo los que pasan dentro de tu vista.
- b) **Los de tu vista, más 4 avisos públicos: guerra declarada o paz, ciudad tuya perdida, cumbre
  terminada, y "X está cerca de ganar" (al pasar 75 % de una vía).** *(recomendada)*
- c) Todo lo que hace cada rival.

---

## Turno de la IA en el iPad

**P5-12. ¿Cuánto tarda y se ve?**
- a) Instantáneo: al terminar tu turno aparece el resumen.
- b) **Meta: pensar menos de 0,5 s por rival en mediano. Luego se reproducen solo los movimientos
  dentro de tu vista, rápido (≈ 0,3 s cada uno), con un botón "Saltar"; al final, un resumen de 3
  líneas.** *(recomendada)*
- c) Todo animado, a velocidad normal.

*Por qué b:* esperar nunca alarga la partida (máx. ~2 s por ronda en mediano) y aun así ves llegar
al enemigo. La animación de salto y embestida ya existe desde la etapa 4b.

---

## Cómo mide el balance `npm run sim`

**P5-13. ¿Qué se mide y cuándo está balanceado?** Solo IA contra IA, todas en Difícil, pueblos y
asientos (orden de turno) sorteados con la semilla de cada partida.

Métricas por partida (una fila del CSV): semilla, mapa, ganador, pueblo y asiento del ganador, vía,
turno de la victoria, si llegó al límite, puntos de cada uno, y errores (debe ser 0).

Lo principal es la **proporción de victorias por pueblo**, p̂ = victorias / partidas en que jugó, con
su **intervalo de confianza del 95 % de Wilson** (mejor que el de Wald cuando p está lejos de 0,5 o
n es chico). Con 3 jugadores la meta es p ≈ 1/3. Con n = 500 partidas, el IC mide unos **±4 puntos**
(1,96 · √(0,33 · 0,67 / 500) ≈ 0,041).

- a) Balanceado si **p̂** de cada pueblo está entre 23 % y 43 % (1/3 ± 10, lo que dice el plan hoy).
- b) **Balanceado si el IC 95 % entero de cada pueblo cae dentro de 23 %–43 %** (en la práctica,
  p̂ entre ~27 % y ~39 %). Además, como avisos: ningún asiento gana más de 1/3 + 10 (ventaja de jugar
  primero), ninguna vía da más del 70 % de las victorias, y al menos 1 de cada 10 partidas se decide
  antes del límite. *(recomendada)*
- c) Prueba χ² de igualdad entre pueblos con p > 0,05.

*Por qué b:* "estamos 95 % seguros de que la tasa real está a menos de 10 puntos de 1/3" es más
honesto que mirar solo p̂. La χ² (c) se informa, pero con n grande rechaza diferencias chicas que no
importan, y con n chico no rechaza nada: no sirve sola como criterio.

Muestra: **500 partidas en pequeño y 500 en mediano** (en mediano se repiten pueblos; se cuenta por
aparición). Si un pueblo queda fuera, datos-pueblos ajusta una ronda y se repite.

---

## Borrador del reparto

| Orden | Quién | Qué |
| --- | --- | --- |
| 0 | A | Formato 6 con las respuestas: personalidades, `reglas.diplomacia` (tregua, aviso), elección de rivales en `ConfigPartida`, eventos de aviso y de "cerca de ganar" |
| 1 | M | Guerra, paz y tregua; Dominio y Ciencia; `progresoVictorias`; aviso del rival ganador y "seguir jugando" |
| 1 | D ‖ M | Pesos de las 3 personalidades y frases de líder (JSON en `src/data/`) |
| 2 | IA (tras M) | `src/engine/ai/`: puntaje de acciones, 3 personalidades, 2 dificultades, frenar al líder en Difícil, aviso previo de guerra, aceptar paz; `scripts/sim.ts` con CSV |
| 2 | UI ‖ IA | Elegir rivales y dificultad; tarjeta de diplomacia al tocar la capital rival; panel de victorias con "?"; reproducción del turno rival con "Saltar"; resumen de 3 líneas |
| 3 | P | Pruebas de cada victoria, tregua y límite; cronómetro del turno de la IA; 500 + 500 simulaciones con IC de Wilson en `docs/balance/`; cumbre con rivales; 60+ unidades |
| 4 | D | Una ronda de ajuste según el informe |
| 5 | A | Revisión de contratos y cierre |

## Criterios de cierre

- `npx tsc --noEmit`, `npm test` y `npm run build` en verde.
- 1000 simulaciones sin errores; todas terminan en o antes del límite.
- Cada pueblo dentro del criterio de P5-13 en los dos mapas.
- Turno de la IA: menos de 0,5 s por rival en mediano (medido en Node; se revisa a ojo en el iPad).
- En el iPad: una partida pequeña completa contra 2 rivales, con al menos una guerra y una paz, el
  panel de victorias y la reproducción del turno rival a 60 fps.
