import type {
  AttentionRecord,
  CategoryComparisonRow,
  DeltaMetric,
  DescriptiveSummary,
  FrequencyRow,
  FrequencyTable,
  HeatmapCell,
  LinearRegressionStats,
  PersonTraceability,
  RecurrenceHistogram,
  StatsResult,
  TimeGranularity,
  TimeSeriesForecast,
  TimeSeriesPoint,
} from '../types';
import {
  formatDateDay,
  formatDateMonth,
  formatDateTime,
  formatWeekMonday,
  normalizeDocument,
} from './formatters';

/* ============================================================================
 * 1. Utilidades matemáticas exactas (Cuartiles tipo 7, t-Student, OLS)
 * ============================================================================ */

function logGamma(z: number): number {
  const cof = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.1208650973866179e-2,
    -0.5395239384953e-5,
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-14;
  const fpMin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

function studentTCdf(t: number, df: number): number {
  const x = df / (df + t * t);
  const p = 0.5 * regularizedIncompleteBeta(x, df / 2, 0.5);
  return t >= 0 ? 1 - p : p;
}

/** Cuantil t_{0.975, df} con precisión < 1e-10 respecto a scipy.stats.t.ppf(0.975, df). */
export function tQuantile975(df: number): number {
  if (df <= 0) return NaN;
  let lo = 1.9;
  let hi = df === 1 ? 13.0 : df === 2 ? 4.5 : 3.5;
  while (studentTCdf(hi, df) < 0.975) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (studentTCdf(mid, df) < 0.975) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/** Percentil Hyndman-Fan tipo 7 (idéntico a numpy.percentile(..., 'linear') y Excel CUARTIL.INC). */
function percentileType7(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  if (n === 1) return sorted[0];
  const idx = p * (n - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (idx - lo) * (sorted[hi] - sorted[lo]);
}

export function describeNumeric(values: number[]): DescriptiveSummary | null {
  const n = values.length;
  if (n === 0) return null;

  const sorted = [...values].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  const mean = sum / n;
  const median = percentileType7(sorted, 0.5);
  const q1 = percentileType7(sorted, 0.25);
  const q3 = percentileType7(sorted, 0.75);
  const iqr = q3 - q1;
  const fenceLow = q1 - 1.5 * iqr;
  const fenceHigh = q3 + 1.5 * iqr;

  // Moda (empates ordenados ascendentemente)
  const counts = new Map<number, number>();
  let maxCount = 0;
  for (let i = 0; i < n; i++) {
    const v = sorted[i];
    const c = (counts.get(v) ?? 0) + 1;
    counts.set(v, c);
    if (c > maxCount) maxCount = c;
  }
  const modes: number[] = [];
  for (const [v, c] of counts.entries()) {
    if (c === maxCount) modes.push(v);
  }

  let sqDiff = 0;
  let outliers = 0;
  for (let i = 0; i < n; i++) {
    const v = sorted[i];
    const diff = v - mean;
    sqDiff += diff * diff;
    if (v < fenceLow || v > fenceHigh) outliers++;
  }

  const varSample = n > 1 ? sqDiff / (n - 1) : null;
  const stdSample = varSample !== null ? Math.sqrt(varSample) : null;

  return {
    n,
    mean,
    median,
    mode: modes.slice(0, 5),
    modeCount: maxCount,
    stdSample,
    varSample,
    min: sorted[0],
    max: sorted[n - 1],
    q1,
    q3,
    iqr,
    fenceLow,
    fenceHigh,
    outliers,
    sum,
  };
}

export function buildFrequencyTable(values: string[]): FrequencyTable {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const v = raw || 'Sin dato';
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }

  const n = values.length;
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  let F = 0;
  let sumH = 0;
  const rows: FrequencyRow[] = sorted.map(([value, f]) => {
    F += f;
    const h = n > 0 ? (f / n) * 100 : 0;
    const H = n > 0 ? (F / n) * 100 : 0;
    sumH += h;
    return {
      value,
      f,
      h: Number(h.toFixed(6)),
      F,
      H: Number(H.toFixed(6)),
    };
  });

  return {
    n,
    k: rows.length,
    sumH: Number(sumH.toFixed(6)),
    rows,
  };
}

/* ============================================================================
 * 2. Series temporales, promedio móvil MA(3) y proyección OLS
 * ============================================================================ */

function generateNextPeriodLabels(
  lastLabel: string,
  granularity: TimeGranularity,
  horizon: number,
): string[] {
  const out: string[] = [];
  if (granularity === 'daily') {
    const [y, m, d] = lastLabel.split('-').map(Number);
    let dt = new Date(y, m - 1, d);
    for (let i = 0; i < horizon; i++) {
      dt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);
      if (dt.getDay() === 0) {
        dt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);
      }
      out.push(formatDateDay(dt.getTime()));
    }
    return out;
  }

  if (granularity === 'weekly') {
    const [y, m, d] = lastLabel.split('-').map(Number);
    let dt = new Date(y, m - 1, d);
    for (let i = 0; i < horizon; i++) {
      dt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 7);
      out.push(formatDateDay(dt.getTime()));
    }
    return out;
  }

  const [y, m] = lastLabel.split('-').map(Number);
  let year = y;
  let month = m;
  for (let i = 0; i < horizon; i++) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    out.push(`${year}-${String(month).padStart(2, '0')}`);
  }
  return out;
}

