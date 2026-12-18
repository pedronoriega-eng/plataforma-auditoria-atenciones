export type LoadMode = 'replace' | 'merge';

/** Metadatos de un corte cargado y persistido localmente en IndexedDB. */
export interface SnapshotMeta {
  id: string;
  fileName: string;
  loadedAt: number;
  mode: LoadMode;
  rowsRead: number;
  rowsAdded: number;
  rowsDuplicated: number;
  qualityScore: number;
  dateMin: number | null;
  dateMax: number | null;
}
