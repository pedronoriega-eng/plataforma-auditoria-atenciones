import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DB_NAME,
  DB_VERSION,
  OFFICIAL_COLUMNS,
  type AttentionRecord,
  type AuditReport,
  type MasterSchemaEntry,
  type OfficialColumn,
  type SnapshotMeta,
} from '../types';

export interface StoredDatasetEntry {
  slot: 'active' | 'previous';
  snapshotId: string;
  records: AttentionRecord[];
  updatedAt: number;
}

interface AuditoriaDBSchema extends DBSchema {
  datasets: {
    key: 'active' | 'previous';
    value: StoredDatasetEntry;
  };
  snapshots: {
    key: string;
    value: SnapshotMeta;
  };
  auditLogs: {
    key: string;
    value: AuditReport;
  };
  masterSchema: {
    key: 'official';
    value: MasterSchemaEntry;
  };
}

let dbPromise: Promise<IDBPDatabase<AuditoriaDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<AuditoriaDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AuditoriaDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('datasets')) {
          db.createObjectStore('datasets', { keyPath: 'slot' });
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('auditLogs')) {
          db.createObjectStore('auditLogs', { keyPath: 'snapshotId' });
        }
        if (!db.objectStoreNames.contains('masterSchema')) {
          db.createObjectStore('masterSchema', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export interface PersistedWorkspaceState {
  activeRecords: AttentionRecord[];
  activeSnapshotId: string | null;
  previousRecords: AttentionRecord[] | null;
  previousSnapshotId: string | null;
  snapshots: SnapshotMeta[];
  auditLogs: AuditReport[];
  customAliases: Record<string, OfficialColumn>;
}

export async function loadPersistedState(): Promise<PersistedWorkspaceState> {
  const db = await getDb();
  const [active, previous, snapshots, auditLogs, schemaEntry] = await Promise.all([
    db.get('datasets', 'active'),
    db.get('datasets', 'previous'),
    db.getAll('snapshots'),
    db.getAll('auditLogs'),
    db.get('masterSchema', 'official'),
  ]);

  snapshots.sort((a, b) => b.loadedAt - a.loadedAt);
  auditLogs.sort((a, b) => b.createdAt - a.createdAt);

  return {
    activeRecords: active?.records ?? [],
    activeSnapshotId: active?.snapshotId ?? null,
    previousRecords: previous?.records ?? null,
    previousSnapshotId: previous?.snapshotId ?? null,
    snapshots,
    auditLogs,
    customAliases: schemaEntry?.customAliases ?? {},
  };
}

export async function saveSnapshotTransition(params: {
  nextActiveRecords: AttentionRecord[];
  nextActiveSnapshot: SnapshotMeta;
  previousRecordsToArchive: AttentionRecord[] | null;
  previousSnapshotIdToArchive: string | null;
  auditReport: AuditReport;
}): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['datasets', 'snapshots', 'auditLogs'], 'readwrite');

  if (params.previousRecordsToArchive && params.previousSnapshotIdToArchive) {
    await tx.objectStore('datasets').put({
      slot: 'previous',
      snapshotId: params.previousSnapshotIdToArchive,
      records: params.previousRecordsToArchive,
      updatedAt: Date.now(),
    });
  }

  await tx.objectStore('datasets').put({
    slot: 'active',
    snapshotId: params.nextActiveSnapshot.id,
    records: params.nextActiveRecords,
    updatedAt: Date.now(),
  });

  await tx.objectStore('snapshots').put(params.nextActiveSnapshot);
  await tx.objectStore('auditLogs').put(params.auditReport);
  await tx.done;
}

export async function saveCustomAliases(aliases: Record<string, OfficialColumn>): Promise<void> {
  const db = await getDb();
  const existing = await db.get('masterSchema', 'official');
  const merged = { ...(existing?.customAliases ?? {}), ...aliases };
  await db.put('masterSchema', {
    id: 'official',
    columns: OFFICIAL_COLUMNS,
    customAliases: merged,
    updatedAt: Date.now(),
  });
}

export async function clearAllLocalData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['datasets', 'snapshots', 'auditLogs', 'masterSchema'], 'readwrite');
  await Promise.all([
    tx.objectStore('datasets').clear(),
    tx.objectStore('snapshots').clear(),
    tx.objectStore('auditLogs').clear(),
    tx.objectStore('masterSchema').clear(),
  ]);
  await tx.done;
}
