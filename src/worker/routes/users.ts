import { Hono } from 'hono';
import { z } from 'zod';
import { PICKS_CATEGORIES, type Role } from '../../shared/access';
import { normalizeRut } from '../../shared/rut';
import { dropSessions, insertUser, issueInvite, userById, userByPlayer, userByRut, type UserRow } from '../db/users';
import { ApiError, isUniqueViolation, nowIso, parseBody } from '../http';
import type { AppEnv } from '../index';

/** Administración › Usuarios y acceso de jugadores. Solo super usuario (lo exige la tabla de permisos). */
export const users = new Hono<AppEnv>();

export type UserView = {
  id: string; name: string; rut: string; phone: string | null; role: Role; categoryIds: string[]; active: boolean;
  lastLoginAt: string | null; hasPin: boolean; invitePending: boolean;
};
export type AccessCode = { code: string; name: string; phone: string | null };

const STAFF_ROLE = z.enum(['admin', 'secretario', 'directorio', 'contador', 'dt', 'pf']);
const userSchema = z.object({
  name: z.string().trim().min(1).max(120),
  rut: z.string().min(1).max(20),
  phone: z.string().trim().max(30).nullable().optional(),
  role: STAFF_ROLE,
  categoryIds: z.array(z.string()).default([]),
});
const updateSchema = userSchema.omit({ rut: true }).extend({ active: z.boolean() });

async function categoriesOf(db: D1Database): Promise<Map<string, string[]>> {
  const { results } = await db.prepare('SELECT user_id, category_id FROM user_categories').all<{ user_id: string; category_id: string }>();
  const m = new Map<string, string[]>();
  for (const r of results) m.set(r.user_id, [...(m.get(r.user_id) ?? []), r.category_id]);
  return m;
}

const view = (u: UserRow, cats: string[]): UserView => ({
  id: u.id, name: u.name, rut: u.rut, phone: u.phone, role: u.role, categoryIds: cats, active: Boolean(u.active),
  lastLoginAt: u.last_login_at, hasPin: Boolean(u.pin_hash), invitePending: Boolean(u.invite_hash),
});

async function checkCategories(db: D1Database, role: Role, ids: string[]) {
  if (!PICKS_CATEGORIES(role)) return [];
  if (!ids.length) throw new ApiError(400, 'categoria_requerida', 'categoryIds');
  const { results } = await db.prepare(`SELECT id FROM categories WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  if (results.length !== new Set(ids).size) throw new ApiError(400, 'datos_invalidos', 'categoryIds');
  return [...new Set(ids)];
}

users.get('/users', async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(`SELECT * FROM users WHERE role <> 'jugador' ORDER BY name`).all<UserRow>();
  const cats = await categoriesOf(db);
  const counts = await db.prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM users u WHERE u.player_id = p.id AND u.active = 1) THEN 1 ELSE 0 END) AS with_access
    FROM players p WHERE p.status <> 'baja'`).first<{ total: number; with_access: number | null }>();
  return c.json({
    items: results.map((u) => view(u, cats.get(u.id) ?? [])),
    players: { total: counts?.total ?? 0, withAccess: counts?.with_access ?? 0 },
  });
});

users.post('/users', async (c) => {
  const b = await parseBody(c, userSchema);
  const db = c.env.DB;
  const rut = normalizeRut(b.rut);
  if (!rut) throw new ApiError(400, 'rut_invalido', 'rut');
  const categoryIds = await checkCategories(db, b.role, b.categoryIds);
  const existing = await userByRut(db, rut);
  if (existing) throw new ApiError(409, existing.role === 'jugador' ? 'rut_es_jugador' : 'usuario_duplicado', 'rut');
  let id: string;
  try {
    id = await insertUser(db, { name: b.name, rut, phone: b.phone || null, role: b.role, categoryIds });
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'usuario_duplicado', 'rut');
    throw e;
  }
  const code = await issueInvite(db, id);
  return c.json({ id, code, name: b.name, phone: b.phone || null } satisfies AccessCode & { id: string }, 201);
});

users.put('/users/:id', async (c) => {
  const b = await parseBody(c, updateSchema);
  const db = c.env.DB;
  const u = await userById(db, c.req.param('id'));
  if (!u || u.role === 'jugador') throw new ApiError(404, 'no_encontrado');
  if (u.id === c.var.user.id && (!b.active || b.role !== 'admin')) throw new ApiError(400, 'no_a_ti_mismo');
  const categoryIds = await checkCategories(db, b.role, b.categoryIds);
  await db.batch([
    db.prepare('UPDATE users SET name=?, phone=?, role=?, active=?, updated_at=? WHERE id=?').bind(b.name, b.phone || null, b.role, b.active ? 1 : 0, nowIso(), u.id),
    db.prepare('DELETE FROM user_categories WHERE user_id=?').bind(u.id),
    ...categoryIds.map((cat) => db.prepare('INSERT INTO user_categories (user_id, category_id) VALUES (?,?)').bind(u.id, cat)),
  ]);
  if (!b.active || b.role !== u.role) await dropSessions(db, u.id);
  return c.json({ ok: true });
});

