import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Me, Role } from '../shared/access';
import { todayInChile } from '../shared/dates';
import { sessionUser, toMe } from './db/users';

export const COOKIE = 'sid';
const PUBLIC = new Set(['/api/auth/login', '/api/auth/logout']);
/** Con sesión "setup" (entró con código, falta crear la clave) solo puede esto. */
const SETUP_ONLY = new Set(['/api/auth/pin', '/api/me']);

/**
 * Sesión propia de la app (cookie `sid`). Deja en `c.var.user` quién es.
 * Con DEV_AUTH_BYPASS=1 (solo desarrollo local y pruebas) acepta X-Test-Today y, si no hay cookie,
 * entra como el perfil de X-Test-Role (por defecto super usuario), con X-Test-Categories y X-Test-Player.
 */
export function sessionAuth(): MiddlewareHandler<any> {
  return async (c, next) => {
    const env = c.env ?? {};
    const dev = env.DEV_AUTH_BYPASS === '1';
    c.set('today', (dev && c.req.header('X-Test-Today')) || todayInChile());
    c.set('setup', false);
    if (PUBLIC.has(c.req.path)) return next();

    const token = getCookie(c, COOKIE);
    if (token) {
      const s = await sessionUser(env.DB, token);
      if (s) {
        if (s.kind === 'setup' && !SETUP_ONLY.has(c.req.path)) return c.json({ error: 'falta_clave' }, 401);
        const me = await toMe(env.DB, s.user);
        c.set('user', me);
        c.set('setup', s.kind === 'setup');
        c.set('userEmail', me.name);
        return next();
      }
    }
    if (dev && !token) {
      const role = (c.req.header('X-Test-Role') ?? 'admin') as Role;
      const cats = c.req.header('X-Test-Categories');
      const me: Me = { id: 'dev', name: 'dev@local', role, categoryIds: cats != null ? cats.split(',').filter(Boolean) : null, playerId: c.req.header('X-Test-Player') ?? null };
      c.set('user', me);
      c.set('userEmail', me.name);
      return next();
    }
    return c.json({ error: 'no_autorizado' }, 401);
  };
}
