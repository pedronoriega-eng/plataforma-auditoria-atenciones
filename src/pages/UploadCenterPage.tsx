export function UploadCenterPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Centro de Cargas y Auditoría
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Carga una sábana de atención en Excel o CSV, valida el contrato de 22 columnas y revisa la calidad de cada registro antes de actualizar los cortes.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        Los motores de validación, carga incremental y auditoría fila por fila se integrarán en la Etapa 4.
      </div>
    </section>
  );
}
