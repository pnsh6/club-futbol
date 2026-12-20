import { describe, expect, it } from 'vitest';
import { api } from './helpers';

describe('catálogo', () => {
  it('lista 10 posiciones ordenadas, la primera AR', async () => {
    const { status, data } = await api('/api/positions');
    expect(status).toBe(200);
    expect(data.items).toHaveLength(10);
    expect(data.items[0].code).toBe('AR');
  });

  it('crea categorías y rechaza nombres repetidos o vacíos', async () => {
    const a = await api('/api/categories', { method: 'POST', json: { name: 'Sub-17', kind: 'serie' } });
    expect(a.status).toBe(201);
    const b = await api('/api/categories', { method: 'POST', json: { name: 'Sub-17', kind: 'serie' } });
    expect(b.status).toBe(409);
    const c = await api('/api/categories', { method: 'POST', json: { name: '', kind: 'serie' } });
    expect(c.status).toBe(400);
  });

  it('edita una categoría', async () => {
    const a = await api('/api/categories', { method: 'POST', json: { name: 'Escuela', kind: 'escuela' } });
    const u = await api(`/api/categories/${a.data.id}`, { method: 'PUT', json: { name: 'Escuela de fútbol', kind: 'escuela', birthYearFrom: 2014, birthYearTo: 2018 } });
    expect(u.status).toBe(200);
    const list = await api('/api/categories');
    expect(list.data.items.find((c: any) => c.id === a.data.id).name).toBe('Escuela de fútbol');
  });

  it('cambia la temporada actual', async () => {
    const s = await api('/api/seasons', { method: 'POST', json: { name: '2028' } });
    expect(s.status).toBe(201);
    const r = await api(`/api/seasons/${s.data.id}/current`, { method: 'POST' });
    expect(r.status).toBe(200);
    const list = await api('/api/seasons');
    const current = list.data.items.filter((x: any) => x.isCurrent);
    expect(current.map((x: any) => x.name)).toEqual(['2028']);
  });

  it('edita una posición', async () => {
    const r = await api('/api/positions/VM', { method: 'PUT', json: { name: 'Volante mixto (interior)', active: true } });
    expect(r.status).toBe(200);
    const list = await api('/api/positions');
    expect(list.data.items.find((p: any) => p.code === 'VM').name).toBe('Volante mixto (interior)');
  });
});

describe('categorías del club', () => {
  it('vienen las 6 categorías en orden de edad y Primera adulta inactiva', async () => {
    const r = await api('/api/categories');
    const active = r.data.items.filter((c: any) => c.active).map((c: any) => c.name);
    expect(active.slice(0, 6)).toEqual(['Formativo', 'Junior', 'Senior', 'Súper Senior', 'Dorados', 'Diamante']);
    expect(r.data.items.find((c: any) => c.id === 'cat-primera').active).toBe(false);
  });
  it('guarda la página de la liga solo si viene, y solo de liganorte.cl', async () => {
    const a = await api('/api/categories', { method: 'POST', json: { name: 'Liga X', kind: 'adulta', leagueUrl: 'https://liganorte.cl/homepage/dorados-a/', leagueTeam: 'AGUILAS DORADOS' } });
    expect(a.status).toBe(201);
    const get = async () => (await api('/api/categories')).data.items.find((x: any) => x.id === a.data.id);
    expect(await get()).toMatchObject({ leagueUrl: 'https://liganorte.cl/homepage/dorados-a/', leagueTeam: 'AGUILAS DORADOS' });
    await api(`/api/categories/${a.data.id}`, { method: 'PUT', json: { name: 'Liga X', kind: 'adulta' } });
    expect((await get()).leagueUrl).toBe('https://liganorte.cl/homepage/dorados-a/');
    expect((await api(`/api/categories/${a.data.id}`, { method: 'PUT', json: { name: 'Liga X', kind: 'adulta', leagueUrl: 'https://evil.example/x' } })).status).toBe(400);
    await api(`/api/categories/${a.data.id}`, { method: 'PUT', json: { name: 'Liga X', kind: 'adulta', leagueUrl: '', leagueTeam: '' } });
    expect(await get()).toMatchObject({ leagueUrl: null, leagueTeam: null });
    const ss = (await api('/api/categories')).data.items.find((x: any) => x.id === 'cat-super-senior');
    expect(ss).toMatchObject({ leagueUrl: 'https://liganorte.cl/homepage/super-sr-a/', leagueTeam: 'AGUILAS SSR' });
  });
});

describe('categorías por temporada', () => {
  it('una temporada nueva parte igual que la actual y luego se configura aparte', async () => {
    const s = (await api('/api/seasons', { method: 'POST', json: { name: '2030' } })).data.id;
    const cats = async (seasonId?: string) => (await api(`/api/categories${seasonId ? `?seasonId=${seasonId}` : ''}`)).data.items;
    const ssNext = (await cats(s)).find((c: any) => c.id === 'cat-super-senior');
    expect(ssNext).toMatchObject({ active: true, leagueUrl: 'https://liganorte.cl/homepage/super-sr-a/', leagueTeam: 'AGUILAS SSR' });

    // Súper Senior baja a la serie B y Diamante no juega en 2030.
    const base = { name: 'Súper Senior', kind: 'adulta', seasonId: s, leagueUrl: 'https://liganorte.cl/homepage/super-sr-b/', leagueTeam: 'AGUILAS SSR' };
    expect((await api('/api/categories/cat-super-senior', { method: 'PUT', json: base })).status).toBe(200);
    expect((await api('/api/categories/cat-diamante', { method: 'PUT', json: { name: 'Diamante', kind: 'adulta', seasonId: s, active: false } })).status).toBe(200);

    const next = await cats(s);
    expect(next.find((c: any) => c.id === 'cat-super-senior').leagueUrl).toBe('https://liganorte.cl/homepage/super-sr-b/');
    expect(next.find((c: any) => c.id === 'cat-diamante').active).toBe(false);
    // La temporada actual no cambia.
    const now = await cats();
    expect(now.find((c: any) => c.id === 'cat-super-senior').leagueUrl).toBe('https://liganorte.cl/homepage/super-sr-a/');
    expect(now.find((c: any) => c.id === 'cat-diamante').active).toBe(true);
    expect((await api('/api/categories?seasonId=nope')).status).toBe(400);
  });

  it('la configuración de la liga muestra solo las categorías que juegan la temporada actual', async () => {
    const off = (await api('/api/categories', { method: 'POST', json: { name: 'Veteranos', kind: 'adulta', active: false } })).data.id;
    const st = (await api('/api/league/settings')).data;
    expect(st.categories.map((c: any) => c.id)).not.toContain(off);
    expect(st.categories.map((c: any) => c.id)).toContain('cat-super-senior');
  });
});
