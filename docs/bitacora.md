# Bitácora del equipo

## 2026-12-21 · arquitecto · Etapa 0 — plan y primer borrador de contratos
**Hice:** `docs/plan.md` (etapas 0–6 con fechas, quién hace qué y en qué orden, pruebas de cierre,
cómo probar en el iPad, nota de la etapa 7, 11 riesgos/decisiones a–k). `src/engine/types.ts`
(estado JSON puro, mundos, niebla, acciones, eventos, previsión de combate, API `crearMotor(datos)
→ Motor`, `JugarTurnoIA`, tipos de datos `Def*`, `Efecto`, reglas). `docs/contratos.md` (flujo,
11 invariantes, productor/consumidor de cada tipo, decisiones a revisar, historial).
Árbol mínimo (era de las Aldeas del tronco) ya en la etapa 3 para probar `investigar` temprano.
**Pruebas que corrí:** ninguna con compilador: en esta PC no hay Node en Windows y **WSL no está
instalado** (`wsl.exe` lo dice). Revisé `types.ts` a mano (sin imports, sin `enum`, solo tipos).
Primer `npx tsc --noEmit` queda para la etapa 0, apenas exista `package.json`.
**Necesito de otros:** Samir: instalar WSL + Node (nvm, LTS) y decidir dónde vive el repo (riesgo g).
Integrador: correr `tsc` sobre `types.ts` al armar el proyecto y avisarme si falla.
**Propuestas de cambio de contrato:** ninguna (borrador inicial aprobado de antemano).

## 2026-12-21 · arquitecto · Etapa 0 — plan ajustado a las decisiones de Samir
**Hice:** `docs/plan.md`: etapa 0 sin WSL (Node LTS en Windows con `winget`, comandos en PowerShell
desde `C:\dev\albor`, firewall para redes privadas), tarea del integrador para crear el Static Site
en Render (`npm ci && npm run build`, `dist`, auto-deploy en `main`, con confirmación de Samir);
quité WSL de las etapas 1–6 y GitHub Pages de todo el plan; WSL queda solo en la etapa 7. La tabla
de riesgos pasa a "Decisiones tomadas (21 dic)" + "Riesgos abiertos" (c, j, k).
`docs/contratos.md`: decisiones 5 (pueblos repetibles) y 6 (estabilidad fuera) marcadas como
confirmadas; sin cambio de contrato. `types.ts` sin cambios (Horizonte 3/2 ya vive en `reglasPorTamano`).
**Pruebas que corrí:** `grep` de "WSL"/"Pages" en el plan (solo quedan en la etapa 7 y en la decisión
de Node). Sin `tsc`: todavía no hay `package.json`.
**Necesito de otros:** datos-pueblos (etapa 1): `etapasHorizonte` 3 en mediano y 2 en pequeño en
`reglas.json`. Integrador: crear el sitio en Render cuando Samir confirme.
**Propuestas de cambio de contrato:** ninguna.

## 2026-12-21 · integrador · Etapa 0 — punto de partida para la próxima sesión
**Hice:** repo movido a `C:\dev\albor` (remote y commits intactos), `.gitattributes` LF, plan y CLAUDE.md ajustados. Node v26.15.1 (LTS) y npm 11.21.3 instalados en Windows.
**Versiones vistas hoy (npm view):** vite 8.4.5, typescript 7.1.2, three 0.188.0, @types/three 0.187.0, vitest 5.1.2. Varias salieron esta semana: fijar versiones exactas y preferir la última que tenga al menos 2 semanas; revisar con Context7 la config de Vite 8 y Vitest 5 antes de escribirla.
**Siguiente:** etapa 0, paso 2 (integrador): package.json, tsconfig estricto, vite.config.ts con `base: './'`, compilar `types.ts` con tsc. Luego interfaz-arte ‖ pruebas-balance. Push y sitio en Render solo con confirmación de Samir.
