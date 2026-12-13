import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { areasFor, homeFor, type Area } from '../../shared/access';
import { useMe } from '../auth';
import { CLUB } from '../club';
import { MeButton } from './MeMenu';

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
  if (path.startsWith('/deportivo/configuracion')) return 'Ajustes';
  if (/^\/deportivo\/entrenador\/partidos\/[^/]+\/planificar$/.test(path)) return 'Planificar partido';
  if (/^\/deportivo\/entrenador\/partidos\/[^/]+$/.test(path)) return 'Convocatoria';
  if (/^\/deportivo\/entrenador\/jugadores\/[^/]+$/.test(path)) return 'Jugador';
  if (path === '/deportivo/partidos/nuevo') return 'Nuevo partido';
  if (/^\/deportivo\/partidos\/[^/]+\/editar$/.test(path)) return 'Editar partido';
  if (/^\/deportivo\/partidos\/[^/]+\/mensaje$/.test(path)) return 'Mensaje del partido';
  if (/^\/deportivo\/partidos\/[^/]+\/planilla$/.test(path)) return 'Planilla';
  if (/^\/deportivo\/partidos\/[^/]+$/.test(path)) return 'Partido';
  return '';
}

/** Área de la ruta; el inicio no pertenece a ninguna. */
export const areaFor = (path: string): Area | null => (path === '/' || path.startsWith('/usuarios') ? null : path.startsWith('/finanzas') ? 'Finanzas' : path.startsWith('/deportivo') ? 'Deportivo' : 'Plantel');

const SUBMENU: Record<Area, { to: string; label: string; end?: boolean; adminOnly?: boolean }[]> = {
  Plantel: [
    { to: '/plantel', label: 'Plantel', end: true },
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
    { to: '/deportivo/configuracion', label: 'Ajustes', adminOnly: true },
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
  const HOME: Record<Area, string> = { Plantel: '/plantel', Finanzas: '/finanzas', Deportivo: '/deportivo' };
  const top = (label: Area) => (
    <Link key={label} to={HOME[label]} className={area === label ? 'active' : undefined} aria-current={area === label ? 'page' : undefined}>{label}</Link>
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
        <MeButton />
      </header>
    );
  }
  const sub = area ? SUBMENU[area].filter((s) => !s.adminOnly || me.role === 'admin') : [];
  return (
    <>
      <header className="topbar club-header">
        {brand}
        <nav className="club-nav" aria-label="Secciones">{areas.map(top)}</nav>
        <MeButton />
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

/** Adónde lleva el "‹ Volver" de cada pantalla de detalle (null = pantalla principal, sin volver). */
export function backFor(path: string): { to: string; label: string } | null {
  let m: RegExpExecArray | null;
  if ((m = /^\/jugadores\/([^/]+)\/editar$/.exec(path))) return { to: `/jugadores/${m[1]}`, label: 'Ficha' };
  if (/^\/jugadores\/[^/]+$/.test(path) || /^\/(importar|nomina)$/.test(path)) return { to: '/plantel', label: 'Plantel' };
  if (/^\/usuarios\/.+/.test(path)) return { to: '/usuarios', label: 'Usuarios' };
  if (path === '/usuarios') return { to: '/', label: 'Inicio' };
  if (/^\/finanzas\/jugadores\/[^/]+$/.test(path)) return { to: '/finanzas/jugadores', label: 'Jugadores' };
  if (/^\/finanzas\/caja\/.+/.test(path)) return { to: '/finanzas/caja', label: 'Caja' };
  if ((m = /^\/deportivo\/partidos\/([^/]+)\/(editar|mensaje|planilla)$/.exec(path))) return { to: `/deportivo/partidos/${m[1]}`, label: 'Partido' };
  if (/^\/deportivo\/partidos\/[^/]+$/.test(path)) return { to: '/deportivo', label: 'Partidos' };
  if (/^\/deportivo\/entrenador\/.+/.test(path)) return { to: '/deportivo/entrenador', label: 'Entrenador' };
  return null;
}
