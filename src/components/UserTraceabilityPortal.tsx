import ReactECharts from 'echarts-for-react';
import { useState, type FormEvent } from 'react';
import { useData } from '../context/DataContext';
import { DOCUMENT_TYPES, type PersonTraceability } from '../types';
import { formatDateTime, formatDurationSeconds, maskPersonalName } from '../utils/formatters';

export function UserTraceabilityPortal() {
  const { activeRecords, searchPerson, privacyMode, openUploadModal } = useData();
  const [query, setQuery] = useState('');
  const [tipoDoc, setTipoDoc] = useState('ALL');
  const [results, setResults] = useState<PersonTraceability[] | null>(null);

  if (activeRecords.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          Sin registros indexados para consulta
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Carga una base de datos primero para consultar atenciones e historial por documento de identidad.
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setResults(searchPerson(query, tipoDoc));
  };

  const handleExportPersonJson = (person: PersonTraceability) => {
    const safeSummary = {
      personKey: person.personKey,
      tipoDoc: person.tipoDoc,
      nroDoc: person.nroDocOriginal,
      ciudadano: maskPersonalName(person.ciudadano, privacyMode),
      totalAttentions: person.totalAttentions,
      totalServices: person.totalServices,
      totalTurnosNoAtendidos: person.totalTurnosNoAtendidos,
      byService: person.byService,
      timeline: person.timeline.map((r) => ({
        fecha: formatDateTime(r.inicioAtencion ?? r.fechaSolicitud),
        sede: r.sede,
        categoria: r.categoria,
        servicio: r.servicio ?? 'Sin servicio (no atendido)',
        idTurno: r.idTurno,
        idAtencion: r.idAtencion,
        tiempoAtencion: formatDurationSeconds(r.tiempoAtencionSeg),
      })),
    };
    const blob = new Blob([JSON.stringify(safeSummary, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trazabilidad-${person.tipoDoc}-${person.nroDocNorm}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="min-w-[140px]">
          <label htmlFor="doc-type" className="block text-xs font-semibold text-slate-700">
            Tipo de Documento
          </label>
          <select
            id="doc-type"
            value={tipoDoc}
            onChange={(e) => setTipoDoc(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">Todos</option>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[240px] flex-1">
          <label htmlFor="doc-number" className="block text-xs font-semibold text-slate-700">
            Número de Documento de Identidad
          </label>
          <input
            id="doc-number"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ej. 80850521 o 80.850.521 (se normaliza automáticamente)"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Consultar Trazabilidad
        </button>
      </form>

      {results !== null && results.length === 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          No se encontraron registros para el documento ingresado en el corte activo.
        </div>
      )}

      {results &&
        results.map((person) => {
          const chartOption = {
            tooltip: { trigger: 'axis' },
            grid: { left: 48, right: 20, top: 20, bottom: 32 },
            xAxis: { type: 'category', data: person.byPeriod.map((p) => p.period) },
            yAxis: { type: 'value', minInterval: 1 },
            series: [
              {
                name: 'Registros',
                type: 'bar',
                data: person.byPeriod.map((p) => p.count),
                itemStyle: { color: '#0f172a', borderRadius: [4, 4, 0, 0] },
              },
            ],
          };

          return (
            <div
              key={person.personKey}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {person.tipoDoc} · {person.nroDocOriginal}
                  </span>
                  <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                    {maskPersonalName(person.ciudadano, privacyMode) || 'Ciudadano sin nombre'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Primera atención: {formatDateTime(person.firstDate)} · Última:{' '}
                    {formatDateTime(person.lastDate)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Imprimir / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPersonJson(person)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Exportar JSON
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="text-xs text-slate-500">Atenciones únicas</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {person.totalAttentions}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="text-xs text-slate-500">Servicios atendidos</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {person.totalServices}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="text-xs text-slate-500">Turnos no atendidos</div>
                  <div className="mt-1 text-2xl font-bold text-amber-700">
                    {person.totalTurnosNoAtendidos}
                  </div>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase text-slate-600">
                    Desglose por Servicio
                  </h4>
                  <div className="space-y-1.5">
                    {person.byService.map((s) => (
                      <div
                        key={s.servicio}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-slate-800">{s.servicio}</span>
                        <span className="font-bold text-slate-900">{s.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase text-slate-600">
                    Frecuencia por Periodo
                  </h4>
                  <ReactECharts
                    option={chartOption}
                    style={{ height: 180, width: '100%' }}
                    opts={{ renderer: 'svg' }}
                  />
                </div>
              </div>

              <div>
                <h4 className="mb-3 text-xs font-bold uppercase text-slate-600">
                  Línea de Tiempo Cronológica ({person.timeline.length} registros)
                </h4>
                <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
                  {person.timeline.map((rec) => (
                    <li key={rec.dedupKey} className="relative rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                      <span className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 border-white bg-slate-900" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {rec.servicio ?? 'Turno sin atención registrada'} · {rec.categoria}
                        </span>
                        <span className="text-slate-500">
                          {formatDateTime(rec.inicioAtencion ?? rec.fechaSolicitud)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                        <span>Sede: {rec.sede}</span>
                        <span>Turno: {rec.numeroTurno || rec.idTurno}</span>
                        <span>
                          ID Atención: {rec.idAtencion ?? 'No atendido'}
                        </span>
                        <span>
                          Duración atención: {formatDurationSeconds(rec.tiempoAtencionSeg)}
                        </span>
                        {rec.asesor && (
                          <span>Asesor: {maskPersonalName(rec.asesor, privacyMode)}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          );
        })}
    </div>
  );
}
