import * as XLSX from 'xlsx';
import {
  COLUMN_KINDS,
  CRITICAL_COLUMNS,
  OFFICIAL_COLUMNS,
  type ColumnDiagnostic,
  type ColumnMapping,
  type OfficialColumn,
  type SchemaStatus,
  type SchemaValidationResult,
} from '../types';
import {
  HEADER_ALIASES,
  cleanText,
  normalizeHeader,
  parseDateTime,
  parseDurationSeconds,
} from './formatters';

const CRITICAL_SET = new Set<OfficialColumn>(CRITICAL_COLUMNS);

export function validateSchema(
  sheetName: string,
  fileHeaders: string[],
  sampleRows: Record<string, unknown>[],
  customAliases: Record<string, OfficialColumn> = {},
): SchemaValidationResult {
  const normalizedToHeader = new Map<string, string>();
  for (const h of fileHeaders) {
    const norm = normalizeHeader(h);
    if (norm && !normalizedToHeader.has(norm)) {
      normalizedToHeader.set(norm, h);
    }
  }

  const headerSet = new Set(fileHeaders);
  const usedHeaders = new Set<string>();
  const mapping: ColumnMapping = {};
  const diagnostics: ColumnDiagnostic[] = [];
  const missingCritical: OfficialColumn[] = [];
  const missingOptional: OfficialColumn[] = [];
  const warnings: string[] = [];
  const blockingErrors: string[] = [];

  let needsManualConfirm = false;

  for (const col of OFFICIAL_COLUMNS) {
    const isCritical = CRITICAL_SET.has(col);
    let matchedHeader: string | null = null;
    let confidence: ColumnDiagnostic['confidence'] = 'missing';

    if (headerSet.has(col) && !usedHeaders.has(col)) {
      matchedHeader = col;
      confidence = 'exact';
    } else {
      const colNorm = normalizeHeader(col);
      const normMatch = normalizedToHeader.get(colNorm);
      if (normMatch && !usedHeaders.has(normMatch)) {
        matchedHeader = normMatch;
        confidence = 'normalized';
      } else {
        // Buscar por alias oficiales o personalizados
        for (const h of fileHeaders) {
          if (usedHeaders.has(h)) continue;
          const hNorm = normalizeHeader(h);
          const aliasTarget = customAliases[hNorm] ?? HEADER_ALIASES[hNorm];
          if (aliasTarget === col) {
            matchedHeader = h;
            confidence = 'alias';
            needsManualConfirm = true;
            break;
          }
        }
      }
    }

    if (matchedHeader) {
      usedHeaders.add(matchedHeader);
      mapping[col] = matchedHeader;
    } else {
      if (isCritical) {
        missingCritical.push(col);
      } else {
        missingOptional.push(col);
      }
    }

    const candidates = fileHeaders.filter((h) => !usedHeaders.has(h) || h === matchedHeader);
    let sampleErrors = 0;
    if (matchedHeader && sampleRows.length > 0) {
      const kind = COLUMN_KINDS[col];
      for (const row of sampleRows) {
        const val = row[matchedHeader];
        if (val === null || val === undefined || cleanText(val) === '') continue;
        if (kind === 'datetime' && parseDateTime(val) === null) sampleErrors++;
        if (kind === 'duration' && parseDurationSeconds(val) === null) sampleErrors++;
      }
    }

    diagnostics.push({
      column: col,
      critical: isCritical,
      matchedHeader,
      confidence,
      candidates,
      sampleErrors,
    });
  }

  for (const diag of diagnostics) {
    if (diag.sampleErrors > 0) {
      const msg = `La columna "${diag.column}" presenta ${diag.sampleErrors} valores con formato inválido en la muestra inicial.`;
      if (diag.critical) {
        warnings.push(msg);
      } else {
        warnings.push(msg);
      }
    }
  }

  if (missingOptional.length > 0) {
    warnings.push(
      `Columnas complementarias ausentes (${missingOptional.length}): ${missingOptional.join(', ')}.`,
    );
  }

  let status: SchemaStatus = 'compatible';
  if (fileHeaders.length < CRITICAL_COLUMNS.length) {
    status = 'blocked';
    blockingErrors.push(
      `El archivo solo tiene ${fileHeaders.length} columnas; se requieren al menos las ${CRITICAL_COLUMNS.length} columnas críticas.`,
    );
  } else if (missingCritical.length > 0) {
    const remainingHeaders = fileHeaders.filter((h) => !usedHeaders.has(h));
    if (remainingHeaders.length >= missingCritical.length) {
      status = 'needs_remap';
      warnings.push(
        `Faltan ${missingCritical.length} columna(s) crítica(s) por nombre exacto (${missingCritical.join(', ')}). Usa el asistente de remapeo.`,
      );
    } else {
      status = 'blocked';
      blockingErrors.push(
        `Faltan columnas críticas obligatorias y no hay columnas suficientes para mapearlas: ${missingCritical.join(', ')}.`,
      );
    }
  } else if (needsManualConfirm) {
    status = 'needs_remap';
    warnings.push(
      'Algunas columnas coincidieron mediante alias. Confirma el mapeo antes de continuar.',
    );
  }

  const previewRows = sampleRows.slice(0, 5).map((r) => {
    const out: Record<string, string> = {};
    for (const h of fileHeaders) {
      out[h] = cleanText(r[h]);
    }
    return out;
  });

  return {
    status,
    sheetName,
    fileHeaders,
    mapping,
    diagnostics,
    missingCritical,
    missingOptional,
    warnings,
    blockingErrors,
    previewRows,
  };
}

/** Genera y descarga una plantilla Excel oficial con los 22 encabezados exactos. */
export function downloadOfficialTemplate(): void {
  const exampleRow: Record<OfficialColumn, string> = {
    Sede: 'SUPERCADE CAD',
    Entidad: 'SECRETARÍA DISTRITAL DE PLANEACIÓN',
    'Fecha de Solicitud Turno': '2026-11-03 08:00:00',
    'ID Turno': '5459062',
    'Número Turno': 'A-GGF-001',
    'Tipo de Documento Ciudadano': 'CC',
    'Nro Documento Ciudadano': '12345678',
    Ciudadano: 'CIUDADANO EJEMPLO',
    'Tiempo en Sala (HH:MI:SS)': '00:05:00',
    'ID Atención': '5580045',
    'Fecha Inicio de Atención': '2026-11-03 08:05:00',
    'Fecha Fin de Atención': '2026-11-03 08:10:00',
    'Tiempo de Atención (HH:MI:SS)': '00:05:00',
    Categoria: 'SISBEN',
    'ID Servicio Atendido': '5738249',
    Servicio: 'INFORMACIÓN',
    'Fecha Inicio de Servicio': '2026-11-03 08:05:00',
    'Fecha Fin de Servicio': '2026-11-03 08:10:00',
    'Tiempo de Servicio (HH:MI:SS)': '00:05:00',
    'Módulo de Atención': 'Módulo 1',
    Asesor: 'ASESOR EJEMPLO',
    Orientador: 'ORIENTADOR EJEMPLO',
  };

  const ws = XLSX.utils.json_to_sheet([exampleRow], {
    header: [...OFFICIAL_COLUMNS],
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  XLSX.writeFile(wb, 'plantilla_oficial_atenciones.xlsx');
}
