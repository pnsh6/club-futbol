import type { Me, Role } from '../../shared/access';
import { DUMMY_HASH, hashSecret, randomDigits, randomToken, sha256Hex, verifySecret } from '../crypto';
import { nowIso, uuid } from '../http';

export const INVITE_DAYS = 7;
export const SOFT_LOCK_FAILS = 5;
export const SOFT_LOCK_MIN = 15;
export const HARD_LOCK_FAILS = 10;
export const REMEMBER_DAYS = 90;
export const SESSION_HOURS = 12;
export const SETUP_MINUTES = 30;

export type UserRow = {
  id: string; name: string; rut: string; phone: string | null; role: Role; player_id: string | null; active: number;
  pin_hash: string | null; invite_hash: string | null; invite_expires_at: string | null;
  failed_count: number; locked_until: string | null; last_login_at: string | null; created_at: string; updated_at: string;
};

const iso = (ms: number) => new Date(ms).toISOString();

export async function userByRut(db: D1Database, rut: string) {
  return db.prepare('SELECT * FROM users WHERE rut=?').bind(rut).first<UserRow>();
}
export async function userById(db: D1Database, id: string) {
  return db.prepare('SELECT * FROM users WHERE id=?').bind(id).first<UserRow>();
}
export async function userByPlayer(db: D1Database, playerId: string) {
  return db.prepare('SELECT * FROM users WHERE player_id=?').bind(playerId).first<UserRow>();
}

