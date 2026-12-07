import type { MiddlewareHandler } from 'hono';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { todayInChile } from '../shared/dates';

type Resolver = (teamDomain: string) => JWTVerifyGetKey;

const remoteCache = new Map<string, JWTVerifyGetKey>();
const remoteResolver: Resolver = (teamDomain) => {
  let jwks = remoteCache.get(teamDomain);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
    remoteCache.set(teamDomain, jwks);
  }
  return jwks;
};
let resolver: Resolver = remoteResolver;

/** Solo para pruebas: reemplaza el origen de las claves públicas. */
export function setJwksResolver(r: Resolver | null) {
  resolver = r ?? remoteResolver;
}

/**
 * Exige un JWT válido de Cloudflare Access (header Cf-Access-Jwt-Assertion).
 * Con DEV_AUTH_BYPASS=1 (solo desarrollo local y pruebas) deja pasar y acepta X-Test-Today.
 */
export function accessAuth(): MiddlewareHandler<any> {
  return async (c, next) => {
    const env = c.env ?? {};
    if (env.DEV_AUTH_BYPASS === '1') {
      c.set('userEmail', 'dev@local');
      c.set('today', c.req.header('X-Test-Today') ?? todayInChile());
      return next();
    }
    c.set('today', todayInChile());
    // Modo prueba temporal (OPEN_ACCESS=1): sin login. Quitar cuando Cloudflare Access esté configurado.
    if (env.OPEN_ACCESS === '1') {
      c.set('userEmail', 'sin-login');
      return next();
    }
    const token = c.req.header('Cf-Access-Jwt-Assertion');
    if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return c.json({ error: 'no_autorizado' }, 401);
    try {
      const { payload } = await jwtVerify(token, resolver(env.ACCESS_TEAM_DOMAIN), {
        audience: env.ACCESS_AUD,
        issuer: `https://${env.ACCESS_TEAM_DOMAIN}`,
      });
      c.set('userEmail', String(payload.email ?? ''));
    } catch {
      return c.json({ error: 'no_autorizado' }, 401);
    }
    return next();
  };
}
