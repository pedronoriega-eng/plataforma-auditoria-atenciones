import {
  CRITICAL_COLUMNS,
  OFFICIAL_COLUMNS,
  type AttentionRecord,
  type AuditIssue,
  type AuditReport,
  type ColumnMapping,
  type ColumnNullStat,
  type LoadMode,
  type OfficialColumn,
  type SnapshotMeta,
} from '../types';
import { describeNumeric } from './descriptiveStats';
import {
  buildDedupKey,
  cleanNullableText,
  cleanText,
  isDocumentValid,
  normalizeDocument,
  parseDateTime,
  parseDurationSeconds,
} from './formatters';

const MAX_ISSUES_STORED = 2000;
const CRITICAL_SET = new Set<OfficialColumn>(CRITICAL_COLUMNS);
const COMPLETENESS_COLUMNS: readonly OfficialColumn[] = [
  'Sede',
  'Fecha de Solicitud Turno',
  'ID Turno',
  'Tipo de Documento Ciudadano',
  'Nro Documento Ciudadano',
  'Categoria',
];

export interface AuditAndNormalizeOutput {
  records: AttentionRecord[];
  audit: AuditReport;
  snapshotMeta: SnapshotMeta;
}

export function auditAndNormalizeRows(
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping,
  snapshotId: string,
  fileName: string,
  mode: LoadMode,
  existingDedupKeys: Set<string>,
): AuditAndNormalizeOutput {
  const rowsRead = rawRows.length;
  const nullCounts: Record<OfficialColumn, number> = {} as Record<OfficialColumn, number>;
  for (const col of OFFICIAL_COLUMNS) nullCounts[col] = 0;

  const seenInternalKeys = new Set<string>();
  const records: AttentionRecord[] = [];
  const issues: AuditIssue[] = [];
  let issuesTruncated = false;

  const pushIssue = (issue: Omit<AuditIssue, 'id'>) => {
    if (issues.length >= MAX_ISSUES_STORED) {
      issuesTruncated = true;
      return;
    }
    issues.push({ ...issue, id: `${snapshotId}-${issues.length + 1}` });
  };

  let internalDuplicates = 0;
  let crossCutDuplicates = 0;
  let invalidDocuments = 0;
  let invalidDates = 0;
  let chronologyErrors = 0;
  let completenessValidCells = 0;

  const getCell = (row: Record<string, unknown>, col: OfficialColumn): unknown => {
    const mapped = mapping[col];
    return mapped ? row[mapped] : null;
  };

  let minTs: number | null = null;
  let maxTs: number | null = null;

  for (let i = 0; i < rowsRead; i++) {
    const raw = rawRows[i];
    const sourceRow = i + 2; // fila 1 son encabezados

    for (const col of OFFICIAL_COLUMNS) {
      const val = cleanText(getCell(raw, col));
      if (!val) {
        nullCounts[col]++;
      }
    }

    for (const col of COMPLETENESS_COLUMNS) {
      if (cleanText(getCell(raw, col))) {
        completenessValidCells++;
      }
    }

    const sede = cleanText(getCell(raw, 'Sede'));
    const entidad = cleanText(getCell(raw, 'Entidad'));
    const rawFechaSol = getCell(raw, 'Fecha de Solicitud Turno');
    const fechaSolicitud = parseDateTime(rawFechaSol);
    if (cleanText(rawFechaSol) && fechaSolicitud === null) {
      invalidDates++;
      pushIssue({
        row: sourceRow,
        category: 'invalid_date',
        severity: 'error',
        column: 'Fecha de Solicitud Turno',
        rawValue: cleanText(rawFechaSol),
        message: 'Formato de fecha de solicitud inválido.',
      });
    }

    const idTurno = cleanText(getCell(raw, 'ID Turno'));
    const numeroTurno = cleanText(getCell(raw, 'Número Turno'));
    const tipoDoc = cleanText(getCell(raw, 'Tipo de Documento Ciudadano')).toUpperCase();
    const docNorm = normalizeDocument(getCell(raw, 'Nro Documento Ciudadano'));
    const personKey = `${tipoDoc}:${docNorm.norm}`;
    const ciudadano = cleanText(getCell(raw, 'Ciudadano'));
    const tiempoSalaSeg = parseDurationSeconds(getCell(raw, 'Tiempo en Sala (HH:MI:SS)'));

    const idAtencion = cleanNullableText(getCell(raw, 'ID Atención'));
    const rawInicioAt = getCell(raw, 'Fecha Inicio de Atención');
    const inicioAtencion = parseDateTime(rawInicioAt);
    if (cleanText(rawInicioAt) && inicioAtencion === null) {
      invalidDates++;
      pushIssue({
        row: sourceRow,
        category: 'invalid_date',
        severity: 'error',
        column: 'Fecha Inicio de Atención',
        rawValue: cleanText(rawInicioAt),
        message: 'Formato de fecha de inicio de atención inválido.',
      });
    }

    const finAtencion = parseDateTime(getCell(raw, 'Fecha Fin de Atención'));
    const tiempoAtencionSeg = parseDurationSeconds(getCell(raw, 'Tiempo de Atención (HH:MI:SS)'));
    const categoria = cleanText(getCell(raw, 'Categoria'));
    const idServicio = cleanNullableText(getCell(raw, 'ID Servicio Atendido'));
    const servicio = cleanNullableText(getCell(raw, 'Servicio'));
    const inicioServicio = parseDateTime(getCell(raw, 'Fecha Inicio de Servicio'));
    const finServicio = parseDateTime(getCell(raw, 'Fecha Fin de Servicio'));
    const tiempoServicioSeg = parseDurationSeconds(getCell(raw, 'Tiempo de Servicio (HH:MI:SS)'));
    const modulo = cleanText(getCell(raw, 'Módulo de Atención'));
    const asesor = cleanText(getCell(raw, 'Asesor'));
    const orientador = cleanText(getCell(raw, 'Orientador'));

    if (!isDocumentValid(tipoDoc, docNorm.cleaned)) {
      invalidDocuments++;
      pushIssue({
        row: sourceRow,
        category: 'invalid_document',
        severity: 'warning',
        column: 'Nro Documento Ciudadano',
        rawValue: docNorm.original,
        normalizedValue: docNorm.norm,
        message: `Documento inválido para tipo ${tipoDoc || 'N/D'}: "${docNorm.original}".`,
        idTurno,
        idAtencion,
      });
    }

    const dedupKey = buildDedupKey(idServicio, idAtencion, idTurno);
    if (seenInternalKeys.has(dedupKey)) {
      internalDuplicates++;
      pushIssue({
        row: sourceRow,
        category: 'duplicate_internal',
        severity: 'warning',
        column: 'multiple',
        rawValue: dedupKey,
        message: `Registro duplicado dentro del archivo (llave ${dedupKey}).`,
        idTurno,
        idAtencion,
      });
      continue;
    }
    seenInternalKeys.add(dedupKey);

    if (mode === 'merge' && existingDedupKeys.has(dedupKey)) {
      crossCutDuplicates++;
      pushIssue({
        row: sourceRow,
        category: 'duplicate_cross_cut',
        severity: 'info',
        column: 'multiple',
        rawValue: dedupKey,
        message: `Registro ya existente en el histórico (llave ${dedupKey}), omitido en fusión.`,
        idTurno,
        idAtencion,
      });
      continue;
    }

    if (
      idAtencion &&
      inicioAtencion !== null &&
      ((fechaSolicitud !== null && inicioAtencion < fechaSolicitud) ||
        (finAtencion !== null && finAtencion < inicioAtencion))
    ) {
      chronologyErrors++;
      pushIssue({
        row: sourceRow,
        category: 'chronology_error',
        severity: 'warning',
        column: 'Fecha Inicio de Atención',
        rawValue: cleanText(rawInicioAt),
        message: 'Inconsistencia cronológica: inicio de atención anterior a solicitud o posterior a fin.',
        idTurno,
        idAtencion,
      });
    }

    const refTs = inicioAtencion ?? fechaSolicitud;
    if (refTs !== null) {
      if (minTs === null || refTs < minTs) minTs = refTs;
      if (maxTs === null || refTs > maxTs) maxTs = refTs;
    }

    records.push({
      sede,
      entidad,
      fechaSolicitud,
      idTurno,
      numeroTurno,
      tipoDoc,
      nroDocOriginal: docNorm.original,
      nroDocNorm: docNorm.norm,
      personKey,
      ciudadano,
      tiempoSalaSeg,
      idAtencion,
      inicioAtencion,
      finAtencion,
      tiempoAtencionSeg,
      categoria,
      idServicio,
      servicio,
      inicioServicio,
      finServicio,
      tiempoServicioSeg,
      modulo,
      asesor,
      orientador,
      dedupKey,
      snapshotId,
      sourceRow,
    });
  }

  // Outliers Tukey sobre duraciones válidas
  const salaSummary = describeNumeric(
    records.map((r) => r.tiempoSalaSeg).filter((v): v is number => v !== null),
  );
  const atencionSummary = describeNumeric(
    records.map((r) => r.tiempoAtencionSeg).filter((v): v is number => v !== null),
  );
  const servicioSummary = describeNumeric(
    records.map((r) => r.tiempoServicioSeg).filter((v): v is number => v !== null),
  );

  // Sub-scores de calidad (0–100)
  const totalCompletenessCells = Math.max(1, rowsRead * COMPLETENESS_COLUMNS.length);
  const completeness = (completenessValidCells / totalCompletenessCells) * 100;
  const totalDuplicated = internalDuplicates + crossCutDuplicates;
  const deduplication = rowsRead > 0 ? Math.max(0, (1 - totalDuplicated / rowsRead) * 100) : 100;
  const documentValidity = rowsRead > 0 ? Math.max(0, (1 - invalidDocuments / rowsRead) * 100) : 100;
  const attendedCount = Math.max(1, records.filter((r) => r.idAtencion !== null).length);
  const chronology = Math.max(0, (1 - chronologyErrors / attendedCount) * 100);

  const qualityScore = Number(
    (completeness * 0.35 + deduplication * 0.25 + documentValidity * 0.2 + chronology * 0.2).toFixed(
      2,
    ),
  );

  const columnNulls: ColumnNullStat[] = OFFICIAL_COLUMNS.map((col) => ({
    column: col,
    nullCount: nullCounts[col],
    nullPct: rowsRead > 0 ? Number(((nullCounts[col] / rowsRead) * 100).toFixed(2)) : 0,
    critical: CRITICAL_SET.has(col),
  }));

  const audit: AuditReport = {
    snapshotId,
    fileName,
    createdAt: Date.now(),
    rowsRead,
    validRows: records.length,
    internalDuplicates,
    crossCutDuplicates,
    invalidDocuments,
    invalidDates,
    chronologyErrors,
    durationOutliers: {
      sala: salaSummary?.outliers ?? 0,
      atencion: atencionSummary?.outliers ?? 0,
      servicio: servicioSummary?.outliers ?? 0,
    },
    qualityScore,
    subScores: {
      completeness: Number(completeness.toFixed(2)),
      deduplication: Number(deduplication.toFixed(2)),
      documentValidity: Number(documentValidity.toFixed(2)),
      chronology: Number(chronology.toFixed(2)),
    },
    columnNulls,
    issues,
    issuesTruncated,
  };

  const snapshotMeta: SnapshotMeta = {
    id: snapshotId,
    fileName,
    loadedAt: Date.now(),
    mode,
    rowsRead,
    rowsAdded: records.length,
    rowsDuplicated: totalDuplicated,
    qualityScore,
    dateMin: minTs,
    dateMax: maxTs,
  };

  return { records, audit, snapshotMeta };
}
