import { NavLink, Route, Routes } from 'react-router-dom';
import { DashboardPage } from './pages/DashboardPage';
import { TraceabilityPage } from './pages/TraceabilityPage';
import { UploadCenterPage } from './pages/UploadCenterPage';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-slate-900 text-white'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

export default function App() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <div className="bg-emerald-950 text-emerald-50 text-xs py-2 px-4 text-center border-b border-emerald-800">
        Los datos se procesan y guardan solo en este navegador. Nunca se envían a ningún servidor.
      </div>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <span className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Plataforma de Auditoría de Atenciones
            </span>
            <nav className="flex items-center gap-1" aria-label="Navegación principal">
              <NavLink to="/" end className={navLinkClass}>
                Centro de Cargas
              </NavLink>
              <NavLink to="/dashboard" className={navLinkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/consulta" className={navLinkClass}>
                Consulta por Documento
              </NavLink>
            </nav>
          </div>

          <button
            type="button"
            disabled
            title="Disponible en Etapa 4"
            className="cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500"
          >
            Cargar / Actualizar Base de Datos
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Routes>
          <Route path="/" element={<UploadCenterPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/consulta" element={<TraceabilityPage />} />
        </Routes>
      </main>
    </div>
  );
}
