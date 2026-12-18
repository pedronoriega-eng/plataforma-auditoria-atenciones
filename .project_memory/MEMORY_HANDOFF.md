# Memoria del Proyecto y Relevo entre Etapas

## 1. Hallazgos del Excel de referencia (`11_SabanaNoviembre_2026.xlsx`)

> El archivo real reside un nivel por encima de la raíz del repositorio (`../11_SabanaNoviembre_2026.xlsx`) y nunca debe copiarse ni versionarse dentro de `plataforma/`.

- **Hoja única (`Sheet1`):** 27.583 registros de datos y 22 columnas.
- **Grano real de cada fila:** 1 fila por **servicio atendido** dentro de una atención (una misma atención puede tener más de un servicio).
- **Orden y nombres exactos de las 22 columnas:**
  1. `Sede`
  2. `Entidad`
  3. `Fecha de Solicitud Turno`
  4. `ID Turno`
  5. `Número Turno`
  6. `Tipo de Documento Ciudadano`
  7. `Nro Documento Ciudadano`
  8. `Ciudadano`
  9. `Tiempo en Sala (HH:MI:SS)`
  10. `ID Atención`
  11. `Fecha Inicio de Atención`
  12. `Fecha Fin de Atención`
  13. `Tiempo de Atención (HH:MI:SS)`
  14. `Categoria`
  15. `ID Servicio Atendido`
  16. `Servicio`
  17. `Fecha Inicio de Servicio`
  18. `Fecha Fin de Servicio`
  19. `Tiempo de Servicio (HH:MI:SS)`
  20. `Módulo de Atención`
  21. `Asesor`
  22. `Orientador`
- **Conteos de referencia observados:**
  - Filas totales: **27.583** (0 filas duplicadas exactas).
  - Filas sin `ID Atención`: **3.185** (turnos sin atención / abandonados).
  - Filas sin `ID Servicio Atendido`: **4.695** (`ID Servicio Atendido` es único cuando tiene valor).
  - `ID Atención` repetidos: ~457 atenciones con múltiples servicios.
  - Documentos distintos: **19.803** en 7 tipos (`CC`, `PPT`, `CE`, `TI`, `PEP`, `PA`, `TE`).
  - Sedes: **18** | Servicios: **7** | Categorías: **6**.
  - Rango temporal (`Fecha Inicio de Atención`): **2026-11-03** a **2026-11-30**.
  - Formato de fechas en la hoja: texto `YYYY-MM-DD HH:MM:SS`.

## 2. Decisiones bloqueadas en Etapa 1

- **Raíz del proyecto y repositorio Git:** `plataforma/` (separa el código del Excel real).
- **Despliegue GitHub Pages:** `base: process.env.VITE_BASE ?? './'` en `vite.config.ts`, `HashRouter` en `src/main.tsx` y `.github/workflows/deploy.yml` con guard de privacidad.
- **Unidad "atención":** `ID Atención` distinto; los turnos sin `ID Atención` se reportan aparte como "no atendidos".
- **Consulta por documento:** almacenamiento 100 % local en `IndexedDB` del navegador (sin backend externo), llave compuesta `Tipo + Nro normalizado` (`personKey`).
- **Parser Excel:** SheetJS `0.20.3` instalado desde CDN oficial (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`).

## 3. Plan maestro de etapas y asignación de modelos

| Etapa | Alcance | Modelo asignado | % cuota |
|---|---|---|---:|
| **Etapa 1** | Scaffolding, Vite/Tailwind, rutas, tipos base, privacidad y CI/CD | `Gemini 4 Neon` / `Gemini 4 carbon` | 12 % |
| **Etapa 2** | Contrato de esquema, deduplicación, normalización, fórmulas estadísticas y diseño de privacidad | `Claude Opus 5.5` | 18 % |
| **Etapa 3** | Contratos Worker ↔ UI, esquema IndexedDB, `StatsResult` y flujo de vistas | `Orchestador (Claude Opus 5.5; Gemini 4 carbon; Gemini 4 Neon; Gemini 4 Hydrogen)` | 8 % |
| **Etapa 4** | Motores core (`excelParser`, `schemaValidator`, `datasetManager`, `dataAuditor`, `descriptiveStats`), Dashboard ECharts y Portal por Documento | `Claude sonnet 5.5` | 32 % |
| **Etapa 5** | Modal de actualización, historial de cortes, exportación/impresión, respaldo y suite Vitest | `Gemini 4 Hydrogen` / `Gemini 4 carbon` | 15 % |
| **Etapa 6** | Cuadratura matemática con Python/pandas, auditoría de privacidad, build final y guía de despliegue | `Claude Opus 5.5` | 15 % |

## 4. Siguiente paso exacto

**Etapa 2.1 contrato de esquema** (en `Claude Opus 5.5`): definir el contrato de validación de las 22 columnas (críticas, opcionales, tipos y alias para remapeo), la regla exacta de deduplicación, la normalización de documentos, las fórmulas estadísticas (tipo 7, $s$ muestral, $1.5 \cdot IQR$, mínimos cuadrados y promedio móvil) y el esquema de privacidad/cifrado local.
