import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AttentionRecord,
  AuditReport,
  ColumnMapping,
  EncryptedBackupEnvelope,
  LoadMode,
  OfficialColumn,
  PersonTraceability,
  SnapshotMeta,
  StatsResult,
} from '../types';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  type PlainBackupPayload,
} from '../utils/cryptoBackup';
import {
  clearAllLocalData,
  loadPersistedState,
  saveCustomAliases,
  saveSnapshotTransition,
} from '../utils/datasetManager';
import { buildPersonIndex, queryPersonTraceability } from '../utils/descriptiveStats';
import { normalizeHeader } from '../utils/formatters';
import { workerClient, type ProgressInfo } from '../utils/workerClient';

interface DataContextValue {
  isHydrating: boolean;
  isProcessing: boolean;
  progress: ProgressInfo | null;
  error: string | null;
  activeRecords: AttentionRecord[];
  activeSnapshotId: string | null;
  previousRecords: AttentionRecord[] | null;
  previousSnapshotId: string | null;
  snapshots: SnapshotMeta[];
  auditLogs: AuditReport[];
  latestAudit: AuditReport | null;
  stats: StatsResult | null;
  customAliases: Record<string, OfficialColumn>;
  privacyMode: boolean;
  setPrivacyMode: (value: boolean) => void;
  isUploadModalOpen: boolean;
  openUploadModal: () => void;
  closeUploadModal: () => void;
  inspectDatabaseFile: (file: File) => ReturnType<typeof workerClient.inspectFile>;
  applyDatabaseFile: (params: {
    file: File;
    mode: LoadMode;
    mapping: ColumnMapping;
    rememberAliases?: Record<string, OfficialColumn>;
  }) => Promise<AuditReport>;
  searchPerson: (rawDocument: string, tipoDocFilter?: string) => PersonTraceability[];
  exportEncryptedBackup: (password: string) => Promise<void>;
  importEncryptedBackup: (file: File, password: string) => Promise<void>;
  clearLocalDatabase: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [isHydrating, setIsHydrating] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ProgressInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeRecords, setActiveRecords] = useState<AttentionRecord[]>([]);
  const [activeSnapshotId, setActiveSnapshotId] = useState<string | null>(null);
  const [previousRecords, setPreviousRecords] = useState<AttentionRecord[] | null>(null);
  const [previousSnapshotId, setPreviousSnapshotId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditReport[]>([]);
  const [stats, setStats] = useState<StatsResult | null>(null);
  const [customAliases, setCustomAliases] = useState<Record<string, OfficialColumn>>({});
  const [privacyMode, setPrivacyMode] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  const recomputeStats = useCallback(
    async (
      records: AttentionRecord[],
      prevRecs: AttentionRecord[] | null,
      snapId: string | null,
      prevSnapId: string | null,
    ) => {
      if (!snapId || records.length === 0) {
        setStats(null);
        return;
      }
      const computed = await workerClient.computeStats(
        records,
        prevRecs,
        snapId,
        prevSnapId,
        setProgress,
      );
      setStats(computed);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const persisted = await loadPersistedState();
        if (cancelled) return;
        setActiveRecords(persisted.activeRecords);
        setActiveSnapshotId(persisted.activeSnapshotId);
        setPreviousRecords(persisted.previousRecords);
        setPreviousSnapshotId(persisted.previousSnapshotId);
        setSnapshots(persisted.snapshots);
        setAuditLogs(persisted.auditLogs);
        setCustomAliases(persisted.customAliases);

        if (persisted.activeRecords.length > 0 && persisted.activeSnapshotId) {
          await recomputeStats(
            persisted.activeRecords,
            persisted.previousRecords,
            persisted.activeSnapshotId,
            persisted.previousSnapshotId,
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar IndexedDB local.');
        }
      } finally {
        if (!cancelled) {
          setIsHydrating(false);
          setProgress(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [recomputeStats]);

  const personIndex = useMemo(() => buildPersonIndex(activeRecords), [activeRecords]);

  const inspectDatabaseFile = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      return workerClient.inspectFile(buffer, file.name, customAliases, setProgress);
    },
    [customAliases],
  );

  const applyDatabaseFile = useCallback(
    async (params: {
      file: File;
      mode: LoadMode;
      mapping: ColumnMapping;
      rememberAliases?: Record<string, OfficialColumn>;
    }) => {
      setIsProcessing(true);
      setError(null);
      try {
        if (params.rememberAliases && Object.keys(params.rememberAliases).length > 0) {
          const normalizedAliases: Record<string, OfficialColumn> = {};
          for (const [hdr, col] of Object.entries(params.rememberAliases)) {
            normalizedAliases[normalizeHeader(hdr)] = col;
          }
          await saveCustomAliases(normalizedAliases);
          setCustomAliases((prev) => ({ ...prev, ...normalizedAliases }));
        }

        const snapshotId = `cut-${Date.now()}`;
        const buffer = await params.file.arrayBuffer();
        const existingDedupKeys =
          params.mode === 'merge' ? activeRecords.map((r) => r.dedupKey) : [];

        const processed = await workerClient.processFile(
          buffer,
          params.file.name,
          params.mode,
          params.mapping,
          existingDedupKeys,
          snapshotId,
          setProgress,
        );

        const nextActiveRecords =
          params.mode === 'merge'
            ? [...activeRecords, ...processed.records]
            : processed.records;

        const prevToArchive = activeRecords.length > 0 ? activeRecords : null;
        const prevIdToArchive = activeRecords.length > 0 ? activeSnapshotId : null;

        await saveSnapshotTransition({
          nextActiveRecords,
          nextActiveSnapshot: processed.snapshotMeta,
          previousRecordsToArchive: prevToArchive,
          previousSnapshotIdToArchive: prevIdToArchive,
          auditReport: processed.audit,
        });

        setPreviousRecords(prevToArchive);
        setPreviousSnapshotId(prevIdToArchive);
        setActiveRecords(nextActiveRecords);
        setActiveSnapshotId(snapshotId);
        setSnapshots((prev) => [processed.snapshotMeta, ...prev]);
        setAuditLogs((prev) => [processed.audit, ...prev]);

        await recomputeStats(nextActiveRecords, prevToArchive, snapshotId, prevIdToArchive);
        return processed.audit;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error procesando el archivo.';
        setError(msg);
        throw err;
      } finally {
        setIsProcessing(false);
        setProgress(null);
      }
    },
    [activeRecords, activeSnapshotId, recomputeStats],
  );

  const searchPerson = useCallback(
    (rawDocument: string, tipoDocFilter?: string) =>
      queryPersonTraceability(personIndex, rawDocument, tipoDocFilter),
    [personIndex],
  );

  const exportEncryptedBackup = useCallback(
    async (password: string) => {
      const payload: PlainBackupPayload = {
        activeRecords,
        activeSnapshotId,
        previousRecords,
        previousSnapshotId,
        snapshots,
        auditLogs,
        customAliases,
      };
      const envelope = await encryptBackupPayload(payload, password);
      const blob = new Blob([JSON.stringify(envelope)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo-cifrado-${new Date().toISOString().slice(0, 10)}.backup.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [
      activeRecords,
      activeSnapshotId,
      previousRecords,
      previousSnapshotId,
      snapshots,
      auditLogs,
      customAliases,
    ],
  );

  const importEncryptedBackup = useCallback(
    async (file: File, password: string) => {
      setIsProcessing(true);
      setError(null);
      try {
        const text = await file.text();
        const envelope = JSON.parse(text) as EncryptedBackupEnvelope;
        const payload = await decryptBackupPayload(envelope, password);

        await clearAllLocalData();
        if (Object.keys(payload.customAliases).length > 0) {
          await saveCustomAliases(payload.customAliases);
        }
        if (payload.snapshots.length > 0 && payload.auditLogs.length > 0) {
          await saveSnapshotTransition({
            nextActiveRecords: payload.activeRecords,
            nextActiveSnapshot: payload.snapshots[0],
            previousRecordsToArchive: payload.previousRecords,
            previousSnapshotIdToArchive: payload.previousSnapshotId,
            auditReport: payload.auditLogs[0],
          });
        }

        setActiveRecords(payload.activeRecords);
        setActiveSnapshotId(payload.activeSnapshotId);
        setPreviousRecords(payload.previousRecords);
        setPreviousSnapshotId(payload.previousSnapshotId);
        setSnapshots(payload.snapshots);
        setAuditLogs(payload.auditLogs);
        setCustomAliases(payload.customAliases);

        await recomputeStats(
          payload.activeRecords,
          payload.previousRecords,
          payload.activeSnapshotId,
          payload.previousSnapshotId,
        );
      } finally {
        setIsProcessing(false);
        setProgress(null);
      }
    },
    [recomputeStats],
  );

  const clearLocalDatabase = useCallback(async () => {
    await clearAllLocalData();
    setActiveRecords([]);
    setActiveSnapshotId(null);
    setPreviousRecords(null);
    setPreviousSnapshotId(null);
    setSnapshots([]);
    setAuditLogs([]);
    setStats(null);
    setCustomAliases({});
    setError(null);
  }, []);

  const latestAudit = auditLogs[0] ?? null;

  return (
    <DataContext.Provider
      value={{
        isHydrating,
        isProcessing,
        progress,
        error,
        activeRecords,
        activeSnapshotId,
        previousRecords,
        previousSnapshotId,
        snapshots,
        auditLogs,
        latestAudit,
        stats,
        customAliases,
        privacyMode,
        setPrivacyMode,
        isUploadModalOpen,
        openUploadModal: () => setIsUploadModalOpen(true),
        closeUploadModal: () => setIsUploadModalOpen(false),
        inspectDatabaseFile,
        applyDatabaseFile,
        searchPerson,
        exportEncryptedBackup,
        importEncryptedBackup,
        clearLocalDatabase,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData debe usarse dentro de DataProvider');
  return ctx;
}
