import { Hono } from 'hono';
import { ApiError } from '../http';
import type { AppEnv } from '../index';

export const rosters = new Hono<AppEnv>();

rosters.get('/rosters', async (c) => {
  const db = c.env.DB;
  const categoryId = c.req.query('categoryId') ?? '';
  const seasonId = c.req.query('seasonId');
  const category = await db.prepare('SELECT id, name FROM categories WHERE id=?').bind(categoryId).first<{ id: string; name: string }>();
  const season = seasonId
    ? await db.prepare('SELECT id, name FROM seasons WHERE id=?').bind(seasonId).first<{ id: string; name: string }>()
    : await db.prepare('SELECT id, name FROM seasons WHERE is_current=1').first<{ id: string; name: string }>();
  if (!category || !season) throw new ApiError(404, 'no_encontrado');
  const { results } = await db
    .prepare(
      `SELECT p.first_names, p.last_names, p.rut, p.birth_date, p.league_registration_no, e.shirt_number, e.role
       FROM enrollments e JOIN players p ON p.id = e.player_id
       WHERE e.category_id = ? AND e.season_id = ? AND p.status <> 'baja'
       ORDER BY e.shirt_number IS NULL, e.shirt_number, p.last_names COLLATE NOCASE, p.first_names COLLATE NOCASE`,
    )
    .bind(category.id, season.id)
    .all<any>();
  return c.json({
    category,
    season,
    rows: results.map((r) => ({
      fullName: `${r.first_names} ${r.last_names}`, rut: r.rut, birthDate: r.birth_date, leagueRegistrationNo: r.league_registration_no, shirtNumber: r.shirt_number, role: r.role,
    })),
  });
});
