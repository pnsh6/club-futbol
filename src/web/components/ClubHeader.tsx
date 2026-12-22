import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { areasFor, homeFor, type Area } from '../../shared/access';
import { pageAllowed, useMe } from '../auth';
import { CLUB } from '../club';
import { Buscador } from './Buscador';
import { BallIcon, CashIcon, DocIcon, GearIcon, HomeIcon, ImportIcon, KeyIcon, MoreIcon, ReceiptIcon, SearchIcon, UsersIcon, WhistleIcon } from './Icons';
import { MeButton } from './MeMenu';
import { Sheet } from './Sheet';

export function sectionFor(path: string): string {
  if (path === '/') return 'Inicio';
  if (path === '/plantel') return 'Plantel';
  if (path === '/jugadores/nuevo') return 'Nuevo jugador';
  if (/^\/jugadores\/[^/]+\/editar$/.test(path)) return 'Editar jugador';
  if (/^\/jugadores\/[^/]+$/.test(path)) return 'Ficha del jugador';
  if (path === '/configuracion') return 'Configuración';
  if (path.startsWith('/configuracion/categorias') || path.startsWith('/catalogo')) return 'Categorías';
  if (path.startsWith('/configuracion/liga')) return 'Liga y partidos';
  if (path.startsWith('/configuracion/cuotas')) return 'Cuotas y caja';
  if (path.startsWith('/usuarios')) return 'Usuarios';
  if (path === '/club') return 'Club';
  if (path.startsWith('/club/partidos/')) return 'Partido';
  if (path === '/mi-perfil') return 'Mi perfil';
  if (path === '/mi-perfil/editar') return 'Mis datos';
  if (path === '/propuestas') return 'Propuestas';
  if (path.startsWith('/importar')) return 'Importar jugadores';
  if (path.startsWith('/nomina')) return 'Nómina';
  if (path === '/finanzas' || path === '/finanzas/') return 'Cuotas del mes';
  if (path === '/finanzas/jugadores') return 'Pagos por jugador';
  if (/^\/finanzas\/jugadores\/[^/]+$/.test(path)) return 'Pagos del jugador';
  if (path === '/finanzas/deudas') return 'Deudas';
  if (path === '/finanzas/deudas/nueva') return 'Registrar deuda';
  if (path === '/finanzas/caja') return 'Caja del club';
  if (path === '/finanzas/caja/pendientes') return 'Gastos por pagar';
  if (path === '/finanzas/caja/gastos/nuevo') return 'Nuevo gasto';
  if (path === '/finanzas/caja/ingresos/nuevo') return 'Nuevo ingreso';
  if (/^\/finanzas\/caja\/gastos\/[^/]+$/.test(path)) return 'Gasto';
  if (path === '/deportivo' || path === '/deportivo/') return 'Partidos';
  if (path === '/deportivo/entrenador') return 'Entrenador';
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
export const areaFor = (path: string): Area | null => (path === '/' || path.startsWith('/usuarios') || path.startsWith('/configuracion') ? null : path.startsWith('/finanzas') ? 'Finanzas' : path.startsWith('/deportivo') ? 'Deportivo' : 'Plantel');

const SUBMENU: Record<Area, { to: string; label: string; end?: boolean; adminOnly?: boolean }[]> = {
  Plantel: [
    { to: '/plantel', label: 'Plantel', end: true },
    { to: '/nomina', label: 'Nómina' },
  ],
  Finanzas: [
    { to: '/finanzas', label: 'Cuotas', end: true },
    { to: '/finanzas/jugadores', label: 'Jugadores' },
    { to: '/finanzas/caja', label: 'Caja' },
  ],
  Deportivo: [
    { to: '/deportivo', label: 'Partidos', end: true },
    { to: '/deportivo/entrenador', label: 'Entrenador' },
  ],
};

export function ClubHeader() {
  const path = useLocation().pathname;
  const me = useMe();
  const coachRole = me.role === 'dt' || me.role === 'pf';
  const section = coachRole && path === '/deportivo/entrenador' ? 'Mi plantel' : sectionFor(path);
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
        {section && <h2 className="club-section">{section}{me.role === 'directorio' && <span className="ro-tag"> · Solo lectura</span>}</h2>}
      </span>
    </Link>
  );
  if (me.role === 'jugador' || coach) {
    return (
      <header className="topbar club-header">
        {brand}
        {me.role === 'jugador' && (
          <nav className="club-nav" aria-label="Secciones">
            <NavLink to="/club">Club</NavLink>
            <NavLink to="/mi-perfil">Mi perfil</NavLink>
          </nav>
        )}
        <MeButton />
      </header>
    );
  }
  const sub = area ? SUBMENU[area].filter((s) => !s.adminOnly || me.role === 'admin') : [];
  return (
    <>
      <header className="topbar club-header staff">
        {brand}
        <nav className="club-nav" aria-label="Secciones">{areas.map(top)}
          {pageAllowed(me.role, '/configuracion') && <Link to="/configuracion" className={path.startsWith('/configuracion') || path.startsWith('/usuarios') ? 'active' : undefined} aria-current={path.startsWith('/configuracion') ? 'page' : undefined}>Configuración</Link>}
        </nav>
        <span className="hd-tools"><SearchButton /><MeButton /></span>
      </header>
      <BottomNav area={area} />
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
  if (path === '/finanzas/caja/pendientes' || path === '/propuestas') return { to: '/', label: 'Inicio' };
  if (path.startsWith('/club/partidos/')) return { to: '/club', label: 'Club' };
  if (path === '/mi-perfil/editar') return { to: '/mi-perfil', label: 'Mi perfil' };
  if (/^\/usuarios\/.+/.test(path)) return { to: '/usuarios', label: 'Usuarios' };
  if (path === '/usuarios' || /^\/configuracion\/.+/.test(path)) return { to: '/configuracion', label: 'Configuración' };
  if (/^\/finanzas\/jugadores\/[^/]+$/.test(path)) return { to: '/finanzas/jugadores', label: 'Jugadores' };
  if (/^\/finanzas\/caja\/.+/.test(path)) return { to: '/finanzas/caja', label: 'Caja' };
  if (path === '/finanzas/deudas') return { to: '/finanzas/jugadores', label: 'Jugadores' };
  if (path === '/finanzas/deudas/nueva') return { to: '/finanzas/deudas', label: 'Deudas' };
  if ((m = /^\/deportivo\/partidos\/([^/]+)\/(editar|mensaje|planilla)$/.exec(path))) return { to: `/deportivo/partidos/${m[1]}`, label: 'Partido' };
  if (/^\/deportivo\/partidos\/[^/]+$/.test(path)) return { to: '/deportivo', label: 'Partidos' };
  if (/^\/deportivo\/entrenador\/.+/.test(path)) return { to: '/deportivo/entrenador', label: 'Entrenador' };
  return null;
}

function SearchButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="search-btn" aria-label="Buscar jugador" onClick={() => setOpen(true)}><SearchIcon /></button>
      {open && <Buscador onClose={() => setOpen(false)} />}
    </>
  );
}

