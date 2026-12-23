import { Hono } from 'hono';
import { callUpdateSchema, matchCreateSchema, matchFieldsSchema, selfCallSchema, sheetSchema, supportSchema } from '../../shared/schemas';
import { createMatch, getMatch, listMatches, loadMatchDetail, matchStats, matchSummary, supportMatches, playerSports } from '../db/matches';
import { fileUrl } from '../db/players';
import { ApiError, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';
import { MB, readFile } from './files';
import { hidesFees, requireCategory } from '../guard';

export const matches = new Hono<AppEnv>();

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

async function requireMatch(db: D1Database, id: string) {
  const m = await getMatch(db, id);
  if (!m) throw new ApiError(404, 'no_encontrado');
  return m;
}

matches.get('/matches/stats', async (c) => {
  const id = c.req.query('categoryId');
  if (!id) throw new ApiError(400, 'datos_invalidos');
  return c.json(await matchStats(c.env.DB, id));
});

matches.get('/matches', async (c) => c.json({ items: await listMatches(c.env, c.var.today, c.req.query('categoryId') || undefined, c.var.user?.role === 'jugador' ? c.var.user.playerId : null) }));

/** Partidos en que el jugador va de apoyo a otra categoría. */
matches.get('/matches/apoyo', async (c) => {
  const me = c.var.user;
  if (!me?.playerId) throw new ApiError(403, 'sin_permiso');
  return c.json({ items: await supportMatches(c.env, c.var.today, me.playerId) });
});

matches.post('/matches', async (c) => {
  const b = await parseBody(c, matchCreateSchema);
  const db = c.env.DB;
  const cat = await db.prepare('SELECT id FROM categories WHERE id=?').bind(b.categoryId).first();
  const season = await db.prepare('SELECT id FROM seasons WHERE is_current=1').first<{ id: string }>();
  if (!cat || !season) throw new ApiError(404, 'no_encontrado');
  const id = await createMatch(db, season.id, b);
  return c.json({ id }, 201);
});

matches.get('/matches/:id', async (c) => {
  const d = await loadMatchDetail(c.env, c.var.today, c.req.param('id'));
  if (!d) throw new ApiError(404, 'no_encontrado');
  requireCategory(c, d.match.categoryId);
  if (hidesFees(c)) d.rows = d.rows.map((r) => ({ ...r, owes: false }));
  return c.json(d);
});

matches.put('/matches/:id', async (c) => {
  const m = await requireMatch(c.env.DB, c.req.param('id'));
  const b = await parseBody(c, matchFieldsSchema);
  await c.env.DB.prepare('UPDATE matches SET match_date=?, rival=?, presentation_time=?, kickoff_time=?, field=?, phrase=?, updated_at=? WHERE id=?')
    .bind(b.date, b.rival, b.presentationTime, b.kickoffTime, b.field, b.phrase, nowIso(), m.id).run();
  return c.json({ ok: true });
});

matches.delete('/matches/:id', async (c) => {
  const m = await requireMatch(c.env.DB, c.req.param('id'));
  const { results } = await c.env.DB.prepare('SELECT file_key FROM match_photos WHERE match_id=?').bind(m.id).all<{ file_key: string }>();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM match_photos WHERE match_id=?').bind(m.id),
    c.env.DB.prepare('DELETE FROM match_plans WHERE match_id=?').bind(m.id),
    c.env.DB.prepare('DELETE FROM match_players WHERE match_id=?').bind(m.id),
    c.env.DB.prepare('DELETE FROM matches WHERE id=?').bind(m.id),
  ]);
  if (c.env.FILES) for (const r of results) await c.env.FILES.delete(r.file_key);
  return c.json({ ok: true });
});

/** Respuesta propia del jugador: su estado en la convocatoria y si todavía puede cambiarlo. */
async function myCall(c: any) {
  const me = c.var.user;
  if (!me?.playerId) throw new ApiError(403, 'sin_permiso');
  const m = await getMatch(c.env.DB, c.req.param('id'));
  if (!m) throw new ApiError(404, 'no_encontrado');
  const detail = await loadMatchDetail(c.env, c.var.today, m.id);
  const row = detail?.rows.find((r) => r.playerId === me.playerId);
  if (!detail || !row) throw new ApiError(404, 'no_convocado');
  const blocked = row.suspended ? 'suspendido' : row.injured ? 'lesionado' : null;
  return { m: detail.match, row, open: !detail.match.played && detail.match.date >= c.var.today && !blocked, blocked, me };
}

/** Partido jugado, como lo ve el jugador. */
matches.get('/matches/:id/resumen', async (c) => {
  const me = c.var.user;
  if (!me?.playerId) throw new ApiError(403, 'sin_permiso');
  const m = await requireMatch(c.env.DB, c.req.param('id'));
  const s = await matchSummary(c.env.DB, m, me.playerId);
  // Puede ver los de sus categorías y aquellos en que jugó de apoyo.
  if (!s.mine) requireCategory(c, m.category_id);
  if (!m.played) throw new ApiError(404, 'no_encontrado');
  return c.json(s);
});

matches.get('/matches/:id/yo', async (c) => {
  const { row, open, blocked } = await myCall(c);
  return c.json({ status: row.status, open, blocked });
});

