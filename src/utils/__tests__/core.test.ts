import { describe, expect, it } from 'vitest';
import { OFFICIAL_COLUMNS, type ColumnMapping, type OfficialColumn } from '../../types';
import { auditAndNormalizeRows } from '../dataAuditor';
import {
  buildFrequencyTable,
  buildPersonIndex,
  buildTimeSeriesForecast,
  computeStats,
  describeNumeric,
  queryPersonTraceability,
  tQuantile975,
} from '../descriptiveStats';
import {
  isDocumentValid,
  normalizeDocument,
  parseDateTime,
  parseDurationSeconds,
} from '../formatters';
import { validateSchema } from '../schemaValidator';

function makeOfficialRow(overrides: Partial<Record<OfficialColumn, string>> = {}) {
  const base: Record<OfficialColumn, string> = {
    Sede: 'SUPERCADE CAD',
    Entidad: 'SDP',
    'Fecha de Solicitud Turno': '2026-11-03 08:00:00',
    'ID Turno': 'T-100',
    'Número Turno': 'A-001',
    'Tipo de Documento Ciudadano': 'CC',
    'Nro Documento Ciudadano': '80850521',
    Ciudadano: 'USUARIO PRUEBA',
    'Tiempo en Sala (HH:MI:SS)': '00:05:00',
    'ID Atención': 'A-100',
    'Fecha Inicio de Atención': '2026-11-03 08:05:00',
    'Fecha Fin de Atención': '2026-11-03 08:10:00',
    'Tiempo de Atención (HH:MI:SS)': '00:05:00',
    Categoria: 'SISBEN',
    'ID Servicio Atendido': 'S-100',
    Servicio: 'INFORMACIÓN',
    'Fecha Inicio de Servicio': '2026-11-03 08:05:00',
    'Fecha Fin de Servicio': '2026-11-03 08:10:00',
    'Tiempo de Servicio (HH:MI:SS)': '00:05:00',
    'Módulo de Atención': 'Módulo 1',
    Asesor: 'ASESOR UNO',
    Orientador: 'ORIENTADOR UNO',
  };
  return { ...base, ...overrides };
}

const EXACT_MAPPING = Object.fromEntries(
  OFFICIAL_COLUMNS.map((c) => [c, c]),
) as ColumnMapping;

describe('Normalización y parseo', () => {
  it('normaliza documentos quitando signos y ceros a la izquierda preservando original', () => {
    const res = normalizeDocument(' 00.204-04126 ');
    expect(res.original).toBe('00.204-04126');
    expect(res.cleaned).toBe('0020404126');
    expect(res.norm).toBe('20404126');
  });

  it('valida formatos de documento por tipo', () => {
    expect(isDocumentValid('CC', '80850521')).toBe(true);
    expect(isDocumentValid('CC', '878')).toBe(false);
    expect(isDocumentValid('CE', 'LUIS')).toBe(false);
    expect(isDocumentValid('PPT', '5902197')).toBe(true);
  });

  it('convierte fechas y duraciones correctamente', () => {
    const ts = parseDateTime('2026-11-03 08:05:10');
    expect(ts).not.toBeNull();
    expect(parseDurationSeconds('01:02:03')).toBe(3723);
    expect(parseDurationSeconds('invalid')).toBeNull();
  });
});

describe('Schema Validator', () => {
  it('marca compatible cuando están las 22 columnas oficiales', () => {
    const res = validateSchema('Sheet1', [...OFFICIAL_COLUMNS], [makeOfficialRow()]);
    expect(res.status).toBe('compatible');
    expect(res.missingCritical).toHaveLength(0);
  });

  it('solicita remapeo cuando una columna crítica viene con alias', () => {
    const headers = OFFICIAL_COLUMNS.map((c) =>
      c === 'Nro Documento Ciudadano' ? 'Documento' : c,
    );
    const res = validateSchema('Sheet1', headers, []);
    expect(res.status).toBe('needs_remap');
    expect(res.mapping['Nro Documento Ciudadano']).toBe('Documento');
  });

  it('bloquea cuando faltan columnas críticas sin columnas suficientes para mapear', () => {
    const res = validateSchema('Sheet1', ['Sede', 'Servicio'], []);
    expect(res.status).toBe('blocked');
    expect(res.blockingErrors.length).toBeGreaterThan(0);
  });
});