export async function insertUser(db: D1Database, u: { name: string; rut: string; phone: string | null; role: Role; playerId?: string | null; categoryIds?: string[] }): Promise<string> {
  const id = uuid();
  const now = nowIso();
  await db.batch([
    db.prepare('INSERT INTO users (id, name, rut, phone, role, player_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id, u.name, u.rut, u.phone, u.role, u.playerId ?? null, now, now),
    ...(u.categoryIds ?? []).map((c) => db.prepare('INSERT INTO user_categories (user_id, category_id) VALUES (?,?)').bind(id, c)),
  ]);
  return id;
}

export async function dropSessions(db: D1Database, userId: string) {
  await db.prepare('DELETE FROM sessions WHERE user_id=?').bind(userId).run();
}

/** Nuevo código de 6 números: borra la clave, desbloquea y cierra sus sesiones. Devuelve el código en claro (solo para enviarlo). */
export async function issueInvite(db: D1Database, userId: string, now = Date.now()): Promise<string> {
  const code = randomDigits(6);
  await db.prepare('UPDATE users SET invite_hash=?, invite_expires_at=?, pin_hash=NULL, failed_count=0, locked_until=NULL, updated_at=? WHERE id=?')
    // Código de un solo uso y corta vida: hash liviano (permite dar acceso a todo el plantel en una llamada).
    .bind(await hashSecret(code, 1), iso(now + INVITE_DAYS * 86400_000), nowIso(), userId).run();
  await dropSessions(db, userId);
  return code;
}

export type LoginResult =
  | { ok: true; user: UserRow; needsPin: boolean }
  | { ok: false; error: 'credenciales' | 'bloqueado' | 'bloqueado_temporal'; until?: string };

/** Valida RUT + clave (4 números) o código de invitación (6), con bloqueo por intentos. */
export async function checkLogin(db: D1Database, rut: string, secret: string, now = Date.now()): Promise<LoginResult> {
  const u = await userByRut(db, rut);
  if (!u || !u.active) {
    await verifySecret(secret, DUMMY_HASH);
    return { ok: false, error: 'credenciales' };
  }
  if (u.failed_count >= HARD_LOCK_FAILS) return { ok: false, error: 'bloqueado' };
  if (u.locked_until && u.locked_until > iso(now)) return { ok: false, error: 'bloqueado_temporal', until: u.locked_until };

  let ok = false;
  let needsPin = false;
  if (/^\d{6}$/.test(secret)) {
    if (u.invite_hash && u.invite_expires_at && u.invite_expires_at > iso(now)) {
      ok = await verifySecret(secret, u.invite_hash);
      needsPin = ok;
    }
  } else if (/^\d{4}$/.test(secret)) {
    ok = await verifySecret(secret, u.pin_hash);
  }
  if (!ok) {
    const fails = u.failed_count + 1;
    const hard = fails >= HARD_LOCK_FAILS;
    const lock = !hard && fails % SOFT_LOCK_FAILS === 0 ? iso(now + SOFT_LOCK_MIN * 60_000) : null;
    await db.prepare('UPDATE users SET failed_count=?, locked_until=? WHERE id=?').bind(fails, lock, u.id).run();
    if (hard) return { ok: false, error: 'bloqueado' };
    if (lock) return { ok: false, error: 'bloqueado_temporal', until: lock };
    return { ok: false, error: 'credenciales' };
  }
  await db.prepare(`UPDATE users SET failed_count=0, locked_until=NULL, last_login_at=?${needsPin ? ', invite_hash=NULL, invite_expires_at=NULL' : ''} WHERE id=?`)
    .bind(iso(now), u.id).run();
  return { ok: true, user: u, needsPin };
}

export async function setPin(db: D1Database, userId: string, pin: string) {
  await db.prepare('UPDATE users SET pin_hash=?, updated_at=? WHERE id=?').bind(await hashSecret(pin), nowIso(), userId).run();
}

/** Crea la sesión y devuelve el token para la cookie. */
export async function createSession(db: D1Database, userId: string, kind: 'full' | 'setup', remember: boolean, now = Date.now()): Promise<string> {
  const token = randomToken();
  const ms = kind === 'setup' ? SETUP_MINUTES * 60_000 : remember ? REMEMBER_DAYS * 86400_000 : SESSION_HOURS * 3600_000;
  await db.prepare('INSERT INTO sessions (id, user_id, kind, expires_at, created_at) VALUES (?,?,?,?,?)')
    .bind(await sha256Hex(token), userId, kind, iso(now + ms), iso(now)).run();
  return token;
}

export async function endSession(db: D1Database, token: string) {
  await db.prepare('DELETE FROM sessions WHERE id=?').bind(await sha256Hex(token)).run();
}

/** Usuario de una sesión vigente (y activo). */
export async function sessionUser(db: D1Database, token: string, now = Date.now()): Promise<{ user: UserRow; kind: 'full' | 'setup' } | null> {
  const row = await db.prepare(`SELECT u.*, s.kind AS s_kind FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id=? AND s.expires_at > ? AND u.active = 1`).bind(await sha256Hex(token), iso(now)).first<UserRow & { s_kind: 'full' | 'setup' }>();
  if (!row) return null;
  const { s_kind, ...user } = row;
  return { user, kind: s_kind };
}

/** Datos del usuario para la app: categorías que ve (null = todas). La del jugador: su principal primero. */
export async function toMe(db: D1Database, u: Pick<UserRow, 'id' | 'name' | 'role' | 'player_id'>): Promise<Me> {
  let categoryIds: string[] | null = null;
  if (u.role === 'dt' || u.role === 'pf') {
    const { results } = await db.prepare('SELECT category_id FROM user_categories WHERE user_id=?').bind(u.id).all<{ category_id: string }>();
    categoryIds = results.map((r) => r.category_id);
  } else if (u.role === 'jugador') {
    const { results } = await db.prepare(`SELECT e.category_id FROM enrollments e JOIN seasons s ON s.id = e.season_id AND s.is_current = 1
      WHERE e.player_id=? ORDER BY e.role = 'principal' DESC`).bind(u.player_id).all<{ category_id: string }>();
    categoryIds = results.map((r) => r.category_id);
  }
  return { id: u.id, name: u.name, role: u.role, categoryIds, playerId: u.player_id };
}