export function buildTimeSeriesForecast(
  entries: Array<[string, number]>,
  granularity: TimeGranularity,
  horizon = 3,
): TimeSeriesForecast {
  const sorted = [...entries].sort((a, b) => a[0].localeCompare(b[0]));
  const n = sorted.length;
  if (n === 0) {
    return { granularity, points: [], regression: null };
  }

  const y = sorted.map((e) => e[1]);
  const xb = (n - 1) / 2;
  let sumY = 0;
  for (let i = 0; i < n; i++) sumY += y[i];
  const yb = sumY / n;

  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - xb;
    sxx += dx * dx;
    sxy += dx * (y[i] - yb);
  }

  const b = sxx > 0 ? sxy / sxx : 0;
  const a = yb - b * xb;

  let sse = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    const yhat = a + b * i;
    const err = y[i] - yhat;
    sse += err * err;
    const dy = y[i] - yb;
    sst += dy * dy;
  }

  const r2 = sst > 0 ? 1 - sse / sst : null;
  const se = n > 2 ? Math.sqrt(sse / (n - 2)) : null;
  const t975 = n > 2 ? tQuantile975(n - 2) : null;

  const regression: LinearRegressionStats = { n, a, b, r2, se, t975 };
  const points: TimeSeriesPoint[] = [];

  for (let i = 0; i < n; i++) {
    const ma3 = i >= 2 ? (y[i] + y[i - 1] + y[i - 2]) / 3 : null;
    points.push({
      period: sorted[i][0],
      observed: y[i],
      ma3,
      trend: a + b * i,
      projected: null,
      ciLow: null,
      ciHigh: null,
      isProjected: false,
    });
  }

  if (n >= 2) {
    const futureLabels = generateNextPeriodLabels(sorted[n - 1][0], granularity, horizon);
    for (let h = 1; h <= horizon; h++) {
      const x0 = n - 1 + h;
      const yhat = a + b * x0;
      const half =
        se !== null && t975 !== null && sxx > 0
          ? t975 * se * Math.sqrt(1 + 1 / n + ((x0 - xb) * (x0 - xb)) / sxx)
          : null;
      points.push({
        period: futureLabels[h - 1],
        observed: null,
        ma3: null,
        trend: yhat,
        projected: Math.max(0, yhat),
        ciLow: half !== null ? Math.max(0, yhat - half) : null,
        ciHigh: half !== null ? yhat + half : null,
        isProjected: true,
      });
    }
  }

  return { granularity, points, regression };
}

/* ============================================================================
 * 3. Unidades, agregados y cálculo integral StatsResult
 * ============================================================================ */

interface CoreAggregates {
  attentions: AttentionRecord[];
  services: AttentionRecord[];
  turnosCount: number;
  turnosNoAtendidos: number;
  uniqueUsersU: number;
  recurrenceRate: number;
  avgSalaSeg: number;
  avgAtencionSeg: number;
  perUserCounts: number[];
  salaDurations: number[];
  atencionDurations: number[];
  servicioDurations: number[];
  sedeFreq: FrequencyTable;
  categoriaFreq: FrequencyTable;
  tipoDocFreq: FrequencyTable;
  servicioFreq: FrequencyTable;
  recurrenceHistogram: RecurrenceHistogram;
  dailyCounts: Map<string, number>;
  weeklyCounts: Map<string, number>;
  monthlyCounts: Map<string, number>;
  heatmapCells: HeatmapCell[];
  weekdayTotals: Record<number, number>;
  dateMin: string | null;
  dateMax: string | null;
}

