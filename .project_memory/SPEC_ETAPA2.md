# Especificación Técnica — Etapa 2 (Contrato de Esquema, Estadística y Privacidad)

Este documento congela las reglas matemáticas, de esquema y de privacidad antes de definir los contratos de módulos (Etapa 3) e implementar los motores (Etapa 4). Todos los agregados de verificación están guardados en `GOLDEN_REFERENCE.json` (sin datos personales).

---

## 1. Contrato de Esquema (`Schema Contract`)

### 1.1 Columnas oficiales (22)

El archivo oficial tiene 22 columnas en una hoja (`Sheet1` o la primera hoja no vacía). La validación clasifica las columnas en **10 críticas** (bloqueantes si faltan) y **12 complementarias** (admiten ausencia con advertencia):

| # | Columna oficial | Tipo | Crítica | Regla de parseo |
|---|---|---|:-:|---|
| 1 | `Sede` | `text` | Sí | `trim()` |
| 2 | `Entidad` | `text` | No | `trim()` |
| 3 | `Fecha de Solicitud Turno` | `datetime` | Sí | `YYYY-MM-DD HH:MM:SS` o serial Excel → epoch ms |
| 4 | `ID Turno` | `id` | Sí | `trim()`, string no vacío |
| 5 | `Número Turno` | `text` | No | `trim()` |
| 6 | `Tipo de Documento Ciudadano` | `text` | Sí | `trim().toUpperCase()` |
| 7 | `Nro Documento Ciudadano` | `id` | Sí | conservar original + normalizar |
| 8 | `Ciudadano` | `text` | No | `trim()`, colapsar espacios internos |
| 9 | `Tiempo en Sala (HH:MI:SS)` | `duration` | No | `HH:MI:SS` o fracción Excel → segundos (`>= 0`) |
| 10 | `ID Atención` | `id` | Sí | `trim()` o `null` (turnos sin atención) |
| 11 | `Fecha Inicio de Atención` | `datetime` | Sí | `YYYY-MM-DD HH:MM:SS` o `null` |
| 12 | `Fecha Fin de Atención` | `datetime` | No | `YYYY-MM-DD HH:MM:SS` o `null` |
| 13 | `Tiempo de Atención (HH:MI:SS)` | `duration` | No | `HH:MI:SS` → segundos o `null` |
| 14 | `Categoria` | `text` | Sí | `trim()` |
| 15 | `ID Servicio Atendido` | `id` | Sí | `trim()` o `null` |
| 16 | `Servicio` | `text` | Sí | `trim()` o `null` |
| 17 | `Fecha Inicio de Servicio` | `datetime` | No | `YYYY-MM-DD HH:MM:SS` o `null` |
| 18 | `Fecha Fin de Servicio` | `datetime` | No | `YYYY-MM-DD HH:MM:SS` o `null` |
| 19 | `Tiempo de Servicio (HH:MI:SS)` | `duration` | No | `HH:MI:SS` → segundos o `null` |
| 20 | `Módulo de Atención` | `text` | No | `trim()` |
| 21 | `Asesor` | `text` | No | `trim()` |
| 22 | `Orientador` | `text` | No | `trim()` |

### 1.2 Emparejamiento y niveles de compatibilidad

1. **Normalización de encabezados:** minúsculas, `trim()`, eliminar tildes (`NFD`), colapsar espacios y quitar signos (`_`, `-`, `.`, `(`, `)`).
2. **Alias permitidos para remapeo asistido:** por ejemplo `documento` / `numero documento` → `Nro Documento Ciudadano`, `tipo doc` / `tipo documento` → `Tipo de Documento Ciudadano`, `categoría` → `Categoria`, `id atencion` → `ID Atención`, `fecha inicio atencion` → `Fecha Inicio de Atención`.
3. **Tres resultados posibles:**
   - `compatible`: las 10 columnas críticas coinciden exactas (por nombre o por normalización sin ambigüedad) y las fechas/duraciones muestran formato válido en la muestra inicial.
   - `needs_remap`: falta al menos una columna crítica por nombre exacto, pero existen columnas candidatas en el archivo para que el usuario confirme el mapeo en el asistente.
   - `blocked`: el archivo tiene menos columnas que las críticas o quedan columnas críticas sin mapeo posible; se bloquea la carga indicando exactamente qué columnas faltan o tienen formato inválido.

---

