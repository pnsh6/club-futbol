import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { areasFor, homeFor, type Area } from '../../shared/access';
import { useMe } from '../auth';
import { CLUB } from '../club';

export function sectionFor(path: string): string {
  if (path === '/') return 'Inicio';
  if (path === '/plantel') return 'Plantel';
  if (path === '/jugadores/nuevo') return 'Nuevo jugador';
  if (/^\/jugadores\/[^/]+\/editar$/.test(path)) return 'Editar jugador';
  if (/^\/jugadores\/[^/]+$/.test(path)) return 'Ficha del jugador';
  if (path.startsWith('/catalogo')) return 'Categorías';
  if (path.startsWith('/usuarios')) return 'Usuarios';
  if (path === '/club') return 'Club';
  if (path === '/mi-perfil') return 'Mi perfil';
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

/** Área de la ruta; el inicio no pertenece a ninguna. */
export const areaFor = (path: string): Area | null => (path === '/' ? null : path.startsWith('/finanzas') ? 'Finanzas' : path.startsWith('/deportivo') ? 'Deportivo' : 'Administración');

const SUBMENU: Record<Area, { to: string; label: string; end?: boolean; adminOnly?: boolean }[]> = {
  Administración: [
    { to: '/plantel', label: 'Plantel', end: true },
    { to: '/catalogo', label: 'Categorías' },
    { to: '/usuarios', label: 'Usuarios', adminOnly: true },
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
    { to: '/deportivo/configuracion', label: 'Configuración', adminOnly: true },
  ],
};

export function ClubHeader() {
  const path = useLocation().pathname;
  const me = useMe();
  const section = sectionFor(path);
  const area = areaFor(path);
  const areas = areasFor(me.role);
  useEffect(() => {
    document.title = section ? `${section} · ${CLUB.name}` : CLUB.name;
  }, [section]);
  const SHORT: Partial<Record<Area, string>> = { Administración: 'Admin.' };
  const HOME: Record<Area, string> = { Administración: '/plantel', Finanzas: '/finanzas', Deportivo: '/deportivo' };
  const top = (label: Area) => (
    <Link key={label} to={HOME[label]} className={area === label ? 'active' : undefined} aria-current={area === label ? 'page' : undefined} aria-label={label}>
      {SHORT[label] && areas.length > 2 ? <><span className="nav-long">{label}</span><span className="nav-short" aria-hidden="true">{SHORT[label]}</span></> : label}
    </Link>
  );
  const coach = me.role === 'dt' || me.role === 'pf';
  const brand = (
    <Link to={homeFor(me.role)} className="club-brand" aria-label={`${CLUB.name}, ir al inicio`}>
      <img className="club-logo" src={CLUB.logo} alt={`Escudo de ${CLUB.name}`} />
      <span className="club-text">
        <span className="club-name">{CLUB.name}</span>
        {section && <h2 className="club-section">{section}</h2>}
      </span>
    </Link>
  );
  if (me.role === 'jugador' || coach) {
    return (
      <header className="topbar club-header">
        {brand}
        <nav className="club-nav" aria-label="Secciones">
          {me.role === 'jugador' ? (
            <>
              <NavLink to="/club">Club</NavLink>
              <NavLink to="/mi-perfil">Mi perfil</NavLink>
            </>
          ) : (
            <NavLink to="/deportivo/entrenador" end={false}>{me.name.split(' ')[0]}</NavLink>
          )}
        </nav>
      </header>
    );
  }
  const sub = area ? SUBMENU[area].filter((s) => !s.adminOnly || me.role === 'admin') : [];
  return (
    <>
      <header className="topbar club-header">
        {brand}
        <nav className="club-nav" aria-label="Secciones">{areas.map(top)}</nav>
      </header>
      {area && <nav className="segmented subnav" aria-label={area}>
        {sub.map((s) => (
          <NavLink key={s.to} to={s.to} end={s.end}
            className={({ isActive }) => (isActive || (s.to === '/plantel' && /^\/(jugadores|importar|nomina)/.test(path)) || (s.to === '/deportivo' && /^\/deportivo\/partidos/.test(path)) ? 'active' : undefined)}>
            {s.label}
          </NavLink>
        ))}
      </nav>}
    </>
  );
}

/** Pie con quién entró y botón para salir. */
export function SessionFoot({ onLogout }: { onLogout: () => void }) {
  const me = useMe();
  return (
    <footer className="session-foot">
      <span className="pill">Entraste como <b>{me.name}</b> · <button className="link" onClick={onLogout}>Salir</button></span>
    </footer>
  );
}
