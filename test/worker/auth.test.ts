import { describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const sid = (res: Response) => /sid=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1];

async function newStaff(role = 'secretario', extra: Record<string, unknown> = {}) {
  const { nextRut } = await import('./helpers');
  const rut = nextRut();
  const r = await api('/api/users', { method: 'POST', json: { name: 'Pablo Rojas', rut, phone: '+56911112222', role, ...extra } });
  expect(r.status).toBe(201);
  return { id: r.data.id as string, rut, code: r.data.code as string };
}

async function login(rut: string, secret: string, remember = false) {
  return api('/api/auth/login', { method: 'POST', json: { rut, secret, remember }, cookie: 'x=1' });
}

describe('ingreso con RUT + código + clave', () => {
  it('primer ingreso con código → crear clave → entra con la clave', async () => {
    const u = await newStaff();
    const first = await login(u.rut.replace('-', ''), u.code);
    expect(first.status).toBe(200);
    expect(first.data.needsPin).toBe(true);
    const setup = `sid=${sid(first.res)}`;
    // con sesión de "crear clave" no puede usar el resto
    expect((await api('/api/players', { cookie: setup })).status).toBe(401);
    expect((await api('/api/me', { cookie: setup })).data.needsPin).toBe(true);
    // staff: clave fácil rechazada
    expect((await api('/api/auth/pin', { method: 'POST', json: { pin: '1234' }, cookie: setup })).data.error).toBe('clave_facil');
    const ok = await api('/api/auth/pin', { method: 'POST', json: { pin: '4829', remember: true }, cookie: setup });
    expect(ok.status).toBe(200);
    expect(ok.res.headers.get('set-cookie')).toContain('Max-Age=7776000');
    const full = `sid=${sid(ok.res)}`;
    const me = await api('/api/me', { cookie: full });
    expect(me.data.me).toMatchObject({ role: 'secretario', name: 'Pablo Rojas' });
    expect(me.data.needsPin).toBe(false);
    // la sesión de "crear clave" ya no sirve
    expect((await api('/api/me', { cookie: setup })).status).toBe(401);
    // entrar otra vez con RUT con puntos + clave
    const again = await login(u.rut.replace(/^(\d{2})(\d{3})(\d{3})/, '$1.$2.$3'), '4829');
    expect(again.data.needsPin).toBe(false);
    expect(again.res.headers.get('set-cookie')).toContain('HttpOnly');
    expect(again.res.headers.get('set-cookie')).not.toContain('Max-Age');
  });

  it('el jugador puede usar una clave fácil', async () => {
    const pid = await createPlayer();
    const g = await api(`/api/players/${pid}/access`, { method: 'POST' });
    const p = await api(`/api/players/${pid}`);
    const first = await login(p.data.player.rut, g.data.code);
    const r = await api('/api/auth/pin', { method: 'POST', json: { pin: '1234' }, cookie: `sid=${sid(first.res)}` });
    expect(r.status).toBe(200);
    expect(r.data.me).toMatchObject({ role: 'jugador', playerId: pid });
  });

  it('clave mala → 401; RUT inválido → 400', async () => {
    const u = await newStaff();
    expect((await login(u.rut, '999999')).status).toBe(401);
    expect((await login('12.345.678-0', '1234')).data.error).toBe('rut_invalido');
  });

  it('salir borra la sesión', async () => {
    const u = await newStaff();
    const first = await login(u.rut, u.code);
    const setup = `sid=${sid(first.res)}`;
    const ok = await api('/api/auth/pin', { method: 'POST', json: { pin: '4829' }, cookie: setup });
    const full = `sid=${sid(ok.res)}`;
    expect((await api('/api/auth/logout', { method: 'POST', cookie: full })).status).toBe(200);
    expect((await api('/api/me', { cookie: full })).status).toBe(401);
  });

  it('usuario desactivado pierde la sesión', async () => {
    const u = await newStaff('directorio');
    const first = await login(u.rut, u.code);
    const ok = await api('/api/auth/pin', { method: 'POST', json: { pin: '4829' }, cookie: `sid=${sid(first.res)}` });
    const full = `sid=${sid(ok.res)}`;
    expect((await api('/api/players', { cookie: full })).status).toBe(200);
    await api(`/api/users/${u.id}`, { method: 'PUT', json: { name: 'Pablo Rojas', phone: null, role: 'directorio', categoryIds: [], active: false } });
    expect((await api('/api/players', { cookie: full })).status).toBe(401);
  });

  it('cookie inválida → 401 aunque esté el modo de pruebas', async () => {
    expect((await api('/api/players', { cookie: 'sid=nada' })).status).toBe(401);
  });
});

describe('cambiar mi clave', () => {
  it('pide la clave actual, rechaza fácil o igual y luego entra con la nueva', async () => {
    const u = await newStaff();
    const first = await login(u.rut, u.code);
    const setup = `sid=${sid(first.res)}`;
    // durante "crear clave" no se puede usar
    expect((await api('/api/auth/cambiar-clave', { method: 'POST', json: { current: '0000', pin: '4829' }, cookie: setup })).status).toBe(401);
    const ok = await api('/api/auth/pin', { method: 'POST', json: { pin: '4829' }, cookie: setup });
    const full = `sid=${sid(ok.res)}`;
    const change = (current: string, pin: string) => api('/api/auth/cambiar-clave', { method: 'POST', json: { current, pin }, cookie: full });
    expect((await change('1111', '5837')).data.error).toBe('clave_actual');
    expect((await change('4829', '4829')).data.error).toBe('clave_igual');
    expect((await change('4829', '1234')).data.error).toBe('clave_facil');
    expect((await change('4829', '5837')).status).toBe(200);
    expect((await login(u.rut, '4829')).status).toBe(401);
    expect((await login(u.rut, '5837')).status).toBe(200);
  });
});
