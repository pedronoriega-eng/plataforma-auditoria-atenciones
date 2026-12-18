export const OFFICIAL_COLUMNS = [
  'Sede',
  'Entidad',
  'Fecha de Solicitud Turno',
  'ID Turno',
  'Número Turno',
  'Tipo de Documento Ciudadano',
  'Nro Documento Ciudadano',
  'Ciudadano',
  'Tiempo en Sala (HH:MI:SS)',
  'ID Atención',
  'Fecha Inicio de Atención',
  'Fecha Fin de Atención',
  'Tiempo de Atención (HH:MI:SS)',
  'Categoria',
  'ID Servicio Atendido',
  'Servicio',
  'Fecha Inicio de Servicio',
  'Fecha Fin de Servicio',
  'Tiempo de Servicio (HH:MI:SS)',
  'Módulo de Atención',
  'Asesor',
  'Orientador',
] as const;

export type OfficialColumn = (typeof OFFICIAL_COLUMNS)[number];

export const CRITICAL_COLUMNS: readonly OfficialColumn[] = [
  'Sede',
  'Fecha de Solicitud Turno',
  'ID Turno',
  'Tipo de Documento Ciudadano',
  'Nro Documento Ciudadano',
  'ID Atención',
  'Fecha Inicio de Atención',
  'Categoria',
  'ID Servicio Atendido',
  'Servicio',
] as const;

export const DOCUMENT_TYPES = ['CC', 'PPT', 'CE', 'TI', 'PEP', 'PA', 'TE'] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type ColumnKind = 'text' | 'id' | 'datetime' | 'duration';

export const COLUMN_KINDS: Record<OfficialColumn, ColumnKind> = {
  Sede: 'text',
  Entidad: 'text',
  'Fecha de Solicitud Turno': 'datetime',
  'ID Turno': 'id',
  'Número Turno': 'text',
  'Tipo de Documento Ciudadano': 'text',
  'Nro Documento Ciudadano': 'id',
  Ciudadano: 'text',
  'Tiempo en Sala (HH:MI:SS)': 'duration',
  'ID Atención': 'id',
  'Fecha Inicio de Atención': 'datetime',
  'Fecha Fin de Atención': 'datetime',
  'Tiempo de Atención (HH:MI:SS)': 'duration',
  Categoria: 'text',
  'ID Servicio Atendido': 'id',
  Servicio: 'text',
  'Fecha Inicio de Servicio': 'datetime',
  'Fecha Fin de Servicio': 'datetime',
  'Tiempo de Servicio (HH:MI:SS)': 'duration',
  'Módulo de Atención': 'text',
  Asesor: 'text',
  Orientador: 'text',
};
