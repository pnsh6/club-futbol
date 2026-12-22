import type { Context, MiddlewareHandler } from 'hono';
import { canUse, type Me } from '../shared/access';
import { ApiError } from './http';

/** Rutas que reciben ?categoryId= y que un perfil con categorías limitadas solo puede pedir con una suya. */
const BY_CATEGORY = /^\/(matches|matches\/stats|league|coach\/squad)$/;

/** Aplica la tabla de permisos de src/shared/access.ts a cada llamada de la API. */
export function guard(): MiddlewareHandler<any> {
  return async (c, next) => {
    const path = c.req.path.replace(/^\/api/, '');
    if (path.startsWith('/auth/')) return next();
    const user = c.var.user as Me | undefined;
    if (!user) return c.json({ error: 'no_autorizado' }, 401);
    // El jugador ve su propia ficha, sus cuotas y sus partidos, y edita sus datos de contacto.
    const own = user.role === 'jugador' && user.playerId && (
      (c.req.method === 'GET' && new RegExp(`^/players/${user.playerId}(/(fees|sports))?$`).test(path))
      || (c.req.method === 'PUT' && new RegExp(`^/players/${user.playerId}/self(-photo)?$`).test(path)));
    if (!own && !canUse(user.role, c.req.method, path)) return c.json({ error: 'sin_permiso' }, 403);
    if (user.categoryIds && BY_CATEGORY.test(path)) {
      const cat = c.req.query('categoryId');
      if (!cat || !user.categoryIds.includes(cat)) return c.json({ error: 'sin_permiso' }, 403);
    }
    return next();
  };
}

/** Lanza 403 si el usuario tiene categorías limitadas y esta no es una de ellas. */
export function requireCategory(c: Context<any>, categoryId: string | null | undefined) {
  const cats = (c.var.user as Me).categoryIds;
  if (cats && (!categoryId || !cats.includes(categoryId))) throw new ApiError(403, 'sin_permiso');
}

/** DT, PF y jugador nunca reciben datos de cuotas. */
export const hidesFees = (c: Context<any>) => ['dt', 'pf', 'jugador'].includes((c.var.user as Me).role);