## 2. Unidad de Conteo, Deduplicación y Normalización

### 2.1 Grano y entidades

- Cada fila representa un **servicio dentro de una atención** (o un turno sin atención cuando `ID Atención` es nulo).
- **Atenciones ($N$):** cantidad de `ID Atención` distintos no nulos (`23.940` en noviembre).
- **Servicios atendidos:** filas válidas con `ID Servicio Atendido` no nulo (`22.888`).
- **Turnos no atendidos:** `ID Turno` distintos que no tienen ningún registro con `ID Atención` (`467` turnos en noviembre).
- **Usuarios únicos ($U$):** cantidad de `personKey` distintos entre las atenciones ($N$) (`19.572` en noviembre).
- **Tasa de recurrencia:** $N / U$ (`1.2231759656652361`).

### 2.2 Llave de deduplicación (`dedupKey`)

Se aplica tanto dentro de un mismo archivo (duplicados internos) como en **Modo 2 — Fusión Incremental**:

```text
if (idServicio != null)      -> "S:" + idServicio
else if (idAtencion != null) -> "A:" + idAtencion
else                         -> "T:" + idTurno
```

- Política en colisión: conservar la primera aparición (`keep='first'`) y registrar la fila omitida en el conteo de duplicados (`rowsDuplicated`).
- En noviembre detecta los **408** duplicados internos en turnos sin atención y garantiza **0 duplicados** si se vuelve a fusionar el mismo archivo.

### 2.3 Normalización y validación de documento

1. `nroDocClean = raw.replace(/[\s.\-,_/]/g, '').toUpperCase()`
2. `nroDocNorm = nroDocClean.replace(/^0+/, '') || (nroDocClean ? '0' : '')` (elimina ceros a la izquierda para evitar duplicar personas en `CE`/`TE`/`PA`, conservando `nroDocOriginal` intacto en el registro y en el log de auditoría).
3. `personKey = `${tipoDoc.toUpperCase()}:${nroDocNorm}`` (evita colisiones entre tipos de documento distintos; en noviembre hay 40 números que aparecen en más de un tipo).
4. **Reglas de validez del documento (auditoría):**
   - `CC`, `TI`: `/^\d{5,10}$/` sobre `nroDocClean`.
   - `CE`, `TE`: `/^\d{4,12}$/` sobre `nroDocClean`.
   - `PPT`, `PEP`, `PA` y otros: `/^[A-Z0-9]{4,20}$/` sobre `nroDocClean`.
   - En noviembre marca exactamente **10** registros con documento inválido (por ejemplo `LUIS`, `878`, `5487`).

---

## 3. Fórmulas Estadísticas y Proyección

### 3.1 Estadísticos descriptivos (`describe(x)`)

Sobre un vector numérico $x_1, \dots, x_n$ ordenado ascendentemente:

- **Media:** $\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$.
- **Mediana ($Me$):** percentil 50 (promedio de los dos centrales si $n$ es par).
- **Moda ($Mo$):** todos los valores que alcanzan la frecuencia máxima (empates ordenados ascendentemente, junto con `modeCount`).
- **Varianza y desviación estándar muestral ($s^2, s$):** denominador $n - 1$ (`null` si $n \le 1$).
- **Cuartiles ($Q_1, Q_3$):** método Hyndman–Fan tipo 7 (interpolación lineal en índice $p(n-1)$ con $p \in \{0.25, 0.75\}$; idéntico a `numpy.percentile(..., method='linear')` y Excel `CUARTIL.INC`).
- **Rango intercuartílico y atípicos (Tukey):** $IQR = Q_3 - Q_1$, vallas $[Q_1 - 1.5\cdot IQR,\; Q_3 + 1.5\cdot IQR]$. Un valor fuera de ese intervalo cuenta como outlier.

Variables numéricas principales:
1. **Atenciones por usuario** (sobre $U$ usuarios atendidos).
2. **Tiempo en sala (seg)** y **Tiempo de atención (seg)** (sobre las $N$ atenciones únicas).
3. **Tiempo de servicio (seg)** (sobre los servicios atendidos con `ID Servicio Atendido`).

### 3.2 Tablas de frecuencias e histograma de recurrencia

