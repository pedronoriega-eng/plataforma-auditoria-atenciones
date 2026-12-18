import { AnalyticsDashboard } from '../components/AnalyticsDashboard';

export function DashboardPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Dashboard Estadístico y Proyección
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Indicadores comparativos entre cortes, estadísticos descriptivos, frecuencias y proyección estadística de tendencia.
        </p>
      </div>
      <AnalyticsDashboard />
    </section>
  );
}
