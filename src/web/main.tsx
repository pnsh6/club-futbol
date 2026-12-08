import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ClubHeader } from './components/ClubHeader';
import Catalogo from './pages/Catalogo';
import Cuotas from './pages/Cuotas';
import Ficha from './pages/Ficha';
import Importar from './pages/Importar';
import JugadorForm from './pages/JugadorForm';
import Nomina from './pages/NominaPrint';
import Plantel from './pages/Plantel';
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
          <Route path="/cuotas" element={<Cuotas />} />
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