matches.put('/matches/:id/yo', async (c) => {
  const b = await parseBody(c, selfCallSchema);
  const { m, open, me } = await myCall(c);
  if (!open) throw new ApiError(400, 'respuesta_cerrada');
  await c.env.DB.prepare('UPDATE match_players SET status=? WHERE match_id=? AND player_id=?').bind(b.status, m.id, me.playerId).run();
  return c.json({ ok: true, status: b.status });
});

matches.put('/matches/:id/players/:playerId', async (c) => {
  const { id, playerId } = c.req.param();
  const b = await parseBody(c, callUpdateSchema);
  const row = await c.env.DB.prepare('SELECT status, note FROM match_players WHERE match_id=? AND player_id=?').bind(id, playerId).first<{ status: string; note: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  await c.env.DB.prepare('UPDATE match_players SET status=?, note=? WHERE match_id=? AND player_id=?')
    .bind(b.status ?? row.status, b.note === undefined ? row.note : b.note, id, playerId).run();
  return c.json({ ok: true });
});

matches.delete('/matches/:id/players/:playerId', async (c) => {
  const { id, playerId } = c.req.param();
  const row = await c.env.DB.prepare('SELECT kind FROM match_players WHERE match_id=? AND player_id=?').bind(id, playerId).first<{ kind: string }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  if (row.kind !== 'apoyo') throw new ApiError(400, 'solo_apoyo');
  await c.env.DB.prepare('DELETE FROM match_players WHERE match_id=? AND player_id=?').bind(id, playerId).run();
  return c.json({ ok: true });
});

matches.post('/matches/:id/support', async (c) => {
  const m = await requireMatch(c.env.DB, c.req.param('id'));
  const b = await parseBody(c, supportSchema);
  const p = await c.env.DB.prepare('SELECT id FROM players WHERE id=?').bind(b.playerId).first();
  if (!p) throw new ApiError(404, 'no_encontrado', 'playerId');
  const exists = await c.env.DB.prepare('SELECT 1 FROM match_players WHERE match_id=? AND player_id=?').bind(m.id, b.playerId).first();
  if (exists) throw new ApiError(409, 'ya_esta', 'playerId');
  await c.env.DB.prepare("INSERT INTO match_players (match_id, player_id, kind, note) VALUES (?,?,'apoyo',?)").bind(m.id, b.playerId, b.note).run();
  return c.json({ ok: true }, 201);
});

matches.put('/matches/:id/sheet', async (c) => {
  const m = await requireMatch(c.env.DB, c.req.param('id'));
  const b = await parseBody(c, sheetSchema);
  const db = c.env.DB;
  const ids = [...new Set(b.players.map((p) => p.playerId))];
  if (ids.length) {
    const { results } = await db.prepare(`SELECT id FROM players WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: string }>();
    if (results.length !== ids.length) throw new ApiError(404, 'no_encontrado', 'players');
  }
  const stmts: D1PreparedStatement[] = [
    db.prepare('UPDATE matches SET goals_for=?, goals_against=?, played=1, updated_at=? WHERE id=?').bind(b.goalsFor, b.goalsAgainst, nowIso(), m.id),
    db.prepare('UPDATE match_players SET attended=0, goals=0, yellow=0, red=0, red_games=NULL WHERE match_id=?').bind(m.id),
  ];
  for (const p of b.players) {
    stmts.push(
      db.prepare("INSERT OR IGNORE INTO match_players (match_id, player_id, kind) VALUES (?,?,'apoyo')").bind(m.id, p.playerId),
      db.prepare('UPDATE match_players SET attended=1, goals=?, yellow=?, red=?, red_games=? WHERE match_id=? AND player_id=?')
        .bind(p.goals, p.yellow, p.red ? 1 : 0, p.red ? p.redGames : null, m.id, p.playerId),
    );
  }
  await db.batch(stmts);
  return c.json({ ok: true });
});

const requireStorage = async (c: any, next: () => Promise<void>) => {
  if (!c.env.FILES) return c.json({ error: 'almacenamiento_no_configurado' }, 503);
  return next();
};
matches.use('/matches/:id/photos', requireStorage);
matches.use('/match-photos/:id', requireStorage);

matches.post('/matches/:id/photos', async (c) => {
  const m = await requireMatch(c.env.DB, c.req.param('id'));
  const { file } = await readFile(c, IMAGE_TYPES, 10 * MB);
  const id = uuid();
  const key = `planillas/${m.id}/${id}`;
  await c.env.FILES!.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  await c.env.DB.prepare('INSERT INTO match_photos (id, match_id, file_key, uploaded_at) VALUES (?,?,?,?)').bind(id, m.id, key, nowIso()).run();
  return c.json({ id, url: fileUrl(key) }, 201);
});

matches.delete('/match-photos/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT file_key FROM match_photos WHERE id=?').bind(c.req.param('id')).first<{ file_key: string }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  await c.env.DB.prepare('DELETE FROM match_photos WHERE id=?').bind(c.req.param('id')).run();
  await c.env.FILES!.delete(row.file_key);
  return c.json({ ok: true });
});

matches.get('/players/:id/sports', async (c) => {
  const p = await c.env.DB.prepare('SELECT id FROM players WHERE id=?').bind(c.req.param('id')).first();
  if (!p) throw new ApiError(404, 'no_encontrado');
  return c.json(await playerSports(c.env.DB, c.req.param('id')));
});