users.post('/users/:id/code', async (c) => {
  const db = c.env.DB;
  const u = await userById(db, c.req.param('id'));
  if (!u) throw new ApiError(404, 'no_encontrado');
  if (!u.active) throw new ApiError(409, 'usuario_inactivo');
  return c.json({ code: await issueInvite(db, u.id), name: u.name, phone: u.phone } satisfies AccessCode);
});

// --- Acceso de jugadores (desde la ficha) ---

type PlayerRow = { id: string; rut: string; first_names: string; last_names: string; phone: string | null; status: string };
const playerName = (p: PlayerRow) => `${p.first_names} ${p.last_names}`;

export type PlayerAccess = { state: 'sin_acceso' | 'pendiente' | 'activo' | 'staff'; lastLoginAt: string | null };

async function requirePlayer(db: D1Database, id: string) {
  const p = await db.prepare('SELECT id, rut, first_names, last_names, phone, status FROM players WHERE id=?').bind(id).first<PlayerRow>();
  if (!p) throw new ApiError(404, 'no_encontrado');
  return p;
}

users.get('/players/:id/access', async (c) => {
  const db = c.env.DB;
  const p = await requirePlayer(db, c.req.param('id'));
  const staff = await userByRut(db, p.rut);
  if (staff && staff.role !== 'jugador' && staff.active) return c.json({ state: 'staff', lastLoginAt: staff.last_login_at } satisfies PlayerAccess);
  const u = await userByPlayer(db, p.id);
  if (!u || !u.active) return c.json({ state: 'sin_acceso', lastLoginAt: null } satisfies PlayerAccess);
  return c.json({ state: u.pin_hash ? 'activo' : 'pendiente', lastLoginAt: u.last_login_at } satisfies PlayerAccess);
});

/** Da acceso (o reenvía el código) a un jugador. Devuelve el código para enviarlo por WhatsApp. */
async function grantPlayer(db: D1Database, p: PlayerRow): Promise<AccessCode> {
  if (p.status === 'baja') throw new ApiError(409, 'jugador_de_baja');
  let u = await userByPlayer(db, p.id);
  if (!u) {
    const byRut = await userByRut(db, p.rut);
    if (byRut) throw new ApiError(409, 'ya_es_usuario');
    const id = await insertUser(db, { name: playerName(p), rut: p.rut, phone: p.phone, role: 'jugador', playerId: p.id });
    u = (await userById(db, id))!;
  } else {
    await db.prepare('UPDATE users SET active=1, name=?, rut=?, phone=?, updated_at=? WHERE id=?').bind(playerName(p), p.rut, p.phone, nowIso(), u.id).run();
  }
  return { code: await issueInvite(db, u.id), name: playerName(p), phone: p.phone };
}

users.post('/players/:id/access', async (c) => {
  const db = c.env.DB;
  return c.json(await grantPlayer(db, await requirePlayer(db, c.req.param('id'))));
});

users.delete('/players/:id/access', async (c) => {
  const db = c.env.DB;
  const p = await requirePlayer(db, c.req.param('id'));
  const u = await userByPlayer(db, p.id);
  if (u) {
    await db.prepare('UPDATE users SET active=0, updated_at=? WHERE id=?').bind(nowIso(), u.id).run();
    await dropSessions(db, u.id);
  }
  return c.json({ ok: true });
});

/** Da acceso a todos los jugadores activos que aún no lo tienen. */
users.post('/players/access/bulk', async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(`SELECT p.id, p.rut, p.first_names, p.last_names, p.phone, p.status FROM players p
    WHERE p.status <> 'baja'
      AND NOT EXISTS (SELECT 1 FROM users u WHERE u.player_id = p.id AND u.active = 1)
      AND NOT EXISTS (SELECT 1 FROM users u WHERE u.rut = p.rut AND u.role <> 'jugador')
    ORDER BY p.last_names, p.first_names`).all<PlayerRow>();
  const items: (AccessCode & { playerId: string })[] = [];
  for (const p of results) items.push({ playerId: p.id, ...(await grantPlayer(db, p)) });
  return c.json({ items });
});
