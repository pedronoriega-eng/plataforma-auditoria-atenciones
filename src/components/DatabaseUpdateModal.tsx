import { useState, type ChangeEvent } from 'react';
import { useData } from '../context/DataContext';
import type {
  ColumnMapping,
  LoadMode,
  OfficialColumn,
  SchemaValidationResult,
} from '../types';
import { downloadOfficialTemplate } from '../utils/schemaValidator';

export function DatabaseUpdateModal() {
  const {
    isUploadModalOpen,
    closeUploadModal,
    inspectDatabaseFile,
    applyDatabaseFile,
    activeRecords,
    isProcessing,
    progress,
  } = useData();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<LoadMode>(activeRecords.length > 0 ? 'merge' : 'replace');
  const [validation, setValidation] = useState<SchemaValidationResult | null>(null);
  const [rowsEstimate, setRowsEstimate] = useState<number>(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [rememberAliases, setRememberAliases] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  if (!isUploadModalOpen) return null;

  const resetState = () => {
    setSelectedFile(null);
    setValidation(null);
    setRowsEstimate(0);
    setMapping({});
    setLocalError(null);
  };

  const handleClose = () => {
    if (isProcessing || isInspecting) return;
    resetState();
    closeUploadModal();
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setLocalError(null);
    setIsInspecting(true);
    try {
      const result = await inspectDatabaseFile(file);
      setValidation(result.validation);
      setRowsEstimate(result.totalRowsEstimate);
      setMapping(result.validation.mapping);
    } catch (err) {
      setValidation(null);
      setLocalError(err instanceof Error ? err.message : 'No se pudo inspeccionar el archivo.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleRemap = (col: OfficialColumn, header: string) => {
    setMapping((prev) => {
      const next = { ...prev };
      if (!header) {
        delete next[col];
      } else {
        next[col] = header;
      }
      return next;
    });
  };

  const missingCriticalAfterEdit = validation
    ? validation.diagnostics
        .filter((d) => d.critical && !mapping[d.column])
        .map((d) => d.column)
    : [];

  const canConfirm =
    Boolean(selectedFile) &&
    Boolean(validation) &&
    validation?.status !== 'blocked' &&
    missingCriticalAfterEdit.length === 0 &&
    !isProcessing &&
    !isInspecting;

  const handleConfirm = async () => {
    if (!selectedFile || !validation) return;
    setLocalError(null);
    try {
      const aliasesToSave: Record<string, OfficialColumn> = {};
      if (rememberAliases) {
        for (const diag of validation.diagnostics) {
          const chosen = mapping[diag.column];
          if (chosen && chosen !== diag.column) {
            aliasesToSave[chosen] = diag.column;
          }
        }
      }
      await applyDatabaseFile({
        file: selectedFile,
        mode,
        mapping,
        rememberAliases: aliasesToSave,
      });
      resetState();
      closeUploadModal();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Error al procesar la base de datos.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Cargar / Actualizar Base de Datos
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Soporta archivos .xlsx, .xls y .csv. Validación automática de contrato de 22 columnas.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isProcessing || isInspecting}
            className="rounded-lg px-2.5 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 disabled:opacity-50"
          >
            Cerrar
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Selector de archivo + Plantilla oficial */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <label
                htmlFor="db-file-input"
                className="block text-sm font-semibold text-slate-800"
              >
                1. Selecciona el archivo Excel o CSV
              </label>
              <input
                id="db-file-input"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                disabled={isProcessing || isInspecting}
                className="block text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
              />
            </div>

            <button
              type="button"
              onClick={downloadOfficialTemplate}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Descargar Plantilla Excel (Estructura Oficial)
            </button>
          </div>

          {/* Modo operativo */}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">2. Modo de actualización</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  mode === 'replace'
                    ? 'border-slate-900 bg-slate-900/5'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Modo 1 — Reemplazar Corte Actual
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Sustituye la base activa y conserva el corte anterior para calcular variaciones (Δ%).
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('merge')}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  mode === 'merge'
                    ? 'border-slate-900 bg-slate-900/5'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Modo 2 — Fusión Incremental + Deduplicar
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Agrega registros nuevos al histórico actual y omite atenciones ya registradas.
                </p>
              </button>
            </div>
          </div>

          {/* Diagnóstico del Schema Validator */}
          {isInspecting && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900">
              Inspeccionando encabezados y tipos de datos en Web Worker...
            </div>
          )}

          {validation && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      validation.status === 'compatible' && missingCriticalAfterEdit.length === 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : validation.status === 'blocked'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {validation.status === 'compatible' && missingCriticalAfterEdit.length === 0
                      ? 'Estructura 100% compatible'
                      : validation.status === 'blocked'
                        ? 'Estructura incompatible (bloqueado)'
                        : 'Requiere confirmación de remapeo'}
                  </span>
                  <span className="text-xs text-slate-500">
                    Hoja: <strong>{validation.sheetName}</strong> · ~
                    {rowsEstimate.toLocaleString('es-CO')} filas
                  </span>
                </div>
              </div>

              {validation.blockingErrors.map((err, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {err}
                </div>
              ))}

              {validation.warnings.map((warn, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  {warn}
                </div>
              ))}

              {(validation.status === 'needs_remap' || missingCriticalAfterEdit.length > 0) && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-800">
                      Asistente de remapeo de columnas
                    </p>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={rememberAliases}
                        onChange={(e) => setRememberAliases(e.target.checked)}
                      />
                      Recordar alias para futuras cargas
                    </label>
                  </div>
                  <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {validation.diagnostics
                      .filter((d) => d.critical || d.confidence !== 'exact')
                      .map((diag) => (
                        <div
                          key={diag.column}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate font-medium text-slate-700" title={diag.column}>
                            {diag.column}
                            {diag.critical ? ' *' : ''}
                          </span>
                          <select
                            value={mapping[diag.column] ?? ''}
                            onChange={(e) => handleRemap(diag.column, e.target.value)}
                            className="max-w-[160px] rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">-- Sin asignar --</option>
                            {validation.fileHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {localError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {localError}
            </div>
          )}

          {isProcessing && progress && (
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex justify-between text-xs font-medium text-slate-700">
                <span>{progress.message}</span>
                <span>{progress.percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-slate-900 transition-all"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isProcessing || isInspecting}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!canConfirm}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isProcessing ? 'Procesando...' : 'Confirmar y Recalcular Estadísticos'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
