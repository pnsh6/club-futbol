import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ClubHeader } from './components/ClubHeader';
import Catalogo from './pages/Catalogo';
import Cuotas from './pages/Cuotas';
import DeportivoConfig from './pages/DeportivoConfig';
import { FinanzasConfiguracion, FinanzasJugador, FinanzasJugadores } from './pages/Finanzas';
import { CajaResumen, GastoDetalle, NuevoGasto, NuevoIngreso } from './pages/Caja';
import Ficha from './pages/Ficha';
import Importar from './pages/Importar';
import JugadorForm from './pages/JugadorForm';
import Nomina from './pages/NominaPrint';
import Plantel from './pages/Plantel';
import Entrenador from './pages/Entrenador';
import JugadorDT from './pages/entrenador/JugadorDT';
import Planificar from './pages/entrenador/Planificar';
import QuienVa from './pages/entrenador/QuienVa';
import Partidos, { EditarPartido, NuevoPartido } from './pages/Partidos';
import Partido, { MensajePartido, PlanillaPartido } from './pages/Partido';
import './styles.css';

function App() {
  return (
    <BrowserRouter>
      <ClubHeader />
      <main>
        <Routes>
          <Route path="/" element={<Plantel />} />
          <Route path="/jugadores/nuevo" element={<JugadorForm />} />
          <Route path="/jugadores/:id" element={<Ficha />} />
          <Route path="/jugadores/:id/editar" element={<JugadorForm />} />
          <Route path="/catalogo" element={<Catalogo />} />
          <Route path="/finanzas" element={<Cuotas />} />
          <Route path="/finanzas/jugadores" element={<FinanzasJugadores />} />
          <Route path="/finanzas/jugadores/:id" element={<FinanzasJugador />} />
          <Route path="/finanzas/caja" element={<CajaResumen />} />
          <Route path="/finanzas/caja/gastos/nuevo" element={<NuevoGasto />} />
          <Route path="/finanzas/caja/gastos/:id" element={<GastoDetalle />} />
          <Route path="/finanzas/caja/ingresos/nuevo" element={<NuevoIngreso />} />
          <Route path="/finanzas/configuracion" element={<FinanzasConfiguracion />} />
          <Route path="/cuotas" element={<Navigate to="/finanzas" replace />} />
          <Route path="/deportivo" element={<Partidos />} />
          <Route path="/deportivo/entrenador" element={<Entrenador />} />
          <Route path="/deportivo/entrenador/partidos/:id" element={<QuienVa />} />
          <Route path="/deportivo/entrenador/partidos/:id/planificar" element={<Planificar />} />
          <Route path="/deportivo/entrenador/jugadores/:id" element={<JugadorDT />} />
          <Route path="/deportivo/configuracion" element={<DeportivoConfig />} />
          <Route path="/deportivo/partidos/nuevo" element={<NuevoPartido />} />
          <Route path="/deportivo/partidos/:id" element={<Partido />} />
          <Route path="/deportivo/partidos/:id/editar" element={<EditarPartido />} />
          <Route path="/deportivo/partidos/:id/mensaje" element={<MensajePartido />} />
          <Route path="/deportivo/partidos/:id/planilla" element={<PlanillaPartido />} />
          <Route path="/importar" element={<Importar />} />
          <Route path="/nomina" element={<Nomina />} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
