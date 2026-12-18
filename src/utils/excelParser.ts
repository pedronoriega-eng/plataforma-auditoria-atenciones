import * as XLSX from 'xlsx';
import { cleanText } from './formatters';

export interface WorkbookPreview {
  sheetName: string;
  headers: string[];
  sampleRows: Record<string, unknown>[];
  totalRowsEstimate: number;
}

function findFirstNonEmptySheet(wb: XLSX.WorkBook): { name: string; sheet: XLSX.WorkSheet } {
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name];
    if (sheet && sheet['!ref']) {
      return { name, sheet };
    }
  }
  throw new Error('El archivo no contiene hojas con datos.');
}

export function extractWorkbookPreview(buffer: ArrayBuffer): WorkbookPreview {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const { name, sheet } = findFirstNonEmptySheet(wb);

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error('La hoja seleccionada está vacía.');
  }

  const rawHeaders = (matrix[0] ?? []).map((cell) => cleanText(cell));
  const headers = rawHeaders.filter((h) => h.length > 0);
  if (headers.length === 0) {
    throw new Error('No se encontraron encabezados válidos en la primera fila.');
  }

  const sampleLimit = Math.min(matrix.length, 31);
  const sampleRows: Record<string, unknown>[] = [];
  for (let i = 1; i < sampleLimit; i++) {
    const rowArr = matrix[i] ?? [];
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const h = rawHeaders[c];
      if (h) obj[h] = rowArr[c] ?? '';
    }
    sampleRows.push(obj);
  }

  return {
    sheetName: name,
    headers,
    sampleRows,
    totalRowsEstimate: Math.max(0, matrix.length - 1),
  };
}

export function extractAllWorkbookRows(buffer: ArrayBuffer, sheetName?: string): Record<string, unknown>[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const target = sheetName && wb.Sheets[sheetName]
    ? { name: sheetName, sheet: wb.Sheets[sheetName] }
    : findFirstNonEmptySheet(wb);

  return XLSX.utils.sheet_to_json<Record<string, unknown>>(target.sheet, {
    defval: null,
    raw: true,
    blankrows: false,
  });
}