type Item = { to: string; label: string; icon: ReactNode; on: boolean };

/** true mientras se baja por la página (la barra se achica); vuelve a false al subir o al llegar arriba. */
export function useScrollMini(): boolean {
  const [mini, setMini] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const dy = y - last;
        const bottom = window.innerHeight + y >= document.documentElement.scrollHeight - 4;
        if (y < 60) setMini(false);
        else if (dy > 8 && !bottom) setMini(true);
        else if (dy < -8) setMini(false);
        if (Math.abs(dy) > 8 || y < 60) last = y;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, []);
  return mini;
}

/** Barra de abajo en el celular (en el computador queda el menú de arriba). Cada perfil ve solo lo suyo. */
function BottomNav({ area }: { area: Area | null }) {
  const me = useMe();
  const path = useLocation().pathname;
  const [more, setMore] = useState(false);
  const mini = useScrollMini();
  const areas = areasFor(me.role);
  const items: Item[] = [{ to: '/', label: 'Inicio', icon: <HomeIcon />, on: path === '/' }];
  if (me.role === 'contador') {
    items.push(
      { to: '/finanzas', label: 'Cuotas', icon: <CashIcon />, on: path === '/finanzas' || path === '/finanzas/' },
      { to: '/finanzas/jugadores', label: 'Jugadores', icon: <UsersIcon />, on: path.startsWith('/finanzas/jugadores') },
      { to: '/finanzas/caja', label: 'Caja', icon: <ReceiptIcon />, on: path.startsWith('/finanzas/caja') },
    );
  } else {
    if (areas.includes('Plantel')) items.push({ to: '/plantel', label: 'Plantel', icon: <UsersIcon />, on: area === 'Plantel' && !/^\/(nomina|importar)/.test(path) });
    if (areas.includes('Finanzas')) items.push({ to: '/finanzas', label: 'Finanzas', icon: <CashIcon />, on: area === 'Finanzas' });
    if (areas.includes('Deportivo')) items.push({ to: '/deportivo', label: 'Partidos', icon: <BallIcon />, on: area === 'Deportivo' && !path.startsWith('/deportivo/entrenador') });
  }
  const extra: { to: string; label: string; hint?: string; icon: ReactNode }[] = [
    { to: '/deportivo/entrenador', label: 'Entrenador', hint: 'Plantel deportivo y planificar', icon: <WhistleIcon /> },
    { to: '/nomina', label: 'Nómina', icon: <DocIcon /> },
    { to: '/importar', label: 'Importar jugadores', icon: <ImportIcon /> },
    { to: '/configuracion', label: 'Configuración', hint: 'Categorías, liga, cuotas y usuarios', icon: <GearIcon /> },
  ].filter((x) => (me.role !== 'contador' || x.to === '/configuracion') && pageAllowed(me.role, x.to));
  const moreOn = extra.some((x) => path.startsWith(x.to)) || path.startsWith('/usuarios');
  const count = items.length + (extra.length > 0 ? 1 : 0);
  const at = more || moreOn ? items.length : items.findIndex((i) => i.on);
  return (
    <>
      <nav className={`bnav${mini ? ' mini' : ''}`} aria-label="Menú principal" style={{ '--n': count } as React.CSSProperties}>
        {at >= 0 && <span className="bnav-pill" aria-hidden="true" style={{ '--i': at } as React.CSSProperties} />}
        {items.map((i) => (
          <Link key={i.to} to={i.to} className={i.on ? 'on' : undefined} aria-current={i.on ? 'page' : undefined} onClick={() => { if (i.on) window.scrollTo?.({ top: 0, behavior: 'smooth' }); }}>{i.icon}<span>{i.label}</span></Link>
        ))}
        {extra.length > 0 && (
          <button type="button" className={more || moreOn ? 'on' : undefined} onClick={() => setMore(true)}><MoreIcon /><span>Más</span></button>
        )}
      </nav>
      {more && (
        <Sheet title="Más" onClose={() => setMore(false)}>
          <ul className="plain menu-list">
            {extra.map((x) => (
              <li key={x.to}><Link to={x.to} onClick={() => setMore(false)}><span className="mi">{x.icon}</span><span className="grow"><span>{x.label}</span>{x.hint && <small className="muted">{x.hint}</small>}</span></Link></li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