function extractCoreAggregates(records: AttentionRecord[]): CoreAggregates {
  const seenAtencion = new Set<string>();
  const attentions: AttentionRecord[] = [];
  const services: AttentionRecord[] = [];
  const allTurnos = new Set<string>();
  const attendedTurnos = new Set<string>();

  for (const r of records) {
    if (r.idTurno) allTurnos.add(r.idTurno);
    if (r.idAtencion) {
      if (r.idTurno) attendedTurnos.add(r.idTurno);
      if (!seenAtencion.has(r.idAtencion)) {
        seenAtencion.add(r.idAtencion);
        attentions.push(r);
      }
    }
    if (r.idServicio) {
      services.push(r);
    }
  }

  let turnosNoAtendidos = 0;
  for (const t of allTurnos) {
    if (!attendedTurnos.has(t)) turnosNoAtendidos++;
  }

  const userAttCounts = new Map<string, number>();
  const salaDurations: number[] = [];
  const atencionDurations: number[] = [];
  const servicioDurations: number[] = [];
  const dailyCounts = new Map<string, number>();
  const weeklyCounts = new Map<string, number>();
  const monthlyCounts = new Map<string, number>();
  const weekdayTotals: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const heatMap = new Map<string, number>();

  let minTs: number | null = null;
  let maxTs: number | null = null;

  for (const a of attentions) {
    userAttCounts.set(a.personKey, (userAttCounts.get(a.personKey) ?? 0) + 1);
    if (a.tiempoSalaSeg !== null) salaDurations.push(a.tiempoSalaSeg);
    if (a.tiempoAtencionSeg !== null) atencionDurations.push(a.tiempoAtencionSeg);

    if (a.inicioAtencion !== null) {
      if (minTs === null || a.inicioAtencion < minTs) minTs = a.inicioAtencion;
      if (maxTs === null || a.inicioAtencion > maxTs) maxTs = a.inicioAtencion;

      const day = formatDateDay(a.inicioAtencion);
      const week = formatWeekMonday(a.inicioAtencion);
      const month = formatDateMonth(a.inicioAtencion);
      dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
      weeklyCounts.set(week, (weeklyCounts.get(week) ?? 0) + 1);
      monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);

      const d = new Date(a.inicioAtencion);
      const mon0 = (d.getDay() + 6) % 7; // 0 = Lunes .. 6 = Domingo
      const hour = d.getHours();
      weekdayTotals[mon0] = (weekdayTotals[mon0] ?? 0) + 1;
      const hk = `${mon0}:${hour}`;
      heatMap.set(hk, (heatMap.get(hk) ?? 0) + 1);
    }
  }

  for (const s of services) {
    if (s.tiempoServicioSeg !== null) servicioDurations.push(s.tiempoServicioSeg);
  }

  const perUserCounts = [...userAttCounts.values()];
  const recurrenceHistogram: RecurrenceHistogram = { '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 };
  for (const c of perUserCounts) {
    if (c === 1) recurrenceHistogram['1']++;
    else if (c === 2) recurrenceHistogram['2']++;
    else if (c === 3) recurrenceHistogram['3']++;
    else if (c === 4) recurrenceHistogram['4']++;
    else if (c >= 5) recurrenceHistogram['5+']++;
  }

  const heatmapCells: HeatmapCell[] = [];
  for (const [hk, count] of heatMap.entries()) {
    const [w, h] = hk.split(':').map(Number);
    heatmapCells.push({ weekday: w, hour: h, count });
  }

  const uniqueUsersU = userAttCounts.size;
  const N = attentions.length;
  const sumSala = salaDurations.reduce((acc, v) => acc + v, 0);
  const sumAtencion = atencionDurations.reduce((acc, v) => acc + v, 0);

  return {
    attentions,
    services,
    turnosCount: allTurnos.size,
    turnosNoAtendidos,
    uniqueUsersU,
    recurrenceRate: uniqueUsersU > 0 ? N / uniqueUsersU : 0,
    avgSalaSeg: salaDurations.length > 0 ? sumSala / salaDurations.length : 0,
    avgAtencionSeg: atencionDurations.length > 0 ? sumAtencion / atencionDurations.length : 0,
    perUserCounts,
    salaDurations,
    atencionDurations,
    servicioDurations,
    sedeFreq: buildFrequencyTable(attentions.map((a) => a.sede)),
    categoriaFreq: buildFrequencyTable(attentions.map((a) => a.categoria)),
    tipoDocFreq: buildFrequencyTable(attentions.map((a) => String(a.tipoDoc))),
    servicioFreq: buildFrequencyTable(services.map((s) => s.servicio ?? 'Sin servicio')),
    recurrenceHistogram,
    dailyCounts,
    weeklyCounts,
    monthlyCounts,
    heatmapCells,
    weekdayTotals,
    dateMin: minTs !== null ? formatDateTime(minTs) : null,
    dateMax: maxTs !== null ? formatDateTime(maxTs) : null,
  };
}

