import type {
  AttentionRecord,
  AuditReport,
  ColumnMapping,
  LoadMode,
  OfficialColumn,
  SchemaValidationResult,
  SnapshotMeta,
  StatsResult,
  WorkerProgressStage,
  WorkerRequest,
  WorkerResponse,
} from '../types';

export interface ProgressInfo {
  stage: WorkerProgressStage;
  percent: number;
  message: string;
}

class DataWorkerClient {
  private worker: Worker | null = null;
  private counter = 0;

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../workers/dataWorker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return this.worker;
  }

  private nextId(): string {
    this.counter += 1;
    return `req-${Date.now()}-${this.counter}`;
  }

  private run<T extends WorkerResponse['type']>(
    request: WorkerRequest,
    expectedType: T,
    onProgress?: (info: ProgressInfo) => void,
    transferables: Transferable[] = [],
  ): Promise<Extract<WorkerResponse, { type: T }>> {
    const worker = this.getWorker();
    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.requestId !== request.requestId) return;
        if (msg.type === 'PROGRESS') {
          onProgress?.({ stage: msg.stage, percent: msg.percent, message: msg.message });
          return;
        }
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errorHandler);
        if (msg.type === 'ERROR') {
          reject(new Error(msg.message));
          return;
        }
        if (msg.type === expectedType) {
          resolve(msg as Extract<WorkerResponse, { type: T }>);
        }
      };

      const errorHandler = (err: ErrorEvent) => {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errorHandler);
        reject(new Error(err.message || 'Fallo de ejecución en el Web Worker.'));
      };

      worker.addEventListener('message', handler);
      worker.addEventListener('error', errorHandler);
      worker.postMessage(request, transferables);
    });
  }

  async inspectFile(
    buffer: ArrayBuffer,
    fileName: string,
    customAliases?: Record<string, OfficialColumn>,
    onProgress?: (info: ProgressInfo) => void,
  ): Promise<{ validation: SchemaValidationResult; totalRowsEstimate: number }> {
    const res = await this.run(
      {
        type: 'INSPECT_FILE',
        requestId: this.nextId(),
        buffer,
        fileName,
        customAliases,
      },
      'INSPECT_RESULT',
      onProgress,
      [buffer],
    );
    return { validation: res.validation, totalRowsEstimate: res.totalRowsEstimate };
  }

  async processFile(
    buffer: ArrayBuffer,
    fileName: string,
    mode: LoadMode,
    mapping: ColumnMapping,
    existingDedupKeys: string[],
    snapshotId: string,
    onProgress?: (info: ProgressInfo) => void,
  ): Promise<{ records: AttentionRecord[]; audit: AuditReport; snapshotMeta: SnapshotMeta }> {
    const res = await this.run(
      {
        type: 'PROCESS_FILE',
        requestId: this.nextId(),
        buffer,
        fileName,
        mode,
        mapping,
        existingDedupKeys,
        snapshotId,
      },
      'PROCESS_RESULT',
      onProgress,
      [buffer],
    );
    return { records: res.records, audit: res.audit, snapshotMeta: res.snapshotMeta };
  }

  async computeStats(
    records: AttentionRecord[],
    previousRecords: AttentionRecord[] | null,
    snapshotId: string,
    previousSnapshotId: string | null,
    onProgress?: (info: ProgressInfo) => void,
  ): Promise<StatsResult> {
    const res = await this.run(
      {
        type: 'COMPUTE_STATS',
        requestId: this.nextId(),
        records,
        previousRecords,
        snapshotId,
        previousSnapshotId,
      },
      'STATS_RESULT',
      onProgress,
    );
    return res.stats;
  }
}

export const workerClient = new DataWorkerClient();
