# Registro de Auditoría (AUDIT_LOG)

## Etapa 1 — Scaffolding y configuración base
- **Commit:** `11a6fdb` en `main`, desplegado en `https://pedronoriega-eng.github.io/plataforma-auditoria-atenciones/`.

## Etapa 2 — Contrato de esquema, estadística y privacidad
- **Commit:** `685b349` en `main`. `SPEC_ETAPA2.md` y `GOLDEN_REFERENCE.json` generados sin datos personales.

## Etapa 3 — Contratos entre módulos
- **Commit:** `d7bc833` en `main`. `src/types/contracts.ts` e `index.ts` verificados con `tsc -b`.

## Etapas 4, 5 y 6 — Motores Core, Dashboard, Portal, Pruebas y Cuadratura
- **Pruebas unitarias (`npm test`):** `src/utils/__tests__/core.test.ts` — 11/11 pruebas aprobadas.
- **Cuadratura matemática (`verify_golden.test.ts` en scratch):** motores TypeScript (`extractWorkbookPreview`, `validateSchema`, `extractAllWorkbookRows`, `auditAndNormalizeRows`, `computeStats`) comparados contra `GOLDEN_REFERENCE.json` sobre las 27.583 filas reales con tolerancia `1e-9` — **aprobado** (incluyendo 0 duplicados al refusionar el mismo archivo).
- **Build (`npm run build`):** `tsc -b && vite build` exitoso (código 0, Web Worker compilado aparte en `dist/assets/dataWorker-*.js`).
- **Auditoría de privacidad:** 0 archivos `.xlsx`, `.xls`, `.xlsm`, `.csv` o `.backup.json` en `git ls-files` ni en `plataforma/`.