function makeDelta(current: number, previous: number | null): DeltaMetric {
  if (previous === null) {
    return { current, previous: null, deltaAbs: null, deltaPct: null };
  }
  const deltaAbs = current - previous;
  const deltaPct = previous !== 0 ? (deltaAbs / previous) * 100 : null;
  return { current, previous, deltaAbs, deltaPct };
}

function compareCategories(
  curr: FrequencyTable,
  prev: FrequencyTable | null,
): CategoryComparisonRow[] {
  const prevMap = new Map<string, number>();
  if (prev) {
    for (const r of prev.rows) prevMap.set(r.value, r.f);
  }
  const keys = new Set<string>(curr.rows.map((r) => r.value));
  if (prev) {
    for (const r of prev.rows) keys.add(r.value);
  }

  const currMap = new Map<string, number>(curr.rows.map((r) => [r.value, r.f]));
  const rows: CategoryComparisonRow[] = [];
  for (const value of keys) {
    const c = currMap.get(value) ?? 0;
    const p = prevMap.get(value) ?? 0;
    const deltaAbs = c - p;
    const deltaPct = p !== 0 ? (deltaAbs / p) * 100 : null;
    rows.push({ value, current: c, previous: p, deltaAbs, deltaPct });
  }

  return rows.sort((a, b) => b.current - a.current || a.value.localeCompare(b.value));
}

export function computeStats(
  records: AttentionRecord[],
  previousRecords: AttentionRecord[] | null,
  snapshotId: string,
  previousSnapshotId: string | null,
): StatsResult {
  const curr = extractCoreAggregates(records);
  const prev = previousRecords && previousRecords.length > 0 ? extractCoreAggregates(previousRecords) : null;

  const defaultGranularity: TimeGranularity = curr.monthlyCounts.size >= 3 ? 'monthly' : 'daily';

  return {
    snapshotId,
    previousSnapshotId: prev ? previousSnapshotId : null,
    computedAt: Date.now(),
    kpis: {
      attentionsN: makeDelta(curr.attentions.length, prev ? prev.attentions.length : null),
      uniqueUsersU: makeDelta(curr.uniqueUsersU, prev ? prev.uniqueUsersU : null),
      recurrenceRate: makeDelta(curr.recurrenceRate, prev ? prev.recurrenceRate : null),
      servicesCount: makeDelta(curr.services.length, prev ? prev.services.length : null),
      turnosCount: makeDelta(curr.turnosCount, prev ? prev.turnosCount : null),
      turnosNoAtendidos: makeDelta(curr.turnosNoAtendidos, prev ? prev.turnosNoAtendidos : null),
      validRows: makeDelta(records.length, prev && previousRecords ? previousRecords.length : null),
      avgAtencionSeg: makeDelta(curr.avgAtencionSeg, prev ? prev.avgAtencionSeg : null),
      avgSalaSeg: makeDelta(curr.avgSalaSeg, prev ? prev.avgSalaSeg : null),
    },
    dateMin: curr.dateMin,
    dateMax: curr.dateMax,
    attentionsPerUser: describeNumeric(curr.perUserCounts),
    durationSalaSeg: describeNumeric(curr.salaDurations),
    durationAtencionSeg: describeNumeric(curr.atencionDurations),
    durationServicioSeg: describeNumeric(curr.servicioDurations),
    frequencies: {
      sede: curr.sedeFreq,
      categoria: curr.categoriaFreq,
      tipoDoc: curr.tipoDocFreq,
      servicio: curr.servicioFreq,
    },
    sedeComparison: compareCategories(curr.sedeFreq, prev ? prev.sedeFreq : null),
    servicioComparison: compareCategories(curr.servicioFreq, prev ? prev.servicioFreq : null),
    recurrenceHistogram: curr.recurrenceHistogram,
    defaultGranularity,
    series: {
      daily: buildTimeSeriesForecast([...curr.dailyCounts.entries()], 'daily', 3),
      weekly: buildTimeSeriesForecast([...curr.weeklyCounts.entries()], 'weekly', 3),
      monthly: buildTimeSeriesForecast([...curr.monthlyCounts.entries()], 'monthly', 3),
    },
    heatmap: {
      cells: curr.heatmapCells,
      weekdayTotals: curr.weekdayTotals,
    },
  };
}

