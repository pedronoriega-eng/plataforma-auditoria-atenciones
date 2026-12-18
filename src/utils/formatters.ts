import { OFFICIAL_COLUMNS, type OfficialColumn } from '../types';

/** Normaliza encabezados para comparación tolerante a tildes, mayúsculas y signos. */
export function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_\-.()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim().replace(/\s+/g, ' ');
}

export function cleanNullableText(value: unknown): string | null {
  const txt = cleanText(value);
  return txt.length > 0 ? txt : null;
}

export interface NormalizedDocResult {
  original: string;
  cleaned: string;
  norm: string;
}

/**
 * Limpia espacios, puntos, guiones y barras; elimina ceros a la izquierda para
 * evitar duplicados artificiales entre documentos (p. ej. CE/TE/PA), preservando el original.
 */
export function normalizeDocument(raw: unknown): NormalizedDocResult {
  const original = cleanText(raw);
  const cleaned = original.replace(/[\s.\-,_/]/g, '').toUpperCase();
  const norm = cleaned.replace(/^0+/, '') || (cleaned.length > 0 ? '0' : '');
  return { original, cleaned, norm };
}

/** Valida formato de documento según el tipo colombiano/extranjero esperado. */
export function isDocumentValid(tipoDoc: string, cleanedDoc: string): boolean {
  if (!cleanedDoc) return false;
  const tipo = tipoDoc.toUpperCase();
  if (tipo === 'CC' || tipo === 'TI') {
    return /^\d{5,10}$/.test(cleanedDoc);
  }
  if (tipo === 'CE' || tipo === 'TE') {
    return /^\d{4,12}$/.test(cleanedDoc);
  }
  return /^[A-Z0-9]{4,20}$/.test(cleanedDoc);
}

/**
 * Convierte fecha en formato `YYYY-MM-DD HH:MM:SS` o número serial de Excel a epoch ms.
 * Usa componentes locales consistentes para evitar desfases de zona horaria.
 */
export function parseDateTime(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.getTime();
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    // Serial de Excel (días desde 1899-12-30)
    const utcDays = Math.floor(value) - 25569;
    const utcValue = utcDays * 86400;
    const fractionalDay = value - Math.floor(value) + 0.0000001;
    const totalSeconds = Math.floor(86400 * fractionalDay);
    const seconds = totalSeconds % 60;
    const totalMinutes = Math.floor(totalSeconds / 60);
    const minutes = totalMinutes % 60;
    const hours = Math.floor(totalMinutes / 60);
    const d = new Date(utcValue * 1000);
    return new Date(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
      hours,
      minutes,
      seconds,
    ).getTime();
  }

  const str = cleanText(value);
  if (!str) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/.exec(str);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const hour = Number(isoMatch[4] ?? 0);
    const min = Number(isoMatch[5] ?? 0);
    const sec = Number(isoMatch[6] ?? 0);
    const dt = new Date(year, month, day, hour, min, sec);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }

  const latamMatch = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(str);
  if (latamMatch) {
    const day = Number(latamMatch[1]);
    const month = Number(latamMatch[2]) - 1;
    const year = Number(latamMatch[3]);
    const hour = Number(latamMatch[4] ?? 0);
    const min = Number(latamMatch[5] ?? 0);
    const sec = Number(latamMatch[6] ?? 0);
    const dt = new Date(year, month, day, hour, min, sec);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }

  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : parsed;
}

/** Convierte `HH:MI:SS` o fracción de día de Excel a segundos (>= 0). */
export function parseDurationSeconds(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;

  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value < 0) return null;
    return Math.round(value * 86400);
  }

  const str = cleanText(value);
  if (!str) return null;

  const match = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(str);
  if (!match) return null;

  const h = Number(match[1]);
  const m = Number(match[2]);
  const s = Number(match[3]);
  return h * 3600 + m * 60 + s;
}

export function buildDedupKey(
  idServicio: string | null,
  idAtencion: string | null,
  idTurno: string,
): string {
  if (idServicio) return `S:${idServicio}`;
  if (idAtencion) return `A:${idAtencion}`;
  return `T:${idTurno}`;
}

export function formatDurationSeconds(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds)) return '—';
  const rounded = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDateTime(epochMs: number | null): string {
  if (epochMs === null || !Number.isFinite(epochMs)) return '—';
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateDay(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDateMonth(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Devuelve el lunes (YYYY-MM-DD) de la semana correspondiente, compatible con `W-SUN` de pandas. */
export function formatWeekMonday(epochMs: number): string {
  const d = new Date(epochMs);
  const day = d.getDay(); // 0=Dom .. 6=Sáb
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  return formatDateDay(monday.getTime());
}

/** Enmascara nombres propios para proteger privacidad en pantalla. */
export function maskPersonalName(name: string, privacyMode: boolean): string {
  if (!privacyMode || !name) return name;
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => (part.length <= 1 ? '*' : `${part[0]}${'*'.repeat(Math.min(part.length - 1, 4))}`))
    .join(' ');
}

export const HEADER_ALIASES: Record<string, OfficialColumn> = {
  sede: 'Sede',
  punto: 'Sede',
  entidad: 'Entidad',
  'fecha de solicitud turno': 'Fecha de Solicitud Turno',
  'fecha solicitud turno': 'Fecha de Solicitud Turno',
  'fecha solicitud': 'Fecha de Solicitud Turno',
  'id turno': 'ID Turno',
  'numero turno': 'Número Turno',
  'nro turno': 'Número Turno',
  'tipo de documento ciudadano': 'Tipo de Documento Ciudadano',
  'tipo documento ciudadano': 'Tipo de Documento Ciudadano',
  'tipo documento': 'Tipo de Documento Ciudadano',
  'tipo doc': 'Tipo de Documento Ciudadano',
  'nro documento ciudadano': 'Nro Documento Ciudadano',
  'numero documento ciudadano': 'Nro Documento Ciudadano',
  'numero documento': 'Nro Documento Ciudadano',
  documento: 'Nro Documento Ciudadano',
  ciudadano: 'Ciudadano',
  nombre: 'Ciudadano',
  'tiempo en sala hh mi ss': 'Tiempo en Sala (HH:MI:SS)',
  'tiempo en sala': 'Tiempo en Sala (HH:MI:SS)',
  'id atencion': 'ID Atención',
  'fecha inicio de atencion': 'Fecha Inicio de Atención',
  'fecha inicio atencion': 'Fecha Inicio de Atención',
  'fecha fin de atencion': 'Fecha Fin de Atención',
  'fecha fin atencion': 'Fecha Fin de Atención',
  'tiempo de atencion hh mi ss': 'Tiempo de Atención (HH:MI:SS)',
  'tiempo de atencion': 'Tiempo de Atención (HH:MI:SS)',
  categoria: 'Categoria',
  'id servicio atendido': 'ID Servicio Atendido',
  servicio: 'Servicio',
  'fecha inicio de servicio': 'Fecha Inicio de Servicio',
  'fecha inicio servicio': 'Fecha Inicio de Servicio',
  'fecha fin de servicio': 'Fecha Fin de Servicio',
  'fecha fin servicio': 'Fecha Fin de Servicio',
  'tiempo de servicio hh mi ss': 'Tiempo de Servicio (HH:MI:SS)',
  'tiempo de servicio': 'Tiempo de Servicio (HH:MI:SS)',
  'modulo de atencion': 'Módulo de Atención',
  modulo: 'Módulo de Atención',
  asesor: 'Asesor',
  orientador: 'Orientador',
};

export function getOfficialColumnSet(): Set<string> {
  return new Set<string>(OFFICIAL_COLUMNS);
}
