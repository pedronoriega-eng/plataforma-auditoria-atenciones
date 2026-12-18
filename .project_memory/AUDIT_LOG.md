# Registro de Auditoría (AUDIT_LOG)

## Etapa 1 — Scaffolding y configuración base

- **Build (`npm run build`):** `tsc -b && vite build` exitoso (código 0, 26 módulos, `dist/assets/index-CqGH7W2w.js` y `dist/assets/index-Dt_-HZsi.css` generados en `dist/index.html` con rutas relativas `./assets/...`).
- **Tests (`npm test`):** `vitest run --passWithNoTests` exitoso (código 0, sin archivos de prueba en Etapa 1).
- **Privacidad en archivos de código:** `.gitignore` y `.github/workflows/deploy.yml` configurados para bloquear `*.xlsx`, `*.xls`, `*.xlsm`, `*.csv`, `*.backup.json`, `respaldo*` y `backup*`.
- **Verificación de ausencia de hojas de cálculo en `plataforma/` y en `git ls-files`:** ejecutada tras el primer commit.
