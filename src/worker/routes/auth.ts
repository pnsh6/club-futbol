import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { isEasyPin } from '../../shared/access';
import { normalizeRut } from '../../shared/rut';
import { COOKIE } from '../auth';
import { checkLogin, createSession, endSession, REMEMBER_DAYS, setPin, toMe, userById } from '../db/users';
import { ApiError, parseBody } from '../http';
import type { AppEnv } from '../index';

export const auth = new Hono<AppEnv>();

function putCookie(c: Context, token: string, remember: boolean) {
  setCookie(c, COOKIE, token, {
    httpOnly: true, secure: true, sameSite: 'Lax', path: '/',
    ...(remember ? { maxAge: REMEMBER_DAYS * 86400 } : {}),
  });
}

const loginSchema = z.object({ rut: z.string().min(1).max(20), secret: z.string().max(10), remember: z.boolean().default(false) });

auth.post('/auth/login', async (c) => {
  const b = await parseBody(c, loginSchema);
  const rut = normalizeRut(b.rut);
  if (!rut) throw new ApiError(400, 'rut_invalido', 'rut');
  const r = await checkLogin(c.env.DB, rut, b.secret.trim());
  if (!r.ok) throw new ApiError(r.error === 'credenciales' ? 401 : 423, r.error, undefined, r.until ? { until: r.until } : undefined);
  const token = await createSession(c.env.DB, r.user.id, r.needsPin ? 'setup' : 'full', b.remember);
  putCookie(c, token, b.remember && !r.needsPin);
  return c.json({ needsPin: r.needsPin, me: await toMe(c.env.DB, r.user) });
});

const pinSchema = z.object({ pin: z.string().regex(/^\d{4}$/), remember: z.boolean().default(false) });

auth.post('/auth/pin', async (c) => {
  const b = await parseBody(c, pinSchema);
  const me = c.var.user;
  if (!c.var.setup || !me) throw new ApiError(403, 'sin_permiso');
  if (me.role !== 'jugador' && isEasyPin(b.pin)) throw new ApiError(400, 'clave_facil', 'pin');
  const user = await userById(c.env.DB, me.id);
  if (!user) throw new ApiError(401, 'no_autorizado');
  await setPin(c.env.DB, user.id, b.pin);
  const old = getCookie(c, COOKIE);
  if (old) await endSession(c.env.DB, old);
  putCookie(c, await createSession(c.env.DB, user.id, 'full', b.remember), b.remember);
  return c.json({ me: await toMe(c.env.DB, user) });
});

const changeSchema = z.object({ current: z.string().regex(/^\d{4}$/), pin: z.string().regex(/^\d{4}$/) });

/** Cambiar la propia clave: pide la actual (cuenta como intento de ingreso, con el mismo bloqueo). */
auth.post('/auth/cambiar-clave', async (c) => {
  const b = await parseBody(c, changeSchema);
  const me = c.var.user;
  if (!me || c.var.setup) throw new ApiError(401, 'no_autorizado');
  const user = await userById(c.env.DB, me.id);
  if (!user) throw new ApiError(401, 'no_autorizado');
  const r = await checkLogin(c.env.DB, user.rut, b.current);
  if (!r.ok) throw new ApiError(r.error === 'credenciales' ? 400 : 423, r.error === 'credenciales' ? 'clave_actual' : r.error, 'current', r.until ? { until: r.until } : undefined);
  if (b.pin === b.current) throw new ApiError(400, 'clave_igual', 'pin');
  if (me.role !== 'jugador' && isEasyPin(b.pin)) throw new ApiError(400, 'clave_facil', 'pin');
  await setPin(c.env.DB, user.id, b.pin);
  return c.json({ ok: true });
});

auth.post('/auth/logout', async (c) => {
  const token = getCookie(c, COOKIE);
  if (token) await endSession(c.env.DB, token);
  deleteCookie(c, COOKIE, { path: '/', secure: true });
  return c.json({ ok: true });
});

auth.get('/me', (c) => c.json({ me: c.var.user, needsPin: c.var.setup }));
