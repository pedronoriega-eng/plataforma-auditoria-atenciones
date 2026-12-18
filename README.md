# Plataforma de Auditoría de Atenciones

Aplicación web estática (React + TypeScript + Vite) para auditar sábanas de atención en Excel, validar su estructura, calcular estadísticos descriptivos con proyección de tendencia y consultar la trazabilidad cronológica por documento de identidad.

## Privacidad y Habeas Data

Todos los archivos cargados se procesan localmente en tu navegador y se guardan únicamente en **IndexedDB**. Ningún registro se envía a servidores externos.

> **Importante:** Nunca subas archivos `.xlsx`, `.xls`, `.csv` ni respaldos con datos reales a este repositorio. El flujo de CI falla automáticamente si detecta hojas de cálculo rastreadas por Git.

## Desarrollo local

```bash
npm install
npm run dev
```

Otros comandos útiles:

- `npm test`: ejecuta las pruebas unitarias con Vitest.
- `npm run build`: compila TypeScript y genera la carpeta `dist/` lista para GitHub Pages.
- `npm run preview`: previsualiza el build de producción en local.

## Despliegue en GitHub Pages

1. Sube este proyecto a tu repositorio en GitHub (rama `main`).
2. En el repositorio, entra a **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
3. Cada `push` a `main` ejecuta `.github/workflows/deploy.yml`, valida que no haya datos reales en el repo y publica `dist/`.
