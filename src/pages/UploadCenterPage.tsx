import { useState, type ChangeEvent } from 'react';
import { useData } from '../context/DataContext';
import type { AuditIssueCategory } from '../types';
import { formatDateTime } from '../utils/formatters';
import { downloadOfficialTemplate } from '../utils/schemaValidator';

export function UploadCenterPage() {
  const {
    openUploadModal,
    snapshots,
    latestAudit,
    activeRecords,
    exportEncryptedBackup,
    importEncryptedBackup,
    clearLocalDatabase,
    isHydrating,
  } = useData();

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AuditIssueCategory>('ALL');
  const [backupPassword, setBackupPassword] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);

  const filteredIssues = latestAudit
    ? latestAudit.issues.filter(
        (iss) => categoryFilter === 'ALL' || iss.category === categoryFilter,
      )
    : [];

  const handleExportBackup = async () => {
    setBackupErr(null);
    setBackupMsg(null);
    try {
      await exportEncryptedBackup(backupPassword);
      setBackupMsg('Respaldo cifrado AES-GCM-256 descargado correctamente.');
    } catch (err) {
      setBackupErr(err instanceof Error ? err.message : 'Error generando respaldo.');
    }
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupErr(null);
    setBackupMsg(null);
    try {
      await importEncryptedBackup(file, backupPassword);
      setBackupMsg('Respaldo cifrado restaurado en IndexedDB.');
    } catch (err) {
      setBackupErr(err instanceof Error ? err.message : 'No se pudo restaurar el respaldo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleClear = async () => {
    if (!window.confirm('¿Deseas eliminar todos los cortes y datos almacenados en este navegador?')) {
      return;
    }
    await clearLocalDatabase();
    setBackupMsg('Base local eliminada.');
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Centro de Cargas, Validación y Auditoría
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Carga cortes nuevos en modo Reemplazo o Fusión Incremental, descarga la plantilla oficial y audita la calidad fila por fila.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadOfficialTemplate}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Descargar Plantilla Excel (Estructura Oficial)
          </button>
          <button
            type="button"
            onClick={openUploadModal}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Cargar / Actualizar Base de Datos
          </button>
        </div>
      </div>

      {isHydrating && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          Recuperando cortes almacenados en IndexedDB local...
        </div>
      )}

      {/* Reporte de calidad de datos */}
      {latestAudit ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">Score de Calidad</div>
              <div className="mt-1 text-3xl font-bold text-emerald-700">
                {latestAudit.qualityScore.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {latestAudit.validRows.toLocaleString('es-CO')} válidas de{' '}
                {latestAudit.rowsRead.toLocaleString('es-CO')}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">Completitud (35%)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {latestAudit.subScores.completeness.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">Sin duplicados (25%)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {latestAudit.subScores.deduplication.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Int: {latestAudit.internalDuplicates} · Cruz: {latestAudit.crossCutDuplicates}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">Documentos válidos (20%)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {latestAudit.subScores.documentValidity.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-amber-700">
                Inválidos: {latestAudit.invalidDocuments}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">Cronología (20%)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {latestAudit.subScores.chronology.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Errores: {latestAudit.chronologyErrors}
              </div>
            </div>
          </div>

          {/* Tabla de novedades filtrable */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Novedades de Auditoría ({filteredIssues.length.toLocaleString('es-CO')})
                </h2>
                {latestAudit.issuesTruncated && (
                  <p className="text-[11px] text-slate-500">
                    Se muestran las primeras 2.000 novedades registradas del corte.
                  </p>
                )}
              </div>
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'ALL' | AuditIssueCategory)
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">Todas las categorías</option>
                <option value="invalid_document">Documento inválido</option>
                <option value="duplicate_internal">Duplicado interno</option>
                <option value="duplicate_cross_cut">Duplicado entre cortes</option>
                <option value="chronology_error">Inconsistencia cronológica</option>
                <option value="invalid_date">Fecha inválida</option>
              </select>
            </div>

            <div className="mt-3 max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-2 pr-3">Fila</th>
                    <th className="px-2 py-2">Categoría</th>
                    <th className="px-2 py-2">Columna</th>
                    <th className="px-2 py-2">Valor original</th>
                    <th className="pl-2 py-2">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredIssues.slice(0, 200).map((issue) => (
                    <tr key={issue.id} className="border-t border-slate-100 text-slate-700">
                      <td className="py-2 pr-3 font-mono">{issue.row}</td>
                      <td className="px-2 py-2 font-medium">{issue.category}</td>
                      <td className="px-2 py-2">{issue.column}</td>
                      <td className="px-2 py-2 font-mono text-[11px]">{issue.rawValue || '—'}</td>
                      <td className="pl-2 py-2">{issue.message}</td>
                    </tr>
                  ))}
                  {filteredIssues.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Sin novedades para el filtro seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">
            No hay cortes cargados en este navegador. Usa el botón{' '}
            <strong>Cargar / Actualizar Base de Datos</strong> para auditar tu primer archivo Excel.
          </p>
        </div>
      )}

      {/* Historial de Cortes */}
      {snapshots.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Historial de Cortes (`Dataset Snapshots`) — {activeRecords.length.toLocaleString('es-CO')} filas activas
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                  <th className="py-2 pr-3">Fecha carga</th>
                  <th className="px-2 py-2">Archivo</th>
                  <th className="px-2 py-2">Modo</th>
                  <th className="px-2 py-2 text-right">Leídas</th>
                  <th className="px-2 py-2 text-right">Agregadas</th>
                  <th className="px-2 py-2 text-right">Duplicadas</th>
                  <th className="pl-2 py-2 text-right">Calidad</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100 text-slate-700">
                    <td className="py-2 pr-3">{formatDateTime(s.loadedAt)}</td>
                    <td className="px-2 py-2 font-medium text-slate-900">{s.fileName}</td>
                    <td className="px-2 py-2">
                      {s.mode === 'replace' ? 'Reemplazo' : 'Fusión Incremental'}
                    </td>
                    <td className="px-2 py-2 text-right">{s.rowsRead.toLocaleString('es-CO')}</td>
                    <td className="px-2 py-2 text-right">{s.rowsAdded.toLocaleString('es-CO')}</td>
                    <td className="px-2 py-2 text-right">
                      {s.rowsDuplicated.toLocaleString('es-CO')}
                    </td>
                    <td className="pl-2 py-2 text-right font-semibold text-emerald-700">
                      {s.qualityScore.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Respaldo local cifrado y limpieza */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900">
          Privacidad Local y Respaldo Cifrado (AES-GCM-256)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Exporta o restaura tus cortes localmente con contraseña (PBKDF2 250.000 iteraciones) o limpia IndexedDB en cualquier momento.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            placeholder="Contraseña (mín. 6 caracteres)"
            className="w-60 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={activeRecords.length === 0}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Exportar Respaldo Cifrado
          </button>
          <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Restaurar Respaldo
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={handleClear}
            disabled={activeRecords.length === 0 && snapshots.length === 0}
            className="ml-auto rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            Limpiar Base Local
          </button>
        </div>

        {backupMsg && <p className="mt-2 text-xs text-emerald-700">{backupMsg}</p>}
        {backupErr && <p className="mt-2 text-xs text-rose-700">{backupErr}</p>}
      </div>
    </section>
  );
}
