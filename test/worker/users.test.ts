import { describe, expect, it } from 'vitest';
import { api, createPlayer, nextRut } from './helpers';

describe('usuarios (super usuario)', () => {
  it('crea un DT con sus categorías y devuelve su código', async () => {
    const rut = nextRut();
    const r = await api('/api/users', { method: 'POST', json: { name: 'Rodrigo Díaz', rut, phone: '+56976543210', role: 'dt', categoryIds: ['cat-super-senior'] } });
    expect(r.status).toBe(201);
    expect(r.data.code).toMatch(/^\d{6}$/);
    const list = await api('/api/users');
    expect(list.data.items.find((u: any) => u.id === r.data.id)).toMatchObject({ role: 'dt', categoryIds: ['cat-super-senior'], invitePending: true, hasPin: false, active: true });
  });
  it('DT sin categoría o RUT repetido → error', async () => {
    const rut = nextRut();
    expect((await api('/api/users', { method: 'POST', json: { name: 'X', rut, role: 'dt', categoryIds: [] } })).data.error).toBe('categoria_requerida');
    await api('/api/users', { method: 'POST', json: { name: 'X', rut, role: 'contador' } });
    expect((await api('/api/users', { method: 'POST', json: { name: 'Y', rut, role: 'contador' } })).status).toBe(409);
  });
  it('no se puede crear un usuario "jugador" a mano', async () => {
    expect((await api('/api/users', { method: 'POST', json: { name: 'X', rut: nextRut(), role: 'jugador' } })).status).toBe(400);
  });
  it('reenviar código', async () => {
    const r = await api('/api/users', { method: 'POST', json: { name: 'Ana', rut: nextRut(), role: 'secretario' } });
    const again = await api(`/api/users/${r.data.id}/code`, { method: 'POST' });
    expect(again.data.code).toMatch(/^\d{6}$/);
    expect(again.data.name).toBe('Ana');
  });
  it('solo el super usuario administra usuarios', async () => {
    expect((await api('/api/users', { as: { role: 'secretario' } })).status).toBe(403);
    expect((await api('/api/players/x/access', { method: 'POST', as: { role: 'secretario' } })).status).toBe(403);
  });
});

describe('acceso de jugadores', () => {
  it('dar, reenviar y quitar acceso', async () => {
    const pid = await createPlayer();
    expect((await api(`/api/players/${pid}/access`)).data.state).toBe('sin_acceso');
    const g = await api(`/api/players/${pid}/access`, { method: 'POST' });
    expect(g.data).toMatchObject({ name: 'Juan Andrés Pérez Soto', phone: '+56911111111' });
    expect((await api(`/api/players/${pid}/access`)).data.state).toBe('pendiente');
    expect((await api(`/api/players/${pid}/access`, { method: 'POST' })).data.code).toMatch(/^\d{6}$/);
    await api(`/api/players/${pid}/access`, { method: 'DELETE' });
    expect((await api(`/api/players/${pid}/access`)).data.state).toBe('sin_acceso');
  });
  it('jugador que ya es staff entra con su perfil de staff', async () => {
    const rut = nextRut();
    const pid = await createPlayer({ rut });
    await api('/api/users', { method: 'POST', json: { name: 'Juan', rut, role: 'secretario' } });
    expect((await api(`/api/players/${pid}/access`)).data.state).toBe('staff');
    expect((await api(`/api/players/${pid}/access`, { method: 'POST' })).data.error).toBe('ya_es_usuario');
  });
  it('dar acceso a todos crea códigos solo para los que no tienen', async () => {
    const a = await createPlayer();
    await api(`/api/players/${a}/access`, { method: 'POST' });
    const b = await createPlayer();
    const r = await api('/api/players/access/bulk', { method: 'POST' });
    const ids = r.data.items.map((i: any) => i.playerId);
    expect(ids).toContain(b);
    expect(ids).not.toContain(a);
    const list = await api('/api/users');
    expect(list.data.players.withAccess).toBeGreaterThanOrEqual(2);
    expect(list.data.items.every((u: any) => u.role !== 'jugador')).toBe(true);
  });
});
