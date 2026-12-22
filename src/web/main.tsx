import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { homeFor } from '../shared/access';
import { AuthGate, pageAllowed, useMe } from './auth';
import { BackLink } from './components/BackLink';
import { ClubHeader, backFor } from './components/ClubHeader';
import { ToastProvider } from './toast';
import { Split } from './components/Split';
import Usuarios, { UsuarioForm, AccesoJugadores } from './pages/Usuarios';
import Club from './pages/jugador/Club';
import ResumenPartido from './pages/jugador/ResumenPartido';
import MiPerfil from './pages/jugador/MiPerfil';
import MisDatos, { CompletarDatos } from './pages/jugador/MisDatos';
import Propuestas from './pages/Propuestas';
import Catalogo from './pages/Catalogo';
import Cuotas from './pages/Cuotas';
import DeportivoConfig from './pages/DeportivoConfig';
import Configuracion from './pages/Configuracion';
import { FinanzasConfiguracion, FinanzasJugador, FinanzasJugadores } from './pages/Finanzas';
import { Deudas, NuevaDeuda } from './pages/Deudas';
import { CajaResumen, GastoDetalle, GastosPendientes, NuevoGasto, NuevoIngreso } from './pages/Caja';
import Ficha from './pages/Ficha';
import Importar from './pages/Importar';
import JugadorForm from './pages/JugadorForm';
import Nomina from './pages/NominaPrint';
import Plantel from './pages/Plantel';
import Inicio from './pages/Inicio';
import Entrenador from './pages/Entrenador';
import JugadorDT from './pages/entrenador/JugadorDT';
import Planificar from './pages/entrenador/Planificar';
import QuienVa from './pages/entrenador/QuienVa';
import Partidos, { EditarPartido, NuevoPartido } from './pages/Partidos';
import Partido, { MensajePartido, PlanillaPartido } from './pages/Partido';
import './styles.css';

/** Si el perfil no puede abrir esta página, lo lleva a su inicio. */
function Allowed({ children }: { children: ReactNode }) {
  const me = useMe();
  const path = useLocation().pathname;
  if (!pageAllowed(me.role, path)) return <Navigate to={homeFor(me.role)} replace />;
  return <>{children}</>;
}

function Shell() {
  const me = useMe();
  const back = backFor(useLocation().pathname);
  return (
    <>
      <ClubHeader />
      <main className={me.role === 'directorio' ? 'solo-mira' : undefined}>
        {back && <BackLink to={back.to} label={back.label} />}
        <Allowed>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/plantel" element={<Split list={<Plantel />} empty="Elige un jugador para ver su ficha." />} />
          <Route path="/propuestas" element={<Propuestas />} />
          <Route path="/jugadores/nuevo" element={<JugadorForm />} />
          <Route path="/jugadores/:id" element={<Split list={<Plantel />}><Ficha /></Split>} />
          <Route path="/jugadores/:id/editar" element={<JugadorForm />} />
          <Route path="/catalogo" element={<Navigate to="/configuracion/categorias" replace />} />
          <Route path="/configuracion" element={<Configuracion />} />
          <Route path="/configuracion/categorias" element={<Catalogo />} />
          <Route path="/configuracion/liga" element={<DeportivoConfig />} />
          <Route path="/configuracion/cuotas" element={<FinanzasConfiguracion />} />
          <Route path="/finanzas" element={<Cuotas />} />
          <Route path="/finanzas/jugadores" element={<Split list={<FinanzasJugadores />} empty="Elige un jugador para ver sus pagos." />} />
          <Route path="/finanzas/jugadores/:id" element={<Split list={<FinanzasJugadores />}><FinanzasJugador /></Split>} />
          <Route path="/finanzas/deudas" element={<Deudas />} />
          <Route path="/finanzas/deudas/nueva" element={<NuevaDeuda />} />
          <Route path="/finanzas/caja" element={<CajaResumen />} />
          <Route path="/finanzas/caja/gastos/nuevo" element={<NuevoGasto />} />
          <Route path="/finanzas/caja/gastos/:id" element={<Split list={<CajaResumen />}><GastoDetalle /></Split>} />
          <Route path="/finanzas/caja/pendientes" element={<GastosPendientes />} />
          <Route path="/finanzas/caja/ingresos/nuevo" element={<NuevoIngreso />} />
          <Route path="/finanzas/configuracion" element={<Navigate to="/configuracion/cuotas" replace />} />
          <Route path="/cuotas" element={<Navigate to="/finanzas" replace />} />
          <Route path="/deportivo" element={<Partidos />} />
          <Route path="/deportivo/entrenador" element={<Entrenador />} />
          <Route path="/deportivo/entrenador/partidos/:id" element={<QuienVa />} />
          <Route path="/deportivo/entrenador/partidos/:id/planificar" element={<Planificar />} />
          <Route path="/deportivo/entrenador/jugadores/:id" element={<JugadorDT />} />
          <Route path="/deportivo/configuracion" element={<Navigate to="/configuracion/liga" replace />} />
          <Route path="/deportivo/partidos/nuevo" element={<NuevoPartido />} />
          <Route path="/deportivo/partidos/:id" element={<Partido />} />
          <Route path="/deportivo/partidos/:id/editar" element={<EditarPartido />} />
          <Route path="/deportivo/partidos/:id/mensaje" element={<MensajePartido />} />
          <Route path="/deportivo/partidos/:id/planilla" element={<PlanillaPartido />} />
          <Route path="/importar" element={<Importar />} />
          <Route path="/nomina" element={<Nomina />} />
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/usuarios/nuevo" element={<UsuarioForm />} />
          <Route path="/usuarios/jugadores" element={<AccesoJugadores />} />
          <Route path="/usuarios/:id" element={<UsuarioForm />} />
          <Route path="/club" element={<Club />} />
          <Route path="/club/partidos/:id" element={<ResumenPartido />} />
          <Route path="/mi-perfil" element={<MiPerfil />} />
          <Route path="/mi-perfil/editar" element={<MisDatos />} />
        </Routes>
        </Allowed>
      </main>
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthGate>
          <CompletarDatos><Shell /></CompletarDatos>
        </AuthGate>
      </ToastProvider>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
