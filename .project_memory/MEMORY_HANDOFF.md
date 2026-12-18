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
  - Documentos con formato inválido: **10** | Cronología `inicio < solicitud`: **34**.
  - Recurrencia: 1 vez (**16.069**), 2 veces (**2.877**), 3 veces (**459**), 4 veces (**116**), 5+ veces (**51**).
  - Rango temporal (`Fecha Inicio de Atención`): **2026-11-03 07:01:50** a **2026-11-30 16:27:05** (23 días operativos).

## 2. Decisiones bloqueadas (Etapas 1 y 2)

- **Repositorio y despliegue:** `plataforma/` → `https://github.com/pedronoriega-eng/plataforma-auditoria-atenciones` → GitHub Pages activo en `https://pedronoriega-eng.github.io/plataforma-auditoria-atenciones/`.
- **Especificación matemática y de esquema:** congelada en `SPEC_ETAPA2.md` y validable contra `GOLDEN_REFERENCE.json` (tolerancia `1e-9`).
- **Deduplicación:** `S:<idServicio>` → `A:<idAtencion>` → `T:<idTurno>`, política `keep='first'`.
- **Llave de persona:** `${tipoDoc.toUpperCase()}:${nroDocNorm}` (sin espacios/signos ni ceros a la izquierda; original preservado en log).
- **Estadísticos:** media, mediana, moda (empates), $s$ y $s^2$ muestrales ($n-1$), cuartiles Hyndman–Fan tipo 7, $IQR$, Tukey $1.5 \cdot IQR$, OLS con banda de predicción al 95 % ($t_{0.975,n-2}$) y `MA(3)`.
- **Privacidad:** IndexedDB local, enmascarado opcional de nombres y respaldo cifrado `PBKDF2-SHA256 (250k)` + `AES-GCM-256`.

## 3. Plan ajustado de etapas (sin cuota de Claude Opus 5.5)

| Etapa | Estado | Alcance | Modelo asignado |
|---|---|---|---|
| **Etapa 1** | Completada | Scaffolding, Vite/Tailwind, rutas, tipos base, privacidad y GitHub Pages | `Gemini 4 Neon` |
| **Etapa 2** | Completada | Perfilado, `GOLDEN_REFERENCE.json`, `SPEC_ETAPA2.md` y privacidad | `Claude Opus 5.5` + `Gemini 4 Neon` |
| **Etapa 3** | Pendiente | Contratos `src/types/contracts.ts` (Worker ↔ UI, IndexedDB, `StatsResult`, UI states) | `Gemini 4 Neon` / `Gemini 4 carbon` |
| **Etapa 4** | Pendiente | Motores core (`excelParser`, `schemaValidator`, `datasetManager`, `dataAuditor`, `descriptiveStats`), Dashboard ECharts y Portal por Documento | `Claude sonnet 5.5` |
| **Etapa 5** | Pendiente | Modal de carga/remapeo, historial de cortes, exportación/impresión, cifrado y tests Vitest | `Gemini 4 Hydrogen` / `Gemini 4 carbon` |
| **Etapa 6** | Pendiente | Cuadratura matemática vs. `GOLDEN_REFERENCE.json` (`1e-9`), auditoría privacidad, build y push final | `Claude sonnet 5.5` |

## 4. Siguiente paso exacto

**Etapa 3 (Contratos entre módulos):** crear `src/types/contracts.ts` con los tipos exactos para mensajes del Web Worker (`parse`, `audit`, `stats`, `progress`), el esquema de IndexedDB (`snapshots`, `records`, `masterSchema`, `auditLogs`) y el objeto `StatsResult` que comparten el Dashboard y el Portal por Documento. Puede ejecutarse directamente con **Gemini 4 Neon** o **Gemini 4 carbon**.
