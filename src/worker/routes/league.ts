import { Hono } from 'hono';
import { z } from 'zod';
import { initialName } from '../../shared/names';
import { ApiError, parseBody } from '../http';
import type { AppEnv } from '../index';
import { getLeagueSettings, readLeagueTable, syncLeague } from '../league-sync';
import { CURRENT_SEASON, resolveSeason, saveSeasonCategory } from '../db/season-categories';

export const league = new Hono<AppEnv>();

const leagueUrl = z.string().trim().max(300).transform((v) => v || null)
  .refine((v) => v === null || /^https:\/\/(www\.)?liganorte\.cl\//.test(v), { message: 'liga' }).nullable();

const settingsSchema = z.object({
  name: z.string().trim().min(1).max(80),
  siteUrl: z.string().trim().max(200).refine((v) => /^https:\/\//.test(v)),
  autoDaily: z.boolean(), importFixture: z.boolean(), importResults: z.boolean(), importStats: z.boolean(), importSanctions: z.boolean(),
});
const seriesSchema = z.object({ leagueUrl, leagueTeam: z.string().trim().max(80).transform((v) => v || null).nullable() });
const nameSchema = z.object({ categoryId: z.string().min(1), leagueName: z.string().min(1).max(120), playerId: z.string().min(1).nullable() });

league.get('/league', async (c) => {
  const id = c.req.query('categoryId');
  if (!id) throw new ApiError(400, 'datos_invalidos');
  const cat = await c.env.DB.prepare(`SELECT sc.league_url, sc.league_team FROM categories c
                                      LEFT JOIN season_categories sc ON sc.category_id = c.id AND sc.season_id = ${CURRENT_SEASON} WHERE c.id=?`)
    .bind(id).first<{ league_url: string | null; league_team: string | null }>();
  if (!cat) throw new ApiError(404, 'no_encontrado');
  if (!cat.league_url) return c.json({ configured: false });
  try {
    return c.json({ configured: true, url: cat.league_url, team: cat.league_team, ...(await readLeagueTable(cat.league_url)) });
  } catch {
    throw new ApiError(502, 'liga_no_disponible');
  }
});

/** Todo lo de Deportivo > Configuración. */
league.get('/league/settings', async (c) => {
  const db = c.env.DB;
  const settings = await getLeagueSettings(db);
  const { results: cats } = await db.prepare(`SELECT c.id, c.name, sc.league_url, sc.league_team, r.ran_at, r.ok, r.info FROM categories c
                                              JOIN season_categories sc ON sc.category_id = c.id AND sc.season_id = ${CURRENT_SEASON} AND sc.active=1
                                              LEFT JOIN league_runs r ON r.category_id = c.id ORDER BY c.sort, c.name`).all<any>();
  const { results: names } = await db.prepare(`SELECT n.category_id, n.league_name, n.player_id, n.auto, p.first_names, p.last_names, c.name AS category_name,
                                                      s.goals, s.yellows
                                               FROM league_names n JOIN categories c ON c.id = n.category_id
                                               LEFT JOIN players p ON p.id = n.player_id
                                               LEFT JOIN league_player_stats s ON s.category_id = n.category_id AND s.league_name = n.league_name
                                               ORDER BY n.player_id IS NOT NULL, c.sort, n.league_name`).all<any>();
  return c.json({
    settings,
    categories: cats.map((r) => ({ id: r.id, name: r.name, leagueUrl: r.league_url, leagueTeam: r.league_team, lastRun: r.ran_at ? { at: r.ran_at, ok: Boolean(r.ok), ...JSON.parse(r.info) } : null })),
    names: names.map((r) => ({ categoryId: r.category_id, categoryName: r.category_name, leagueName: r.league_name, playerId: r.player_id, auto: Boolean(r.auto && r.player_id),
      playerName: r.player_id ? initialName(r.first_names, r.last_names) : null, goals: r.goals ?? 0, yellows: r.yellows ?? 0 })),
  });
});

league.put('/league/settings', async (c) => {
  const b = await parseBody(c, settingsSchema);
  await c.env.DB.prepare('UPDATE league_settings SET name=?, site_url=?, auto_daily=?, import_fixture=?, import_results=?, import_stats=?, import_sanctions=? WHERE id=1')
    .bind(b.name, b.siteUrl, +b.autoDaily, +b.importFixture, +b.importResults, +b.importStats, +b.importSanctions).run();
  return c.json({ ok: true });
});

league.put('/league/series/:categoryId', async (c) => {
  const b = await parseBody(c, seriesSchema);
  const id = c.req.param('categoryId');
  if (!(await c.env.DB.prepare('SELECT 1 FROM categories WHERE id=?').bind(id).first())) throw new ApiError(404, 'no_encontrado');
  const seasonId = await resolveSeason(c.env.DB);
  if (!seasonId) throw new ApiError(400, 'temporada_invalida');
  await saveSeasonCategory(c.env.DB, seasonId, id, b);
  return c.json({ ok: true });
});

league.put('/league/names', async (c) => {
  const b = await parseBody(c, nameSchema);
  const db = c.env.DB;
  if (b.playerId && !(await db.prepare('SELECT id FROM players WHERE id=?').bind(b.playerId).first())) throw new ApiError(404, 'no_encontrado');
  const r = await db.prepare('UPDATE league_names SET player_id=?, auto=0 WHERE category_id=? AND league_name=?').bind(b.playerId, b.categoryId, b.leagueName).run();
  if (!r.meta.changes) throw new ApiError(404, 'no_encontrado');
  return c.json({ ok: true });
});

league.post('/league/sync', async (c) => c.json({ items: await syncLeague(c.env, c.var.today, undefined, c.req.query('categoryId') || undefined) }));
