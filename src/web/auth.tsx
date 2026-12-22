import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { areasFor, canUse, type Me, type Role } from '../shared/access';
import { api, ApiFailure } from './api';
import Ingresar, { CrearClave } from './pages/Ingresar';
import { Cargando } from './components/Cargando';

/** Usuario por defecto fuera del proveedor (pruebas de componentes): super usuario. */
const DEFAULT_ME: Me = { id: 'local', name: 'Fran', role: 'admin', categoryIds: null, playerId: null };
const MeContext = createContext<{ me: Me; logout: () => void }>({ me: DEFAULT_ME, logout: () => {} });

export const useMe = () => useContext(MeContext).me;
export const useLogout = () => useContext(MeContext).logout;

/** ¿Puede escribir en esta ruta de la API? Para mostrar u ocultar botones. */
export function useCan(method: 'POST' | 'PUT' | 'DELETE', apiPath: string): boolean {
  return canUse(useMe().role, method, apiPath);
}

/** ¿Puede el perfil abrir esta página de la app? */
export function pageAllowed(role: Role, path: string): boolean {
  if (role === 'admin') return true;
  const areas = areasFor(role);
  if (role === 'jugador') return path === '/club' || /^\/club\/partidos\/[^/]+$/.test(path) || path === '/mi-perfil' || path === '/mi-perfil/editar';
  if (role === 'pf' && path.endsWith('/planificar')) return false;
  if (role === 'dt' || role === 'pf') return path.startsWith('/deportivo/entrenador');
  if (path.startsWith('/usuarios') || path.startsWith('/deportivo/configuracion') || path.startsWith('/configuracion/liga')) return false;
  if (path === '/configuracion') return areas.length > 0;
  if (path.startsWith('/configuracion/cuotas')) return areas.includes('Finanzas');
  if (path.startsWith('/configuracion/categorias')) return areas.includes('Plantel');
  if (path.startsWith('/finanzas')) return areas.includes('Finanzas');
  if (path.startsWith('/deportivo')) return areas.includes('Deportivo');
  if (path === '/club' || path.startsWith('/club/') || path.startsWith('/mi-perfil')) return false;
  if (path === '/') return true;
  if (role === 'directorio' && /(\/nuevo|\/editar|\/planilla|^\/importar)$/.test(path)) return false;
  return areas.includes('Plantel');
}

type State = { kind: 'cargando' } | { kind: 'fuera' } | { kind: 'clave'; me: Me } | { kind: 'dentro'; me: Me } | { kind: 'error' };

/** Muestra el ingreso hasta que haya sesión; después la app con el usuario en contexto. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>({ kind: 'cargando' });
  const load = () =>
    api.auth.me().then(
      (r) => setS(r.needsPin ? { kind: 'clave', me: r.me } : { kind: 'dentro', me: r.me }),
      (e) => setS(e instanceof ApiFailure && e.status === 401 ? { kind: 'fuera' } : { kind: 'error' }),
    );
  useEffect(() => {
    load();
    const out = () => setS({ kind: 'fuera' });
    window.addEventListener('club:sin-sesion', out);
    return () => window.removeEventListener('club:sin-sesion', out);
  }, []);
  const logout = () => { api.auth.logout().finally(() => { setS({ kind: 'fuera' }); window.history.replaceState(null, '', '/'); }); };

  if (s.kind === 'cargando') return <main><Cargando /></main>;
  if (s.kind === 'error') return <main className="login"><p className="muted">No se pudo conectar. <button className="link" onClick={load}>Reintentar</button></p></main>;
  if (s.kind === 'fuera') return <Ingresar onDone={(needsPin, me) => setS(needsPin ? { kind: 'clave', me } : { kind: 'dentro', me })} />;
  if (s.kind === 'clave') return <CrearClave me={s.me} onDone={(me) => setS({ kind: 'dentro', me })} />;
  return <MeContext.Provider value={{ me: s.me, logout }}>{children}</MeContext.Provider>;
}

/** Fija el usuario sin pasar por el ingreso (pruebas). */
export function WithMe({ me, children }: { me: Me; children: ReactNode }) {
  return <MeContext.Provider value={{ me, logout: () => {} }}>{children}</MeContext.Provider>;
}
