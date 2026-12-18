import { UserTraceabilityPortal } from '../components/UserTraceabilityPortal';

export function TraceabilityPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Consulta y Trazabilidad por Documento
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Busca un número de documento de identidad para consultar el conteo actualizado de atenciones y su línea de tiempo cronológica.
        </p>
      </div>
      <UserTraceabilityPortal />
    </section>
  );
}