- Para variables categóricas (`Sede`, `Categoria`, `Tipo de Documento Ciudadano` sobre $N$ atenciones; `Servicio` sobre servicios atendidos): orden descendente por $f_i$, con $h_i\% = (f_i / n)\cdot 100$, $F_i = \sum_{j \le i} f_j$, $H_i\% = (F_i / n)\cdot 100$. Invariantes: $\sum f_i = n$ y $\sum h_i\% = 100\%$.
- **Histograma de recurrencia:** contenedores `1`, `2`, `3`, `4`, `5+` atenciones por usuario. Invariante: suma igual a $U$.

### 3.3 Comparativo entre cortes ($\Delta$)

Si existe un corte previo almacenado:
- $\Delta_{\text{abs}} = V_{\text{actual}} - V_{\text{anterior}}$
- $\Delta\% = \frac{V_{\text{actual}} - V_{\text{anterior}}}{V_{\text{anterior}}} \cdot 100$ (si $V_{\text{anterior}} = 0$, se reporta `null` / "N/A").

### 3.4 Proyección de serie temporal

- **Granularidad automática:**
  - **Diaria** (`YYYY-MM-DD`, sobre `Fecha Inicio de Atención`) cuando los datos cubren menos de 3 meses distintos.
  - **Mensual** (`YYYY-MM`) cuando existen 3 o más meses distintos.
  - Se ofrece además vista **semanal** (`YYYY-MM-DD`, inicio lunes).
- **Regresión lineal por mínimos cuadrados (OLS):** con $x = 0, 1, \dots, n-1$:
  $$b = \frac{\sum (x_i - \bar{x})(y_i - \bar{y})}{\sum (x_i - \bar{x})^2}, \quad a = \bar{y} - b\bar{x}, \quad \hat{y}(x) = a + bx$$
  - Coeficiente $R^2 = 1 - \frac{SSE}{SST}$ (`null` si $SST = 0$).
  - Error estándar $s_e = \sqrt{\frac{SSE}{n - 2}}$ (si $n > 2$).
  - **Banda de predicción al 95 %** para horizonte $h = 1, 2, 3$ ($x_0 = n - 1 + h$):
    $$\hat{y}(x_0) \pm t_{0.975,\,n-2}\cdot s_e\sqrt{1 + \frac{1}{n} + \frac{(x_0 - \bar{x})^2}{S_{xx}}}$$
    con cota inferior truncada en `0`. Los puntos proyectados llevan la marca explícita `isProjected: true`.
- **Promedio móvil simple (`MA(3)`):** ventana de 3 periodos sobre los datos observados (`null` en los primeros 2 índices).

### 3.5 Score de Calidad de Datos (0–100)

Se calcula como promedio ponderado de cuatro subíndices (cada uno en $[0, 100]$):
- **Completitud de columnas críticas (35 %):** proporción de celdas no nulas en `Sede`, `Fecha de Solicitud Turno`, `ID Turno`, `Tipo de Documento Ciudadano`, `Nro Documento Ciudadano`, `Categoria` sobre filas leídas.
- **Tasa sin duplicados (25 %):** $(1 - \text{rowsDuplicated} / \text{rowsRead}) \cdot 100$.
- **Validez de documentos (20 %):** $(1 - \text{invalidDocuments} / \text{rowsRead}) \cdot 100$.
- **Consistencia cronológica (20 %):** proporción de atenciones donde `inicioAtencion >= fechaSolicitud` y (`finAtencion == null` o `finAtencion >= inicioAtencion`).

---

## 4. Privacidad Local y Cifrado (Habeas Data)

1. **Almacenamiento exclusivo en el navegador:** IndexedDB (`auditoria_atenciones_db`), cero peticiones de red con datos de ciudadanos.
2. **Enmascarado opcional en pantalla:** interruptor "Modo privacidad (ocultar nombres)" que muestra iniciales (`F*** N***`) para `Ciudadano`, `Asesor` y `Orientador` en tablas y consultas.
3. **Respaldo local cifrado:** exportación/importación opcional en JSON cifrado con Web Crypto API (`PBKDF2-SHA256`, 250.000 iteraciones, `salt` aleatorio de 16 bytes, `IV` aleatorio de 12 bytes, `AES-GCM-256`) a partir de una contraseña elegida por el usuario. Los archivos de respaldo (`*.backup.json`, `respaldo*`, `backup*`) están bloqueados en `.gitignore`.
4. **Borrado total inmediato:** botón "Limpiar base local" que vacía todas las tablas de IndexedDB y reinicia el estado en memoria.