/* ============================================================================
 * 4. Índice O(1) de Trazabilidad por Documento de Identidad
 * ============================================================================ */

export function buildPersonIndex(records: AttentionRecord[]): Map<string, AttentionRecord[]> {
  const index = new Map<string, AttentionRecord[]>();
  for (const r of records) {
    const list = index.get(r.personKey);
    if (list) {
      list.push(r);
    } else {
      index.set(r.personKey, [r]);
    }
  }
  return index;
}

export function queryPersonTraceability(
  index: Map<string, AttentionRecord[]>,
  rawDocument: string,
  tipoDocFilter?: string,
): PersonTraceability[] {
  const { norm } = normalizeDocument(rawDocument);
  if (!norm) return [];

  const matchedKeys: string[] = [];
  if (tipoDocFilter && tipoDocFilter !== 'ALL') {
    const key = `${tipoDocFilter.toUpperCase()}:${norm}`;
    if (index.has(key)) matchedKeys.push(key);
  } else {
    const suffix = `:${norm}`;
    for (const key of index.keys()) {
      if (key.endsWith(suffix)) matchedKeys.push(key);
    }
  }

  return matchedKeys.map((personKey) => {
    const rawList = index.get(personKey) ?? [];
    const timeline = [...rawList].sort((a, b) => {
      const ta = a.inicioAtencion ?? a.fechaSolicitud ?? 0;
      const tb = b.inicioAtencion ?? b.fechaSolicitud ?? 0;
      return tb - ta;
    });

    const attSet = new Set<string>();
    const allTurnos = new Set<string>();
    const attendedTurnos = new Set<string>();
    const serviceCounts = new Map<string, number>();
    const periodCounts = new Map<string, number>();

    let totalServices = 0;
    let firstDate: number | null = null;
    let lastDate: number | null = null;

    for (const r of timeline) {
      if (r.idTurno) allTurnos.add(r.idTurno);
      if (r.idAtencion) {
        attSet.add(r.idAtencion);
        if (r.idTurno) attendedTurnos.add(r.idTurno);
      }
      if (r.idServicio) {
        totalServices++;
      }

      const srvLabel = r.servicio ?? 'Sin servicio (turno no atendido)';
      serviceCounts.set(srvLabel, (serviceCounts.get(srvLabel) ?? 0) + 1);

      const ts = r.inicioAtencion ?? r.fechaSolicitud;
      if (ts !== null) {
        if (firstDate === null || ts < firstDate) firstDate = ts;
        if (lastDate === null || ts > lastDate) lastDate = ts;
        const period = formatDateMonth(ts);
        periodCounts.set(period, (periodCounts.get(period) ?? 0) + 1);
      }
    }

    let totalTurnosNoAtendidos = 0;
    for (const t of allTurnos) {
      if (!attendedTurnos.has(t)) totalTurnosNoAtendidos++;
    }

    const head = timeline[0];
    return {
      personKey,
      tipoDoc: String(head.tipoDoc),
      nroDocNorm: head.nroDocNorm,
      nroDocOriginal: head.nroDocOriginal,
      ciudadano: head.ciudadano,
      totalAttentions: attSet.size,
      totalServices,
      totalTurnosNoAtendidos,
      firstDate,
      lastDate,
      byService: [...serviceCounts.entries()]
        .map(([servicio, count]) => ({ servicio, count }))
        .sort((a, b) => b.count - a.count),
      byPeriod: [...periodCounts.entries()]
        .map(([period, count]) => ({ period, count }))
        .sort((a, b) => a.period.localeCompare(b.period)),
      timeline,
    };
  });
}
