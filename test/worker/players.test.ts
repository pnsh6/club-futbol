import { describe, expect, it } from 'vitest';
import { api, createPlayer, playerPayload } from './helpers';

const guardian = { name: 'María Soto', phone: '+56922222222', relation: 'Madre' };

describe('ficha del jugador', () => {
  it('crea con RUT con puntos y lo guarda normalizado, activo y con un período abierto', async () => {
    const r = await api('/api/players', { method: 'POST', json: playerPayload({ rut: '12.345.678-5', joinedOn: '2025-02-01' }) });
    expect(r.status).toBe(201);
    const g = await api(`/api/players/${r.data.id}`);
    expect(g.status).toBe(200);
    expect(g.data.player.rut).toBe('12345678-5');
    expect(g.data.player.status).toBe('activo');
    expect(g.data.periods).toEqual([expect.objectContaining({ joinedOn: '2025-02-01', leftOn: null })]);
    expect(g.data.fee).toEqual({ status: 'sin_informacion' });
    expect(g.data.enrollments).toEqual({ current: [], history: [] });
    expect(g.data.documents).toEqual([]);
    expect(g.data.player.age).toBe(28);

    const dup = await api('/api/players', { method: 'POST', json: playerPayload({ rut: '123456785' }) });
    expect(dup.status).toBe(409);
    expect(dup.data.error).toBe('rut_duplicado');
  });

  it('guarda instagram normalizado y rechaza uno inválido', async () => {
    const r = await api('/api/players', { method: 'POST', json: playerPayload({ instagram: 'https://instagram.com/juan.perez/' }) });
    expect(r.status).toBe(201);
    const g = await api(`/api/players/${r.data.id}`);
    expect(g.data.player.instagram).toBe('juan.perez');
    const bad = await api('/api/players', { method: 'POST', json: playerPayload({ instagram: 'juan perez' }) });
    expect(bad.status).toBe(400);
  });

  it('guarda la profesión u oficio', async () => {
    const r = await api('/api/players', { method: 'POST', json: playerPayload({ profession: '  Electricista ' }) });
    expect(r.status).toBe(201);
    const g = await api(`/api/players/${r.data.id}`);
    expect(g.data.player.profession).toBe('Electricista');
  });

  it('guarda el apodo', async () => {
    const r = await api('/api/players', { method: 'POST', json: playerPayload({ nickname: ' Cheo ' }) });
    expect(r.status).toBe(201);
    const g = await api(`/api/players/${r.data.id}`);
    expect(g.data.player.nickname).toBe('Cheo');
    const n = await api('/api/players', { method: 'POST', json: playerPayload() });
    expect((await api(`/api/players/${n.data.id}`)).data.player.nickname).toBeNull();
  });

  it('rechaza RUT inválido', async () => {
    const r = await api('/api/players', { method: 'POST', json: playerPayload({ rut: '12.345.678-4' }) });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('rut_invalido');
  });

  it('exige apoderado para menores', async () => {
    const a = await api('/api/players', { method: 'POST', json: playerPayload({ birthDate: '2010-03-01' }) });
    expect(a.status).toBe(400);
    expect(a.data.error).toBe('apoderado_requerido');
    const b = await api('/api/players', { method: 'POST', json: playerPayload({ birthDate: '2010-03-01', guardians: [guardian] }) });
    expect(b.status).toBe(201);
  });

  it('quien cumplió 18 hoy no necesita apoderado', async () => {
    const r = await api('/api/players', { method: 'POST', json: playerPayload({ birthDate: '2008-12-07' }), today: '2026-12-07' });
    expect(r.status).toBe(201);
  });

  it('valida posiciones', async () => {
    const a = await api('/api/players', { method: 'POST', json: playerPayload({ primaryPosition: 'DC', secondaryPositions: ['DC'] }) });
    expect(a.status).toBe(400);
    expect(a.data.error).toBe('posicion_repetida');
    const b = await api('/api/players', { method: 'POST', json: playerPayload({ primaryPosition: 'XX' }) });
    expect(b.status).toBe(400);
    expect(b.data.error).toBe('posicion_invalida');
  });

  it('no permite borrar jugadores', async () => {
    const id = await createPlayer();
    const r = await api(`/api/players/${id}`, { method: 'DELETE' });
    expect([404, 405]).toContain(r.status);
    expect((await api(`/api/players/${id}`)).status).toBe(200);
  });

  it('edita datos y reemplaza apoderados', async () => {
    const id = await createPlayer();
    const p = playerPayload({ phone: '+56933333333', guardians: [guardian] });
    delete (p as any).joinedOn;
    const u = await api(`/api/players/${id}`, { method: 'PUT', json: { ...p, rut: (await api(`/api/players/${id}`)).data.player.rut } });
    expect(u.status).toBe(200);
    const g = await api(`/api/players/${id}`);
    expect(g.data.player.phone).toBe('+56933333333');
    expect(g.data.guardians).toEqual([expect.objectContaining({ name: 'María Soto', relation: 'Madre' })]);
  });

  it('jugador inexistente → 404', async () => {
    expect((await api('/api/players/nope')).status).toBe(404);
  });
});
