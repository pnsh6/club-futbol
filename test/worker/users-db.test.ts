import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { checkLogin, createSession, insertUser, grantAllPlayers, issueInvite, sessionUser, setPin } from '../../src/worker/db/users';
import { countQueries, createPlayer, nextRut } from './helpers';

const db = () => env.DB;
const T0 = Date.parse('2026-12-10T12:00:00Z');

async function newUser() {
  const rut = nextRut();
  const id = await insertUser(db(), { name: 'Ana', rut, phone: null, role: 'secretario' });
  return { id, rut };
}

describe('código de invitación', () => {
  it('sirve una sola vez y pide crear clave', async () => {
    const { id, rut } = await newUser();
    const code = await issueInvite(db(), id, T0);
    expect(code).toMatch(/^\d{6}$/);
    const r = await checkLogin(db(), rut, code, T0);
    expect(r).toMatchObject({ ok: true, needsPin: true });
    expect((await checkLogin(db(), rut, code, T0)).ok).toBe(false);
  });
  it('vence a los 7 días', async () => {
    const { id, rut } = await newUser();
    const code = await issueInvite(db(), id, T0);
    expect((await checkLogin(db(), rut, code, T0 + 7 * 86400_000 + 1000)).ok).toBe(false);
  });
  it('un código nuevo borra la clave y las sesiones', async () => {
    const { id, rut } = await newUser();
    await setPin(db(), id, '4829');
    const token = await createSession(db(), id, 'full', true, T0);
    await issueInvite(db(), id, T0);
    expect((await checkLogin(db(), rut, '4829', T0)).ok).toBe(false);
    expect(await sessionUser(db(), token, T0)).toBeNull();
  });
});

describe('clave y bloqueo', () => {
  it('entra con la clave', async () => {
    const { id, rut } = await newUser();
    await setPin(db(), id, '4829');
    expect(await checkLogin(db(), rut, '4829', T0)).toMatchObject({ ok: true, needsPin: false });
  });
  it('5 fallos → 15 minutos; 10 → bloqueado hasta código nuevo; acierto reinicia', async () => {
    const { id, rut } = await newUser();
    await setPin(db(), id, '4829');
    for (let i = 0; i < 4; i++) expect(await checkLogin(db(), rut, '0000', T0)).toMatchObject({ error: 'credenciales' });
    expect(await checkLogin(db(), rut, '0000', T0)).toMatchObject({ error: 'bloqueado_temporal' });
    expect(await checkLogin(db(), rut, '4829', T0 + 60_000)).toMatchObject({ error: 'bloqueado_temporal' });
    const later = T0 + 16 * 60_000;
    for (let i = 0; i < 4; i++) await checkLogin(db(), rut, '0000', later);
    expect(await checkLogin(db(), rut, '0000', later)).toMatchObject({ error: 'bloqueado' });
    expect(await checkLogin(db(), rut, '4829', later + 86400_000)).toMatchObject({ error: 'bloqueado' });
    const code = await issueInvite(db(), id, later);
    expect(await checkLogin(db(), rut, code, later)).toMatchObject({ ok: true });
  });
  it('un acierto reinicia los fallos', async () => {
    const { id, rut } = await newUser();
    await setPin(db(), id, '4829');
    for (let i = 0; i < 4; i++) await checkLogin(db(), rut, '0000', T0);
    expect((await checkLogin(db(), rut, '4829', T0)).ok).toBe(true);
    for (let i = 0; i < 4; i++) expect(await checkLogin(db(), rut, '0000', T0)).toMatchObject({ error: 'credenciales' });
  });
  it('intentos simultáneos cuentan uno por uno', async () => {
    const { id, rut } = await newUser();
    await setPin(db(), id, '4829');
    const rs = await Promise.all(Array.from({ length: 20 }, () => checkLogin(db(), rut, '0000', T0)));
    expect(rs.filter((r) => !r.ok && r.error === 'credenciales')).toHaveLength(4);
    expect(await checkLogin(db(), rut, '4829', T0)).toMatchObject({ error: 'bloqueado_temporal' });
    const u = await db().prepare('SELECT failed_count FROM users WHERE id=?').bind(id).first<{ failed_count: number }>();
    expect(u!.failed_count).toBe(5);
  });
  it('RUT inexistente o usuario inactivo → credenciales', async () => {
    expect(await checkLogin(db(), '1-9', '1234', T0)).toMatchObject({ error: 'credenciales' });
    const { id, rut } = await newUser();
    await setPin(db(), id, '4829');
    await db().prepare('UPDATE users SET active=0 WHERE id=?').bind(id).run();
    expect(await checkLogin(db(), rut, '4829', T0)).toMatchObject({ error: 'credenciales' });
  });
});

describe('sesiones', () => {
  it('vence según recordar', async () => {
    const { id } = await newUser();
    const short = await createSession(db(), id, 'full', false, T0);
    const long = await createSession(db(), id, 'full', true, T0);
    const t = T0 + 13 * 3600_000;
    expect(await sessionUser(db(), short, t)).toBeNull();
    expect((await sessionUser(db(), long, t))?.user.id).toBe(id);
  });
});

describe('dar acceso a todos', () => {
  it('usa las mismas consultas con muchos jugadores y cada código sirve', async () => {
    const ruts: Record<string, string> = {};
    for (let i = 0; i < 20; i++) { const rut = nextRut(); ruts[await createPlayer({ rut })] = rut; }
    const q = countQueries(db());
    const items = await grantAllPlayers(q.db, T0);
    expect(q.count()).toBe(2);
    const mine = items.filter((i) => ruts[i.playerId]);
    expect(mine).toHaveLength(20);
    for (const i of mine) expect(await checkLogin(db(), ruts[i.playerId], i.code, T0)).toMatchObject({ ok: true, needsPin: true });
    expect(await grantAllPlayers(db(), T0)).toEqual([]);
  });
});
