import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { CLUB } from '../club';

export function sectionFor(path: string): string {
  if (path === '/') return 'Plantel';
  if (path === '/jugadores/nuevo') return 'Nuevo jugador';
  if (/^\/jugadores\/[^/]+\/editar$/.test(path)) return 'Editar jugador';
  if (/^\/jugadores\/[^/]+$/.test(path)) return 'Ficha del jugador';
  if (path.startsWith('/catalogo')) return 'Categorías';
  if (path.startsWith('/cuotas')) return 'Cuotas';
  if (path.startsWith('/importar')) return 'Importar jugadores';
  if (path.startsWith('/nomina')) return 'Nómina';
  return '';
}

export function ClubHeader() {
  const section = sectionFor(useLocation().pathname);
  useEffect(() => {
    document.title = section ? `${section} · ${CLUB.name}` : CLUB.name;
  }, [section]);
  return (
    <header className="topbar club-header">
      <Link to="/" className="club-brand" aria-label={`${CLUB.name}, ir al plantel`}>
        <img className="club-logo" src={CLUB.logo} alt={`Escudo de ${CLUB.name}`} />
        <span className="club-text">
          <span className="club-name">{CLUB.name}</span>
          {section && <h2 className="club-section">{section}</h2>}
        </span>
      </Link>
      <nav className="club-nav" aria-label="Secciones">
        <NavLink to="/" end>Plantel</NavLink>
        <NavLink to="/cuotas">Cuotas</NavLink>
        <NavLink to="/catalogo">Categorías</NavLink>
      </nav>
    </header>
  );
}
