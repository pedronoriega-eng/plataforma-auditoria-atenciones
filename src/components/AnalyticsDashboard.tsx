import ReactECharts from 'echarts-for-react';
import { useRef, useState } from 'react';
import { useData } from '../context/DataContext';
import type { DeltaMetric, DescriptiveSummary, FrequencyTable, TimeGranularity } from '../types';
import { formatDurationSeconds } from '../utils/formatters';

function downloadChartImage(
  instanceRef: React.RefObject<ReactECharts | null>,
  fileName: string,
  format: 'png' | 'svg',
) {
  const instance = instanceRef.current?.getEchartsInstance();
  if (!instance) return;
  const dataUrl = instance.getDataURL({
    type: format,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
  });
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${fileName}.${format}`;
  a.click();
}

function ChartCard({
  title,
  subtitle,
  fileName,
  option,
  height = 340,
  extraControls,
}: {
  title: string;
  subtitle?: string;
  fileName: string;
  option: Record<string, unknown>;
  height?: number;
  extraControls?: React.ReactNode;
}) {
  const chartRef = useRef<ReactECharts | null>(null);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {extraControls}
          <button
            type="button"
            onClick={() => downloadChartImage(chartRef, fileName, 'png')}
            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
          >
            PNG
          </button>
          <button
            type="button"
            onClick={() => downloadChartImage(chartRef, fileName, 'svg')}
            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
          >
            SVG
          </button>
        </div>
      </div>
      <ReactECharts
        ref={chartRef}
        option={option}
        style={{ height, width: '100%' }}
        opts={{ renderer: 'svg' }}
        notMerge
      />
    </div>
  );
}

function KpiCard({
  label,
  metric,
  formatter = (v) => v.toLocaleString('es-CO'),
  subtitle,
}: {
  label: string;
  metric: DeltaMetric;
  formatter?: (value: number) => string;
  subtitle?: string;
}) {
  const hasDelta = metric.deltaAbs !== null;
  const isPositive = (metric.deltaAbs ?? 0) >= 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
        {formatter(metric.current)}
      </div>
      <div className="mt-2 flex items-center justify-between text-xs">
        {hasDelta ? (
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 font-semibold ${
              isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            {isPositive ? '+' : ''}
            {formatter(metric.deltaAbs ?? 0)}
            {metric.deltaPct !== null
              ? ` (${isPositive ? '+' : ''}${metric.deltaPct.toFixed(1)}%)`
              : ''}
          </span>
        ) : (
          <span className="text-slate-400">Primer corte cargado</span>
        )}
        {subtitle && <span className="text-slate-400">{subtitle}</span>}
      </div>
    </div>
  );
}

function DescriptiveRow({
  label,
  summary,
  isDuration = false,
}: {
  label: string;
  summary: DescriptiveSummary | null;
  isDuration?: boolean;
}) {
  if (!summary) return null;
  const fmt = (v: number | null) => {
    if (v === null) return '—';
    return isDuration ? formatDurationSeconds(v) : v.toFixed(2);
  };

  return (
    <tr className="border-t border-slate-100 text-xs text-slate-700">
      <td className="py-2.5 pr-3 font-semibold text-slate-900">{label}</td>
      <td className="px-2 py-2.5 text-right">{summary.n.toLocaleString('es-CO')}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.mean)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.median)}</td>
      <td className="px-2 py-2.5 text-right">
        {summary.mode.map((m) => fmt(m)).join(', ')}
      </td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.stdSample)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.q1)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.q3)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.iqr)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.min)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(summary.max)}</td>
      <td className="pl-2 py-2.5 text-right font-medium text-amber-700">
        {summary.outliers.toLocaleString('es-CO')}
      </td>
    </tr>
  );
}

const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function AnalyticsDashboard() {
  const { stats, openUploadModal } = useData();
  const [granularity, setGranularity] = useState<TimeGranularity | null>(null);
  const [freqTab, setFreqTab] = useState<'sede' | 'servicio' | 'categoria' | 'tipoDoc'>('sede');

  if (!stats) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          Aún no hay una base de datos cargada
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Carga un archivo Excel o CSV para calcular estadísticos descriptivos, comparativos entre cortes y proyecciones.
        </p>
        <button
          type="button"
          onClick={openUploadModal}
          className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Cargar Base de Datos
        </button>
      </div>
    );
  }

  const activeGranularity = granularity ?? stats.defaultGranularity;
  const activeSeries = stats.series[activeGranularity];

  // Serie temporal + proyección + banda al 95 %
  const periods = activeSeries.points.map((p) =>
    p.isProjected ? `${p.period} (Proy.)` : p.period,
  );
  const observedData = activeSeries.points.map((p) => p.observed);
  const ma3Data = activeSeries.points.map((p) =>
    p.ma3 !== null ? Number(p.ma3.toFixed(2)) : null,
  );

  // Conectar el último punto real con el primer proyectado para continuidad visual
  const lastObservedIdx = activeSeries.points.reduce(
    (acc, p, idx) => (!p.isProjected ? idx : acc),
    -1,
  );
  const projectedData = activeSeries.points.map((p, idx) => {
    if (p.isProjected && p.projected !== null) return Number(p.projected.toFixed(2));
    if (idx === lastObservedIdx && p.observed !== null) return p.observed;
    return null;
  });

  const ciLowBase = activeSeries.points.map((p) =>
    p.isProjected && p.ciLow !== null ? Number(p.ciLow.toFixed(2)) : null,
  );
  const ciBandHeight = activeSeries.points.map((p) =>
    p.isProjected && p.ciLow !== null && p.ciHigh !== null
      ? Number(Math.max(0, p.ciHigh - p.ciLow).toFixed(2))
      : null,
  );

  const timeSeriesOption = {
    tooltip: { trigger: 'axis' },
    legend: {
      bottom: 0,
      data: ['Atenciones Reales', 'Promedio Móvil (3)', 'Proyección OLS'],
    },
    grid: { left: 48, right: 20, top: 24, bottom: 52 },
    xAxis: {
      type: 'category',
      data: periods,
      axisLabel: { fontSize: 11, rotate: periods.length > 14 ? 30 : 0 },
    },
    yAxis: { type: 'value', name: 'Atenciones' },
    dataZoom: [{ type: 'inside' }],
    series: [
      {
        name: 'Banda 95% Inf',
        type: 'line',
        data: ciLowBase,
        lineStyle: { opacity: 0 },
        stack: 'ci95',
        symbol: 'none',
        silent: true,
        tooltip: { show: false },
      },
      {
        name: 'Banda 95%',
        type: 'line',
        data: ciBandHeight,
        lineStyle: { opacity: 0 },
        areaStyle: { color: 'rgba(245, 158, 11, 0.18)' },
        stack: 'ci95',
        symbol: 'none',
        silent: true,
        tooltip: { show: false },
      },
      {
        name: 'Atenciones Reales',
        type: 'line',
        data: observedData,
        smooth: 0.2,
        symbolSize: 6,
        itemStyle: { color: '#0f172a' },
        lineStyle: { width: 2.5, color: '#0f172a' },
      },
      {
        name: 'Promedio Móvil (3)',
        type: 'line',
        data: ma3Data,
        smooth: 0.2,
        symbol: 'none',
        itemStyle: { color: '#0284c7' },
        lineStyle: { width: 1.8, type: 'dotted', color: '#0284c7' },
      },
      {
        name: 'Proyección OLS',
        type: 'line',
        data: projectedData,
        symbol: 'diamond',
        symbolSize: 7,
        itemStyle: { color: '#d97706' },
        lineStyle: { width: 2.5, type: 'dashed', color: '#d97706' },
      },
    ],
  };

  // Top 10 Sedes (comparativo si hay corte previo)
  const topSedes = stats.sedeComparison.slice(0, 10);
  const sedeOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: {
      bottom: 0,
      data: stats.previousSnapshotId ? ['Corte Actual', 'Corte Anterior'] : ['Corte Actual'],
    },
    grid: { left: 150, right: 24, top: 16, bottom: 44 },
    xAxis: { type: 'value' },
    yAxis: {
      type: 'category',
      data: [...topSedes].reverse().map((s) => s.value),
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        name: 'Corte Actual',
        type: 'bar',
        data: [...topSedes].reverse().map((s) => s.current),
        itemStyle: { color: '#0f172a', borderRadius: [0, 4, 4, 0] },
      },
      ...(stats.previousSnapshotId
        ? [
            {
              name: 'Corte Anterior',
              type: 'bar',
              data: [...topSedes].reverse().map((s) => s.previous),
              itemStyle: { color: '#94a3b8', borderRadius: [0, 4, 4, 0] },
            },
          ]
        : []),
    ],
  };

  // Histograma de recurrencia
  const recKeys = ['1', '2', '3', '4', '5+'] as const;
  const recurrenceOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 52, right: 20, top: 20, bottom: 32 },
    xAxis: {
      type: 'category',
      data: recKeys.map((k) => `${k} atención${k === '1' ? '' : 'es'}`),
    },
    yAxis: { type: 'value', name: 'Usuarios' },
    series: [
      {
        name: 'Usuarios únicos',
        type: 'bar',
        data: recKeys.map((k) => stats.recurrenceHistogram[k]),
        itemStyle: { color: '#0d9488', borderRadius: [6, 6, 0, 0] },
        label: { show: true, position: 'top', fontSize: 11 },
      },
    ],
  };

  // Mapa de calor Día x Hora
  const hours = Array.from({ length: 13 }, (_, idx) => idx + 6); // 06:00 .. 18:00
  const heatData = stats.heatmap.cells
    .filter((c) => c.hour >= 6 && c.hour <= 18)
    .map((c) => [c.hour - 6, c.weekday, c.count]);
  const maxHeat = heatData.reduce((m, [, , v]) => Math.max(m, v), 1);

  const heatmapOption = {
    tooltip: {
      position: 'top',
      formatter: (p: { value: [number, number, number] }) =>
        `${WEEKDAY_LABELS[p.value[1]]} ${String(p.value[0] + 6).padStart(2, '0')}:00 — <strong>${p.value[2].toLocaleString('es-CO')}</strong> atenciones`,
    },
    grid: { left: 48, right: 20, top: 16, bottom: 44 },
    xAxis: {
      type: 'category',
      data: hours.map((h) => `${String(h).padStart(2, '0')}h`),
      splitArea: { show: true },
    },
    yAxis: {
      type: 'category',
      data: WEEKDAY_LABELS,
      splitArea: { show: true },
    },
    visualMap: {
      min: 0,
      max: maxHeat,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      inRange: { color: ['#f1f5f9', '#38bdf8', '#0f172a'] },
    },
    series: [
      {
        name: 'Atenciones',
        type: 'heatmap',
        data: heatData,
        emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.35)' } },
      },
    ],
  };

  const activeFreqTable: FrequencyTable = stats.frequencies[freqTab];

  return (
    <div className="space-y-6">
      {/* Rango temporal */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
        <span>
          Periodo cubierto: <strong>{stats.dateMin ?? '—'}</strong> a{' '}
          <strong>{stats.dateMax ?? '—'}</strong>
        </span>
        <span>
          Turnos totales: <strong>{stats.kpis.turnosCount.current.toLocaleString('es-CO')}</strong> ·
          No atendidos:{' '}
          <strong className="text-amber-700">
            {stats.kpis.turnosNoAtendidos.current.toLocaleString('es-CO')}
          </strong>
        </span>
      </div>

      {/* KPIs ejecutivos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Atenciones únicas (N)" metric={stats.kpis.attentionsN} />
        <KpiCard label="Usuarios únicos (U)" metric={stats.kpis.uniqueUsersU} />
        <KpiCard
          label="Recurrencia (N / U)"
          metric={stats.kpis.recurrenceRate}
          formatter={(v) => v.toFixed(3)}
          subtitle="atenc./usuario"
        />
        <KpiCard
          label="Tiempo promedio atención"
          metric={stats.kpis.avgAtencionSeg}
          formatter={(v) => formatDurationSeconds(v)}
          subtitle={`Sala: ${formatDurationSeconds(stats.kpis.avgSalaSeg.current)}`}
        />
      </div>

      {/* Gráficos principales */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <ChartCard
            title="Evolución Temporal y Proyección Estadística (OLS + Banda 95%)"
            subtitle={
              activeSeries.regression
                ? `Pendiente: ${activeSeries.regression.b.toFixed(2)} atenc./periodo · R² = ${
                    activeSeries.regression.r2 !== null
                      ? activeSeries.regression.r2.toFixed(3)
                      : 'N/A'
                  } · Diferencia claramente datos reales (sólido) de proyectados (discontinuo).`
                : undefined
            }
            fileName="evolucion-y-proyeccion"
            option={timeSeriesOption}
            height={360}
            extraControls={
              <div className="mr-2 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGranularity(g)}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      activeGranularity === g
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {g === 'daily' ? 'Diaria' : g === 'weekly' ? 'Semanal' : 'Mensual'}
                  </button>
                ))}
              </div>
            }
          />
        </div>

        <ChartCard
          title="Top 10 Sedes por Atenciones"
          subtitle={
            stats.previousSnapshotId
              ? 'Comparativo entre corte actual y corte anterior'
              : 'Distribución del corte activo'
          }
          fileName="top-sedes"
          option={sedeOption}
        />

        <ChartCard
          title="Histograma de Recurrencia por Usuario"
          subtitle={`Total usuarios únicos atendidos: ${stats.kpis.uniqueUsersU.current.toLocaleString('es-CO')}`}
          fileName="recurrencia-usuarios"
          option={recurrenceOption}
        />

        <div className="lg:col-span-2">
          <ChartCard
            title="Mapa de Calor Operativo (Día de la semana × Hora)"
            subtitle="Intensidad horaria según Fecha Inicio de Atención"
            fileName="heatmap-horario"
            option={heatmapOption}
            height={300}
          />
        </div>
      </div>

      {/* Tabla de estadísticos descriptivos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">
          Estadísticos Descriptivos (Cuartiles Tipo 7 · Desviación Muestral n−1 · Outliers 1.5·IQR)
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-2 pr-3">Variable</th>
                <th className="px-2 py-2 text-right">n</th>
                <th className="px-2 py-2 text-right">Media</th>
                <th className="px-2 py-2 text-right">Mediana</th>
                <th className="px-2 py-2 text-right">Moda</th>
                <th className="px-2 py-2 text-right">Desv. Est (s)</th>
                <th className="px-2 py-2 text-right">Q1</th>
                <th className="px-2 py-2 text-right">Q3</th>
                <th className="px-2 py-2 text-right">IQR</th>
                <th className="px-2 py-2 text-right">Mín</th>
                <th className="px-2 py-2 text-right">Máx</th>
                <th className="pl-2 py-2 text-right">Atípicos</th>
              </tr>
            </thead>
            <tbody>
              <DescriptiveRow label="Atenciones por usuario" summary={stats.attentionsPerUser} />
              <DescriptiveRow label="Tiempo en sala" summary={stats.durationSalaSeg} isDuration />
              <DescriptiveRow
                label="Tiempo de atención"
                summary={stats.durationAtencionSeg}
                isDuration
              />
              <DescriptiveRow
                label="Tiempo de servicio"
                summary={stats.durationServicioSeg}
                isDuration
              />
            </tbody>
          </table>
        </div>
      </div>

      {/* Tablas de frecuencias */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tablas de Frecuencias</h3>
            <p className="text-xs text-slate-500">
              Total n = {activeFreqTable.n.toLocaleString('es-CO')} · Suma hᵢ% ={' '}
              {activeFreqTable.sumH.toFixed(2)}%
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                ['sede', 'Sede'],
                ['servicio', 'Servicio'],
                ['categoria', 'Categoría'],
                ['tipoDoc', 'Tipo Doc'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFreqTab(key)}
                className={`rounded-md px-3 py-1 font-medium ${
                  freqTab === key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-2 pr-3">Valor</th>
                <th className="px-2 py-2 text-right">fᵢ</th>
                <th className="px-2 py-2 text-right">hᵢ %</th>
                <th className="px-2 py-2 text-right">Fᵢ</th>
                <th className="pl-2 py-2 text-right">Hᵢ %</th>
              </tr>
            </thead>
            <tbody>
              {activeFreqTable.rows.map((row) => (
                <tr key={row.value} className="border-t border-slate-100 text-slate-700">
                  <td className="py-2 pr-3 font-medium text-slate-900">{row.value}</td>
                  <td className="px-2 py-2 text-right">{row.f.toLocaleString('es-CO')}</td>
                  <td className="px-2 py-2 text-right">{row.h.toFixed(2)}%</td>
                  <td className="px-2 py-2 text-right">{row.F.toLocaleString('es-CO')}</td>
                  <td className="pl-2 py-2 text-right">{row.H.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
