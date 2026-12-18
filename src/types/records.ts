import type { DocumentType } from './schema';

export type DocumentTypeValue = DocumentType | (string & {});

/**
 * Registro normalizado correspondiente a una fila de servicio dentro de una atención.
 * Las marcas temporales se almacenan en milisegundos epoch (UTC/local consistente) y las duraciones en segundos.
 */
export interface AttentionRecord {
  sede: string;
  entidad: string;
  fechaSolicitud: number | null;
  idTurno: string;
  numeroTurno: string;
  tipoDoc: DocumentTypeValue;
  nroDocOriginal: string;
  nroDocNorm: string;
  /** Llave compuesta `${tipoDoc}:${nroDocNorm}` para evitar colisiones entre tipos de documento. */
  personKey: string;
  ciudadano: string;
  tiempoSalaSeg: number | null;
  idAtencion: string | null;
  inicioAtencion: number | null;
  finAtencion: number | null;
  tiempoAtencionSeg: number | null;
  categoria: string;
  idServicio: string | null;
  servicio: string | null;
  inicioServicio: number | null;
  finServicio: number | null;
  tiempoServicioSeg: number | null;
  modulo: string;
  asesor: string;
  orientador: string;
  dedupKey: string;
  snapshotId: string;
  sourceRow: number;
}
