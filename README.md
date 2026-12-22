# Albor

Juego de estrategia por turnos en un mapa de hexágonos, hecho para jugarse con los dedos en el Safari del iPad.
Eliges un pueblo (Tarqa, Avelí o Kauri), fundas ciudades, investigas, abres caminos y puertos, y compites contra
rivales manejados por la computadora. Cada partida termina en un límite de turnos.

Jugar: **https://albor-lkgj.onrender.com** (en el iPad, *Compartir → Agregar a inicio* para tenerlo como app).

## Cómo se gana

| Victoria | Qué pide |
| --- | --- |
| Dominio | Tomar todas las capitales rivales |
| Ciencia | Completar las etapas del Proyecto Horizonte |
| Puntuación | Tener más puntos al llegar al límite de turnos |

| Mapa | Tamaño | Turnos |
| --- | --- | --- |
| Pequeño | 16 × 16 | 40 |
| Mediano | 24 × 24 | 60 |

La partida se guarda sola en el navegador y se retoma con **Seguir partida**. Al terminar, una crónica muestra
gráficas turno a turno y los momentos clave.

## Correrlo en tu computador

Necesitas Node LTS. En PowerShell, dentro de la carpeta del proyecto:

```powershell
npm install
npm run dev -- --host     # abre la dirección de red en el Safari del iPad (misma Wi-Fi)
```

| Comando | Para qué |
| --- | --- |
| `npm test` | Pruebas (Vitest). Usar este y no `npx vitest` |
| `npm run typecheck` | Revisión de tipos de TypeScript |
| `npm run build` | Carpeta estática en `dist/`, con rutas relativas |
| `npm run sim -- --partidas 500 --mapa mediano` | Simula partidas entre IA y escribe CSV y resumen en `docs/balance/` |
| `npm run capturas` | Capturas de pantalla con Playwright |

Cada push a `main` se publica solo en Render.

## Cómo está hecho

TypeScript estricto, Vite y Three.js. La interfaz es HTML y CSS simple sobre el lienzo 3D, sin framework.

```
src/engine/   reglas del juego: puro, determinista, corre en Node (sin pantalla)
src/engine/ai/  rivales de la computadora
src/data/     pueblos, tecnologías, unidades, edificios y terrenos en JSON
src/render/   mapa 3D (solo lee el estado)
src/ui/       tarjetas, árbol de investigación, diplomacia, crónica, guardado
tests/        pruebas
docs/         diseño, plan por etapas, contratos, bitácora y balance
```

- **Motor determinista:** el azar sale de una semilla guardada en la partida. La misma semilla y las mismas
  acciones dan siempre el mismo resultado, y el combate previsto es exactamente el que ocurre.
- **Contratos:** los tipos compartidos viven en `src/engine/types.ts` y se explican en `docs/contratos.md`.
- **Plan:** el estado de cada etapa y lo que queda pendiente están en `docs/plan.md`.

## Créditos

Juego original. Los modelos 3D son CC0 de KayKit y Quaternius; el detalle está en
[`public/assets/LICENCIAS.md`](public/assets/LICENCIAS.md).
