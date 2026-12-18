import type { AttentionRecord } from './records';
import type { OfficialColumn } from './schema';
import type { LoadMode, SnapshotMeta } from './snapshot';

/* ============================================================================
 * 1. Contrato de Validación de Esquema (Schema Validator)
 * ============================================================================ */

export type SchemaStatus = 'compatible' | 'needs_remap' | 'blocked';

export type MatchConfidence = 'exact' | 'normalized' | 'alias' | 'missing';

/** Mapea cada columna oficial al nombre exacto del encabezado en el archivo cargado. */
export type ColumnMapping = Partial<Record<OfficialColumn, string>>;

export interface ColumnDiagnostic {
  column: OfficialColumn;
  critical: boolean;
  matchedHeader: string | null;
  confidence: MatchConfidence;
  candidates: string[];
  sampleErrors: number;
}

export interface SchemaValidationResult {
  status: SchemaStatus;
  sheetName: string;
  fileHeaders: string[];
  mapping: ColumnMapping;
  diagnostics: ColumnDiagnostic[];
  missingCritical: OfficialColumn[];
  missingOptional: OfficialColumn[];
  warnings: string[];
  blockingErrors: string[];
  previewRows: Record<string, string>[];
}

/* ============================================================================
 * 2. Contrato de Auditoría de Calidad de Datos (Data Auditor)
 * ============================================================================ */

export type AuditIssueCategory =
  | 'missing_critical'
  | 'duplicate_internal'
  | 'duplicate_cross_cut'
  | 'invalid_document'
  | 'invalid_date'
  | 'chronology_error'
  | 'duration_outlier';

export type AuditIssueSeverity = 'error' | 'warning' | 'info';

export interface AuditIssue {
  id: string;
  row: number;
  category: AuditIssueCategory;
  severity: AuditIssueSeverity;
  column: OfficialColumn | 'multiple';
  rawValue: string;
  normalizedValue?: string;
  message: string;
  idTurno?: string;
  idAtencion?: string | null;
}

export interface ColumnNullStat {
  column: OfficialColumn;
  nullCount: number;
  nullPct: number;
  critical: boolean;
}

export interface QualitySubScores {
  completeness: number;
  deduplication: number;
  documentValidity: number;
  chronology: number;
}

export interface AuditReport {
  snapshotId: string;
  fileName: string;
  createdAt: number;
  rowsRead: number;
  validRows: number;
  internalDuplicates: number;
  crossCutDuplicates: number;
  invalidDocuments: number;
  invalidDates: number;
  chronologyErrors: number;
  durationOutliers: {
    sala: number;
    atencion: number;
    servicio: number;
  };
  qualityScore: number;
  subScores: QualitySubScores;
  columnNulls: ColumnNullStat[];
  issues: AuditIssue[];
  issuesTruncated: boolean;
}

/* ============================================================================
 * 3. Contrato de Estadísticos Descriptivos y Proyección (StatsResult)
 * ============================================================================ */

export interface DescriptiveSummary {
  n: number;
  mean: number;
  median: number;
  mode: number[];
  modeCount: number;
  stdSample: number | null;
  varSample: number | null;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
  fenceLow: number;
  fenceHigh: number;
  outliers: number;
  sum: number;
}

export interface FrequencyRow {
  value: string;
  /** Frecuencia absoluta */
  f: number;
  /** Frecuencia relativa (%) */
  h: number;
  /** Frecuencia acumulada absoluta */
  F: number;
  /** Frecuencia acumulada relativa (%) */
  H: number;
}

export interface FrequencyTable {
  n: number;
  k: number;
  sumH: number;
  rows: FrequencyRow[];
}

export interface RecurrenceHistogram {
  '1': number;
  '2': number;
  '3': number;
  '4': number;
  '5+': number;
}

export interface DeltaMetric {
  current: number;
  previous: number | null;
  deltaAbs: number | null;
  deltaPct: number | null;
}

export type TimeGranularity = 'daily' | 'weekly' | 'monthly';

export interface TimeSeriesPoint {
  period: string;
  observed: number | null;
  ma3: number | null;
  trend: number | null;
  projected: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  isProjected: boolean;
}

export interface LinearRegressionStats {
  n: number;
  a: number;
  b: number;
  r2: number | null;
  se: number | null;
  t975: number | null;
}

export interface TimeSeriesForecast {
  granularity: TimeGranularity;
  points: TimeSeriesPoint[];
  regression: LinearRegressionStats | null;
}

export interface CategoryComparisonRow {
  value: string;
  current: number;
  previous: number;
  deltaAbs: number;
  deltaPct: number | null;
}

