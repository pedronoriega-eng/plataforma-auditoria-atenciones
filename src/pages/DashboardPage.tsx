export function DashboardPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Dashboard Estadístico y Proyección
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Indicadores comparativos entre cortes, estadísticos descriptivos, frecuencias por sede o servicio y proyección estadística de tendencia.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        Carga una base de datos cuando el motor esté activo en la Etapa 4 para visualizar KPIs y gráficos interactivos.
      </div>
    </section>
  );
}
