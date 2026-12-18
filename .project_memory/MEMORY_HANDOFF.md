# Memoria del Proyecto y Relevo entre Etapas

## 1. Hallazgos del Excel de referencia (`11_SabanaNoviembre_2026.xlsx`)

> El archivo real reside un nivel por encima de la raíz del repositorio (`../11_SabanaNoviembre_2026.xlsx`) y nunca debe copiarse ni versionarse dentro de `plataforma/`.

- **Hoja única (`Sheet1`):** 27.583 filas, 22 columnas, 0 filas duplicadas exactas.
- **Grano real:** 1 fila por servicio dentro de una atención (o un turno sin atención cuando `ID Atención` es nulo).
- **Conteos exactos validados en `GOLDEN_REFERENCE.json`:**
  - Filas leídas: **27.583** | Duplicados internos por `dedupKey`: **408** | Filas válidas: **27.175**.
  - Atenciones únicas ($N$): **23.940** | Servicios atendidos: **22.888**.
  - Turnos totales: **23.127** | Turnos no atendidos: **467**.
  - Usuarios únicos atendidos ($U$): **19.572** | Recurrencia ($N/U$): **1,223176**.
  - Documentos inválidos: **10** | Cronología `inicio < solicitud`: **34**.
  - Recurrencia: `1`: **16.069**, `2`: **2.877**, `3`: **459**, `4`: **116**, `5+`: **51**.
  - Rango temporal (`Fecha Inicio de Atención`): **2026-11-03 07:01:50** a **2026-11-30 16:27:05** (23 días operativos).

## 2. Decisiones y contratos congelados (Etapas 1 a 3)

- **Repositorio y despliegue:** `plataforma/` → `https://github.com/pedronoriega-eng/plataforma-auditoria-atenciones` → GitHub Pages activo en `https://pedronoriega-eng.github.io/plataforma-auditoria-atenciones/`.
- **Especificación matemática y de esquema:** `SPEC_ETAPA2.md` + `GOLDEN_REFERENCE.json` (tolerancia `1e-9`).
- **Contratos TypeScript congelados:** `src/types/contracts.ts` + `src/types/index.ts` (cubren `SchemaValidationResult`, `AuditReport`, `StatsResult`, `PersonTraceability`, IndexedDB `auditoria_atenciones_db` v1, `EncryptedBackupEnvelope` y mensajes `WorkerRequest` / `WorkerResponse`).

## 3. Plan de etapas (sin cuota de Claude Opus 5.5)

| Etapa | Estado | Alcance | Modelo asignado |
|---|---|---|---|
| **Etapa 1** | Completada | Scaffolding, Vite/Tailwind, rutas, tipos base, privacidad y GitHub Pages | `Gemini 4 Neon` |
| **Etapa 2** | Completada | Perfilado, `GOLDEN_REFERENCE.json`, `SPEC_ETAPA2.md` y privacidad | `Claude Opus 5.5` + `Gemini 4 Neon` |
| **Etapa 3** | Completada | Contratos `src/types/contracts.ts` y `src/types/index.ts` | `Gemini 4 Neon` |
| **Etapa 4** | Pendiente | Motores core (`excelParser`, `schemaValidator`, `datasetManager`, `dataAuditor`, `descriptiveStats`, Web Worker), Dashboard ECharts y Portal por Documento | `Claude sonnet 5.5` |
| **Etapa 5** | Pendiente | Modal de carga/remapeo, historial de cortes, exportación/impresión, cifrado y tests Vitest | `Gemini 4 Hydrogen` / `Gemini 4 carbon` |
| **Etapa 6** | Pendiente | Cuadratura matemática vs. `GOLDEN_REFERENCE.json` (`1e-9`), auditoría privacidad, build y push final | `Claude sonnet 5.5` |

## 4. Siguiente paso exacto (Etapa 4 en `Claude sonnet 5.5`)

Implementar en `plataforma/src/` contra `src/types/contracts.ts` y `SPEC_ETAPA2.md` (sin placeholders):
1. `src/utils/schemaValidator.ts` (validación de 22 columnas, alias, remapeo y generador de plantilla Excel oficial `.xlsx`).
2. `src/utils/excelParser.ts` + `src/workers/dataWorker.ts` (lectura SheetJS en Web Worker sin bloquear la UI).
3. `src/utils/dataAuditor.ts` (auditoría fila por fila, normalización de documento, duplicados internos/cruzados y score 0–100).
4. `src/utils/descriptiveStats.ts` (estadísticos exactos tipo 7, $s$ muestral, Tukey $1.5\cdot IQR$, frecuencias, deltas, OLS + banda 95 %, `MA(3)` e índice `Map<personKey, AttentionRecord[]>`).
5. `src/utils/datasetManager.ts` (IndexedDB con `idb`, modos Reemplazo vs. Fusión Incremental con deduplicación y snapshots).
6. Contexto de estado global (`src/context/DataContext.tsx`), `src/components/AnalyticsDashboard.tsx` (gráficos ECharts con proyección, Pareto, recurrencia, heatmap y exportación PNG/SVG) y `src/components/UserTraceabilityPortal.tsx`, conectados a las tres páginas y al botón global "Cargar / Actualizar Base de Datos".
