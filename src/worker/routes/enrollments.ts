import { Hono } from 'hono';
import { enrollmentsSchema } from '../../shared/schemas';
import type { EnrollmentView, PlayerDetail } from '../../shared/types';
import { ApiError, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';

export const enrollments = new Hono<AppEnv>();

enrollments.put('/players/:id/enrollments', async (c) => {
  const id = c.req.param('id');
  const b = await parseBody(c, enrollmentsSchema);
  const db = c.env.DB;
  if (!(await db.prepare('SELECT 1 FROM players WHERE id=?').bind(id).first())) throw new ApiError(404, 'no_encontrado');
  if (!(await db.prepare('SELECT 1 FROM seasons WHERE id=?').bind(b.seasonId).first())) throw new ApiError(400, 'temporada_invalida', 'seasonId');
  if (b.items.length && b.items.filter((i) => i.role === 'principal').length !== 1) throw new ApiError(400, 'una_principal', 'items');
  const ids = b.items.map((i) => i.categoryId);
  if (new Set(ids).size !== ids.length) throw new ApiError(400, 'categoria_repetida', 'items');
  if (ids.length) {
    const { results } = await db.prepare(`SELECT id FROM categories WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
    if (results.length !== ids.length) throw new ApiError(400, 'categoria_invalida', 'items');
  }
  await db.batch([
    db.prepare('DELETE FROM enrollments WHERE player_id=? AND season_id=?').bind(id, b.seasonId),
    ...b.items.map((i) =>
      db.prepare('INSERT INTO enrollments (id, player_id, category_id, season_id, shirt_number, role) VALUES (?,?,?,?,?,?)')
        .bind(uuid(), id, i.categoryId, b.seasonId, i.shirtNumber, i.role),
    ),
  ]);
  return c.json({ ok: true });
});

export async function playerEnrollments(db: D1Database, playerId: string): Promise<PlayerDetail['enrollments']> {
  const { results } = await db
    .prepare(
      `SELECT e.category_id, c.name AS category_name, e.season_id, s.name AS season_name, s.is_current, e.role, e.shirt_number
       FROM enrollments e JOIN categories c ON c.id = e.category_id JOIN seasons s ON s.id = e.season_id
       WHERE e.player_id = ? ORDER BY s.name DESC, e.role DESC, c.name`,
    )
    .bind(playerId)
    .all<any>();
  const view = (r: any): EnrollmentView => ({
    categoryId: r.category_id, categoryName: r.category_name, seasonId: r.season_id, seasonName: r.season_name, role: r.role, shirtNumber: r.shirt_number,
  });
  const current = results.filter((r) => r.is_current).map(view);
  const history: PlayerDetail['enrollments']['history'] = [];
  for (const r of results.filter((r) => !r.is_current)) {
    let h = history.find((x) => x.seasonId === r.season_id);
    if (!h) history.push((h = { seasonId: r.season_id, seasonName: r.season_name, items: [] }));
    h.items.push(view(r));
  }
  return { current, history };
}
