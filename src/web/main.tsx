import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router';
import Catalogo from './pages/Catalogo';
import Ficha from './pages/Ficha';
import Importar from './pages/Importar';
import JugadorForm from './pages/JugadorForm';
import Nomina from './pages/NominaPrint';
import Plantel from './pages/Plantel';
import './styles.css';

function App() {
  return (
    <BrowserRouter>
      <nav className="topbar">
        <NavLink to="/" end className="brand">Club · Jugadores</NavLink>
        <NavLink to="/">Plantel</NavLink>
        <NavLink to="/catalogo">Categorías</NavLink>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Plantel />} />
          <Route path="/jugadores/nuevo" element={<JugadorForm />} />
          <Route path="/jugadores/:id" element={<Ficha />} />
          <Route path="/jugadores/:id/editar" element={<JugadorForm />} />
          <Route path="/catalogo" element={<Catalogo />} />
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
