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
