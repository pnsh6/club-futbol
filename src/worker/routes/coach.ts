import { Hono } from 'hono';
import { z } from 'zod';
import { linesLabel, linesTotal, parseLines, validLines } from '../../shared/formations';
import { coachPlayer, coachSquad, getPlan } from '../db/coach';
import { ApiError, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';
import { requireCategory } from '../guard';

async function requireMatchScope(c: any, id: string) {
  const m = await c.env.DB.prepare('SELECT id, category_id FROM matches WHERE id=?').bind(id).first();
  if (!m) throw new ApiError(404, 'no_encontrado');
  requireCategory(c, m.category_id as string);
}

export const coach = new Hono<AppEnv>();

const lines = z.array(z.number().int()).refine(validLines, { message: 'formacion' });
const planSchema = z.object({
  lines,
  slots: z.array(z.string().min(1).nullable()).max(11),
  notes: z.string().max(2000).nullable(),
});

coach.get('/coach/squad', async (c) => {
  const id = c.req.query('categoryId');
  if (!id) throw new ApiError(400, 'datos_invalidos');
  return c.json(await coachSquad(c.env.DB, id, c.var.today));
});

coach.get('/coach/players/:id', async (c) => {
  const cats = c.var.user.categoryIds;
  if (cats) {
    const { results } = await c.env.DB.prepare(`SELECT e.category_id FROM enrollments e JOIN seasons s ON s.id = e.season_id AND s.is_current = 1 WHERE e.player_id=?`)
      .bind(c.req.param('id')).all<{ category_id: string }>();
    if (!results.some((r) => cats.includes(r.category_id))) throw new ApiError(403, 'sin_permiso');
  }
  const d = await coachPlayer(c.env.DB, c.var.today, c.req.param('id'));
  if (!d) throw new ApiError(404, 'no_encontrado');
  return c.json(d);
});

coach.get('/matches/:id/plan', async (c) => {
  await requireMatchScope(c, c.req.param('id'));
  return c.json({ plan: await getPlan(c.env.DB, c.req.param('id')) });
});

coach.put('/matches/:id/plan', async (c) => {
  const id = c.req.param('id');
  const db = c.env.DB;
  await requireMatchScope(c, id);
  const b = await parseBody(c, planSchema);
  if (b.slots.length !== linesTotal(b.lines)) throw new ApiError(400, 'datos_invalidos', 'slots');
  const ids = b.slots.filter((x): x is string => Boolean(x));
  if (new Set(ids).size !== ids.length) throw new ApiError(400, 'repetido', 'slots');
  if (ids.length) {
    const { results } = await db.prepare(`SELECT player_id FROM match_players WHERE match_id=? AND player_id IN (${ids.map(() => '?').join(',')})`).bind(id, ...ids).all();
    if (results.length !== ids.length) throw new ApiError(400, 'no_convocado', 'slots');
  }
  await db.prepare(`INSERT INTO match_plans (match_id, lines, slots, notes, updated_at) VALUES (?,?,?,?,?)
                    ON CONFLICT(match_id) DO UPDATE SET lines=excluded.lines, slots=excluded.slots, notes=excluded.notes, updated_at=excluded.updated_at`)
    .bind(id, linesLabel(b.lines), JSON.stringify(b.slots), b.notes?.trim() || null, nowIso()).run();
  return c.json({ ok: true });
});

coach.get('/formations', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, lines FROM formations ORDER BY created_at').all<{ id: string; lines: string }>();
  return c.json({ items: results.map((r) => ({ id: r.id, lines: parseLines(r.lines) ?? [] })) });
});

coach.post('/formations', async (c) => {
  const b = await parseBody(c, z.object({ lines }));
  const label = linesLabel(b.lines);
  const ex = await c.env.DB.prepare('SELECT id FROM formations WHERE lines=?').bind(label).first<{ id: string }>();
  if (ex) return c.json({ id: ex.id });
  const id = uuid();
  await c.env.DB.prepare('INSERT INTO formations (id, lines, created_at) VALUES (?,?,?)').bind(id, label, nowIso()).run();
  return c.json({ id }, 201);
});

coach.delete('/formations/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM formations WHERE id=?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});
