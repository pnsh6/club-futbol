import { Hono } from 'hono';
import { parseLeague, type LeagueData } from '../../shared/league';
import { ApiError } from '../http';
import type { AppEnv } from '../index';

export const league = new Hono<AppEnv>();

const TTL = 30 * 60; // la liga actualiza pocas veces al día

/** Descarga la página (con caché de 30 min en el borde) y la lee. */
async function readLeague(url: string): Promise<LeagueData & { fetchedAt: string }> {
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const key = new Request(`https://league-cache.club/${encodeURIComponent(url)}`);
  const hit = cache && (await cache.match(key));
  if (hit) return hit.json();
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (club-futbol)', accept: 'text/html' } });
  if (!res.ok) throw new ApiError(502, 'liga_no_disponible');
  const data = { ...parseLeague(await res.text()), fetchedAt: new Date().toISOString() };
  if (cache) await cache.put(key, new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${TTL}` } }));
  return data;
}

league.get('/league', async (c) => {
  const id = c.req.query('categoryId');
  if (!id) throw new ApiError(400, 'datos_invalidos');
  const cat = await c.env.DB.prepare('SELECT league_url, league_team FROM categories WHERE id=?').bind(id).first<{ league_url: string | null; league_team: string | null }>();
  if (!cat) throw new ApiError(404, 'no_encontrado');
  if (!cat.league_url) return c.json({ configured: false });
  try {
    const d = await readLeague(cat.league_url);
    return c.json({ configured: true, url: cat.league_url, team: cat.league_team, ...d });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, 'liga_no_disponible');
  }
});