describe('Auditoría y Deduplicación Incremental', () => {
  it('detecta duplicados internos y entre cortes en modo merge', () => {
    const row1 = makeOfficialRow({ 'ID Servicio Atendido': 'S-1', 'ID Atención': 'A-1' });
    const row2 = makeOfficialRow({ 'ID Servicio Atendido': 'S-1', 'ID Atención': 'A-1' }); // dup interno
    const row3 = makeOfficialRow({
      'ID Servicio Atendido': 'S-2',
      'ID Atención': 'A-2',
      'ID Turno': 'T-2',
    });

    const firstPass = auditAndNormalizeRows(
      [row1, row2, row3],
      EXACT_MAPPING,
      'cut-1',
      'corte1.xlsx',
      'replace',
      new Set(),
    );
    expect(firstPass.records).toHaveLength(2);
    expect(firstPass.audit.internalDuplicates).toBe(1);

    const existing = new Set(firstPass.records.map((r) => r.dedupKey));
    const row4 = makeOfficialRow({
      'ID Servicio Atendido': 'S-3',
      'ID Atención': 'A-3',
      'ID Turno': 'T-3',
    });
    const mergePass = auditAndNormalizeRows(
      [row1, row4],
      EXACT_MAPPING,
      'cut-2',
      'corte2.xlsx',
      'merge',
      existing,
    );
    expect(mergePass.records).toHaveLength(1);
    expect(mergePass.audit.crossCutDuplicates).toBe(1);
  });
});

describe('Estadísticos Descriptivos, Proyección y Trazabilidad', () => {
  it('calcula cuartiles tipo 7, desviación muestral y outliers Tukey', () => {
    const summary = describeNumeric([10, 20, 30, 40, 100]);
    expect(summary).not.toBeNull();
    expect(summary!.n).toBe(5);
    expect(summary!.mean).toBeCloseTo(40, 9);
    expect(summary!.median).toBeCloseTo(30, 9);
    expect(summary!.q1).toBeCloseTo(20, 9);
    expect(summary!.q3).toBeCloseTo(40, 9);
    expect(summary!.iqr).toBeCloseTo(20, 9);
    expect(summary!.fenceHigh).toBeCloseTo(70, 9);
    expect(summary!.outliers).toBe(1);
    expect(summary!.stdSample).toBeCloseTo(Math.sqrt(1250), 9);
  });

  it('cumple invariantes de tabla de frecuencias', () => {
    const table = buildFrequencyTable(['A', 'B', 'A', 'C', 'A']);
    expect(table.n).toBe(5);
    expect(table.rows.reduce((s, r) => s + r.f, 0)).toBe(5);
    expect(table.sumH).toBeCloseTo(100, 5);
  });

  it('calcula tQuantile975 y proyección OLS con banda al 95%', () => {
    expect(tQuantile975(21)).toBeCloseTo(2.0796138447, 6);
    const forecast = buildTimeSeriesForecast(
      [
        ['2026-11-01', 10],
        ['2026-11-02', 20],
        ['2026-11-03', 30],
        ['2026-11-04', 40],
      ],
      'daily',
      3,
    );
    expect(forecast.regression).not.toBeNull();
    expect(forecast.regression!.b).toBeCloseTo(10, 9);
    expect(forecast.regression!.r2).toBeCloseTo(1, 9);
    const projected = forecast.points.filter((p) => p.isProjected);
    expect(projected).toHaveLength(3);
    expect(projected[0].projected).toBeCloseTo(50, 9);
  });

  it('consulta trazabilidad por documento normalizado y evita colisiones por tipo', () => {
    const rows = [
      makeOfficialRow({
        'Tipo de Documento Ciudadano': 'CC',
        'Nro Documento Ciudadano': '123456',
        'ID Atención': 'A-1',
        'ID Servicio Atendido': 'S-1',
      }),
      makeOfficialRow({
        'Tipo de Documento Ciudadano': 'CE',
        'Nro Documento Ciudadano': '00123456',
        'ID Atención': 'A-2',
        'ID Servicio Atendido': 'S-2',
      }),
    ];
    const { records } = auditAndNormalizeRows(
      rows,
      EXACT_MAPPING,
      'cut-1',
      'test.xlsx',
      'replace',
      new Set(),
    );
    const stats = computeStats(records, null, 'cut-1', null);
    expect(stats.kpis.attentionsN.current).toBe(2);
    expect(stats.kpis.uniqueUsersU.current).toBe(2);

    const index = buildPersonIndex(records);
    expect(queryPersonTraceability(index, '123.456', 'CC')).toHaveLength(1);
    expect(queryPersonTraceability(index, '123456', 'ALL')).toHaveLength(2);
  });
});
