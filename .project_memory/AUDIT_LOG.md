# Registro de Auditoría (AUDIT_LOG)

## Etapa 1 — Scaffolding y configuración base
- **Commit:** `11a6fdb` en `main`, desplegado en `https://pedronoriega-eng.github.io/plataforma-auditoria-atenciones/`.
- **Build (`npm run build`):** exitoso (código 0, rutas relativas `./assets/...`).
- **Tests (`npm test`):** exitoso (código 0).
- **Privacidad:** 0 archivos `.xlsx`, `.xls`, `.xlsm` o `.csv` rastreados en Git ni presentes en `plataforma/`.

## Etapa 2 — Contrato de esquema, estadística y privacidad
- **Perfilado profundo:** ejecutado sobre las 27.583 filas reales (`11_SabanaNoviembre_2026.xlsx`, fuera del repo).
- **Referencia numérica (`GOLDEN_REFERENCE.json`):** generada con Python/pandas y verificada sin datos personales (solo agregados). Invariantes comprobados: `Σf_sede = 23.940 = N`, `Σf_servicio = 22.888`, `Σrecurrence_histogram = 19.572 = U`, `Σatenciones_por_usuario = 23.940 = N`.
- **Especificación congelada:** `SPEC_ETAPA2.md` cubre las 22 columnas, deduplicación, normalización, fórmulas exactas y cifrado local.
