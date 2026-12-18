import type { WorkerRequest, WorkerResponse } from '../types';
import { auditAndNormalizeRows } from '../utils/dataAuditor';
import { computeStats } from '../utils/descriptiveStats';
import { extractAllWorkbookRows, extractWorkbookPreview } from '../utils/excelParser';
import { validateSchema } from '../utils/schemaValidator';

function post(msg: WorkerResponse) {
  self.postMessage(msg);
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'INSPECT_FILE') {
      post({
        type: 'PROGRESS',
        requestId: req.requestId,
        stage: 'reading',
        percent: 25,
        message: 'Leyendo encabezados y muestra del archivo...',
      });
      const preview = extractWorkbookPreview(req.buffer);

      post({
        type: 'PROGRESS',
        requestId: req.requestId,
        stage: 'validating',
        percent: 75,
        message: 'Validando contrato de 22 columnas...',
      });
      const validation = validateSchema(
        preview.sheetName,
        preview.headers,
        preview.sampleRows,
        req.customAliases ?? {},
      );

      post({
        type: 'INSPECT_RESULT',
        requestId: req.requestId,
        validation,
        totalRowsEstimate: preview.totalRowsEstimate,
      });
      return;
    }

    if (req.type === 'PROCESS_FILE') {
      post({
        type: 'PROGRESS',
        requestId: req.requestId,
        stage: 'reading',
        percent: 20,
        message: 'Extrayendo todas las filas del libro Excel...',
      });
      const rawRows = extractAllWorkbookRows(req.buffer);

      post({
        type: 'PROGRESS',
        requestId: req.requestId,
        stage: 'auditing',
        percent: 65,
        message: `Auditando ${rawRows.length.toLocaleString('es-CO')} registros...`,
      });
      const existingSet = new Set<string>(req.existingDedupKeys);
      const result = auditAndNormalizeRows(
        rawRows,
        req.mapping,
        req.snapshotId,
        req.fileName,
        req.mode,
        existingSet,
      );

      post({
        type: 'PROCESS_RESULT',
        requestId: req.requestId,
        records: result.records,
        audit: result.audit,
        snapshotMeta: result.snapshotMeta,
      });
      return;
    }

    if (req.type === 'COMPUTE_STATS') {
      post({
        type: 'PROGRESS',
        requestId: req.requestId,
        stage: 'stats',
        percent: 50,
        message: 'Calculando estadísticos descriptivos y proyección...',
      });
      const stats = computeStats(
        req.records,
        req.previousRecords,
        req.snapshotId,
        req.previousSnapshotId,
      );
      post({
        type: 'STATS_RESULT',
        requestId: req.requestId,
        stats,
      });
    }
  } catch (err) {
    post({
      type: 'ERROR',
      requestId: req.requestId,
      message: err instanceof Error ? err.message : 'Error inesperado en el Web Worker.',
    });
  }
};