export interface HeatmapCell {
  /** 0 = Lunes .. 6 = Domingo */
  weekday: number;
  /** 0 .. 23 */
  hour: number;
  count: number;
}

export interface StatsResult {
  snapshotId: string;
  previousSnapshotId: string | null;
  computedAt: number;
  kpis: {
    attentionsN: DeltaMetric;
    uniqueUsersU: DeltaMetric;
    recurrenceRate: DeltaMetric;
    servicesCount: DeltaMetric;
    turnosCount: DeltaMetric;
    turnosNoAtendidos: DeltaMetric;
    validRows: DeltaMetric;
    avgAtencionSeg: DeltaMetric;
    avgSalaSeg: DeltaMetric;
  };
  dateMin: string | null;
  dateMax: string | null;
  attentionsPerUser: DescriptiveSummary | null;
  durationSalaSeg: DescriptiveSummary | null;
  durationAtencionSeg: DescriptiveSummary | null;
  durationServicioSeg: DescriptiveSummary | null;
  frequencies: {
    sede: FrequencyTable;
    categoria: FrequencyTable;
    tipoDoc: FrequencyTable;
    servicio: FrequencyTable;
  };
  sedeComparison: CategoryComparisonRow[];
  servicioComparison: CategoryComparisonRow[];
  recurrenceHistogram: RecurrenceHistogram;
  defaultGranularity: TimeGranularity;
  series: {
    daily: TimeSeriesForecast;
    weekly: TimeSeriesForecast;
    monthly: TimeSeriesForecast;
  };
  heatmap: {
    cells: HeatmapCell[];
    weekdayTotals: Record<number, number>;
  };
}

/* ============================================================================
 * 4. Contrato de Trazabilidad por Documento de Identidad
 * ============================================================================ */

export interface PersonTraceability {
  personKey: string;
  tipoDoc: string;
  nroDocNorm: string;
  nroDocOriginal: string;
  ciudadano: string;
  totalAttentions: number;
  totalServices: number;
  totalTurnosNoAtendidos: number;
  firstDate: number | null;
  lastDate: number | null;
  byService: Array<{ servicio: string; count: number }>;
  byPeriod: Array<{ period: string; count: number }>;
  timeline: AttentionRecord[];
}

/* ============================================================================
 * 5. Contrato de IndexedDB y Respaldo Local Cifrado
 * ============================================================================ */

export const DB_NAME = 'auditoria_atenciones_db' as const;
export const DB_VERSION = 1 as const;

export interface MasterSchemaEntry {
  id: 'official';
  columns: readonly OfficialColumn[];
  customAliases: Record<string, OfficialColumn>;
  updatedAt: number;
}

export interface EncryptedBackupEnvelope {
  format: 'auditoria-atenciones-backup';
  version: 1;
  createdAt: number;
  kdf: 'PBKDF2-SHA256';
  iterations: 250000;
  cipher: 'AES-GCM-256';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
}

/* ============================================================================
 * 6. Contrato de Mensajes Web Worker ↔ UI
 * ============================================================================ */

export type WorkerProgressStage = 'reading' | 'validating' | 'auditing' | 'stats';

export type WorkerRequest =
  | {
      type: 'INSPECT_FILE';
      requestId: string;
      buffer: ArrayBuffer;
      fileName: string;
      customAliases?: Record<string, OfficialColumn>;
    }
  | {
      type: 'PROCESS_FILE';
      requestId: string;
      buffer: ArrayBuffer;
      fileName: string;
      mode: LoadMode;
      mapping: ColumnMapping;
      existingDedupKeys: string[];
      snapshotId: string;
    }
  | {
      type: 'COMPUTE_STATS';
      requestId: string;
      records: AttentionRecord[];
      previousRecords: AttentionRecord[] | null;
      snapshotId: string;
      previousSnapshotId: string | null;
    };

export type WorkerResponse =
  | {
      type: 'PROGRESS';
      requestId: string;
      stage: WorkerProgressStage;
      percent: number;
      message: string;
    }
  | {
      type: 'INSPECT_RESULT';
      requestId: string;
      validation: SchemaValidationResult;
      totalRowsEstimate: number;
    }
  | {
      type: 'PROCESS_RESULT';
      requestId: string;
      records: AttentionRecord[];
      audit: AuditReport;
      snapshotMeta: SnapshotMeta;
    }
  | {
      type: 'STATS_RESULT';
      requestId: string;
      stats: StatsResult;
    }
  | {
      type: 'ERROR';
      requestId: string;
      message: string;
    };
