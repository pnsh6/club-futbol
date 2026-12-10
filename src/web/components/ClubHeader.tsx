import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { CLUB } from '../club';

export function sectionFor(path: string): string {
  if (path === '/') return 'Plantel';
  if (path === '/jugadores/nuevo') return 'Nuevo jugador';
  if (/^\/jugadores\/[^/]+\/editar$/.test(path)) return 'Editar jugador';
  if (/^\/jugadores\/[^/]+$/.test(path)) return 'Ficha del jugador';
  if (path.startsWith('/catalogo')) return 'Categorías';
  if (path.startsWith('/importar')) return 'Importar jugadores';
  if (path.startsWith('/nomina')) return 'Nómina';
  if (path === '/finanzas' || path === '/finanzas/') return 'Cuotas del mes';
  if (path === '/finanzas/jugadores') return 'Pagos por jugador';
  if (/^\/finanzas\/jugadores\/[^/]+$/.test(path)) return 'Pagos del jugador';
  if (path === '/finanzas/caja') return 'Caja del club';
  if (path === '/finanzas/caja/gastos/nuevo') return 'Nuevo gasto';
  if (path === '/finanzas/caja/ingresos/nuevo') return 'Nuevo ingreso';
  if (/^\/finanzas\/caja\/gastos\/[^/]+$/.test(path)) return 'Gasto';
  if (path.startsWith('/finanzas/configuracion')) return 'Ajustes';
  if (path === '/deportivo' || path === '/deportivo/') return 'Partidos';
  if (path === '/deportivo/entrenador') return 'Entrenador';
  if (/^\/deportivo\/entrenador\/partidos\/[^/]+\/planificar$/.test(path)) return 'Planificar partido';
  if (/^\/deportivo\/entrenador\/partidos\/[^/]+$/.test(path)) return 'Quién va';
  if (/^\/deportivo\/entrenador\/jugadores\/[^/]+$/.test(path)) return 'Jugador';
  if (path === '/deportivo/partidos/nuevo') return 'Nuevo partido';
  if (/^\/deportivo\/partidos\/[^/]+\/editar$/.test(path)) return 'Editar partido';
  if (/^\/deportivo\/partidos\/[^/]+\/mensaje$/.test(path)) return 'Mensaje del partido';
  if (/^\/deportivo\/partidos\/[^/]+\/planilla$/.test(path)) return 'Planilla';
  if (/^\/deportivo\/partidos\/[^/]+$/.test(path)) return 'Partido';
  return '';
}

type Area = 'Administración' | 'Finanzas' | 'Deportivo';
export const areaFor = (path: string): Area => (path.startsWith('/finanzas') ? 'Finanzas' : path.startsWith('/deportivo') ? 'Deportivo' : 'Administración');

const SUBMENU: Record<Area, { to: string; label: string; end?: boolean }[]> = {
  Administración: [
    { to: '/', label: 'Plantel', end: true },
    { to: '/catalogo', label: 'Categorías' },
  ],
  Finanzas: [
    { to: '/finanzas', label: 'Cuotas', end: true },
    { to: '/finanzas/jugadores', label: 'Jugadores' },
    { to: '/finanzas/caja', label: 'Caja' },
    { to: '/finanzas/configuracion', label: 'Ajustes' },
  ],
  Deportivo: [
    { to: '/deportivo', label: 'Partidos', end: true },
    { to: '/deportivo/entrenador', label: 'Entrenador' },
    { to: '/deportivo/configuracion', label: 'Configuración' },
  ],
};

export function ClubHeader() {
  const path = useLocation().pathname;
  const section = sectionFor(path);
  const area = areaFor(path);
  useEffect(() => {
    document.title = section ? `${section} · ${CLUB.name}` : CLUB.name;
  }, [section]);
  const SHORT: Partial<Record<Area, string>> = { Administración: 'Admin.' };
  const top = (to: string, label: Area) => (
    <Link to={to} className={area === label ? 'active' : undefined} aria-current={area === label ? 'page' : undefined} aria-label={label}>
      {SHORT[label] ? <><span className="nav-long">{label}</span><span className="nav-short" aria-hidden="true">{SHORT[label]}</span></> : label}
    </Link>
  );
  return (
    <>
      <header className="topbar club-header">
        <Link to="/" className="club-brand" aria-label={`${CLUB.name}, ir al plantel`}>
          <img className="club-logo" src={CLUB.logo} alt={`Escudo de ${CLUB.name}`} />
          <span className="club-text">
            <span className="club-name">{CLUB.name}</span>
            {section && <h2 className="club-section">{section}</h2>}
          </span>
        </Link>
        <nav className="club-nav" aria-label="Secciones">
          {top('/', 'Administración')}
          {top('/finanzas', 'Finanzas')}
          {top('/deportivo', 'Deportivo')}
        </nav>
      </header>
      <nav className="segmented subnav" aria-label={area}>
        {SUBMENU[area].map((s) => (
          <NavLink key={s.to} to={s.to} end={s.end}
            className={({ isActive }) => (isActive || (s.to === '/' && /^\/(jugadores|importar|nomina)/.test(path)) || (s.to === '/deportivo' && /^\/deportivo\/partidos/.test(path)) ? 'active' : undefined)}>
            {s.label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
