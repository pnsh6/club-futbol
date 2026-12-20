import { Hono } from 'hono';
import { categorySchema, positionSchema, seasonSchema } from '../../shared/schemas';
import type { AppEnv } from '../index';
import { ApiError, isUniqueViolation, parseBody, uuid } from '../http';
import { categoriesForSeason, copySeasonCategories, resolveSeason, saveSeasonCategory } from '../db/season-categories';

export const catalog = new Hono<AppEnv>();

const toCategory = (r: any) => ({
  id: r.id, name: r.name, kind: r.kind, birthYearFrom: r.birth_year_from, birthYearTo: r.birth_year_to, active: !!r.active,
  minAge: r.min_age ?? null, maxAge: r.max_age ?? null, exceptionSlots: r.exception_slots ?? 0, senioritySlots: r.seniority_slots ?? 0,
  seniorityYears: r.seniority_years ?? 3, maxPlayers: r.max_players ?? null,
  leagueUrl: r.league_url ?? null, leagueTeam: r.league_team ?? null,
});

const ruleValues = (b: any) => [b.minAge, b.maxAge, b.exceptionSlots, b.senioritySlots, b.seniorityYears, b.maxPlayers];

/** Si juega y la serie se guardan por temporada (la actual si no se indica). La liga solo se toca si el cuerpo la trae. */
async function saveSeason(db: D1Database, id: string, b: { seasonId?: string; active?: boolean; leagueUrl?: string | null; leagueTeam?: string | null }) {
  const seasonId = await resolveSeason(db, b.seasonId);
  if (!seasonId) {
    if (b.seasonId) throw new ApiError(400, 'temporada_invalida', 'seasonId');
    return;
  }
  await saveSeasonCategory(db, seasonId, id, b);
}

/** ?seasonId= elige la temporada (por defecto la actual): active = juega esa temporada. */
catalog.get('/categories', async (c) => {
  const seasonId = c.req.query('seasonId');
  if (seasonId && !(await resolveSeason(c.env.DB, seasonId))) throw new ApiError(400, 'temporada_invalida', 'seasonId');
  return c.json({ items: (await categoriesForSeason(c.env.DB, seasonId)).map(toCategory) });
});

catalog.post('/categories', async (c) => {
  const b = await parseBody(c, categorySchema);
  const id = uuid();
  try {
    await c.env.DB.prepare('INSERT INTO categories (id, name, kind, birth_year_from, birth_year_to, min_age, max_age, exception_slots, seniority_slots, seniority_years, max_players) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id, b.name, b.kind, b.birthYearFrom, b.birthYearTo, ...ruleValues(b)).run();
    await saveSeason(c.env.DB, id, { ...b, active: b.active ?? true });
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'nombre_duplicado', 'name');
    throw e;
  }
  return c.json({ id }, 201);
});

catalog.put('/categories/:id', async (c) => {
  const b = await parseBody(c, categorySchema);
  try {
    const r = await c.env.DB.prepare('UPDATE categories SET name=?, kind=?, birth_year_from=?, birth_year_to=?, min_age=?, max_age=?, exception_slots=?, seniority_slots=?, seniority_years=?, max_players=? WHERE id=?')
      .bind(b.name, b.kind, b.birthYearFrom, b.birthYearTo, ...ruleValues(b), c.req.param('id')).run();
    if (!r.meta.changes) throw new ApiError(404, 'no_encontrado');
    await saveSeason(c.env.DB, c.req.param('id'), b);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'nombre_duplicado', 'name');
    throw e;
  }
  return c.json({ ok: true });
});

catalog.get('/seasons', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM seasons ORDER BY name DESC').all<any>();
  return c.json({ items: results.map((r) => ({ id: r.id, name: r.name, isCurrent: !!r.is_current })) });
});

catalog.post('/seasons', async (c) => {
  const b = await parseBody(c, seasonSchema);
  const id = uuid();
  try {
    await c.env.DB.prepare('INSERT INTO seasons (id, name, is_current) VALUES (?,?,0)').bind(id, b.name).run();
    const from = await resolveSeason(c.env.DB);
    if (from) await copySeasonCategories(c.env.DB, from, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'nombre_duplicado', 'name');
    throw e;
  }
  return c.json({ id }, 201);
});

catalog.post('/seasons/:id/current', async (c) => {
  const id = c.req.param('id');
  const exists = await c.env.DB.prepare('SELECT 1 FROM seasons WHERE id=?').bind(id).first();
  if (!exists) throw new ApiError(404, 'no_encontrado');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE seasons SET is_current=0 WHERE is_current=1'),
    c.env.DB.prepare('UPDATE seasons SET is_current=1 WHERE id=?').bind(id),
  ]);
  return c.json({ ok: true });
});

const toPosition = (r: any) => ({ code: r.code, name: r.name, x: r.x, y: r.y, sort: r.sort, active: !!r.active });

catalog.get('/positions', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM positions ORDER BY sort').all();
  return c.json({ items: results.map(toPosition) });
});

catalog.post('/positions', async (c) => {
  const b = await parseBody(c, positionSchema);
  if (!b.code || b.x === undefined || b.y === undefined) throw new ApiError(400, 'datos_invalidos');
  const max = await c.env.DB.prepare('SELECT COALESCE(MAX(sort),0) AS m FROM positions').first<{ m: number }>();
  try {
    await c.env.DB.prepare('INSERT INTO positions (code, name, x, y, sort, active) VALUES (?,?,?,?,?,?)')
      .bind(b.code.toUpperCase(), b.name, b.x, b.y, b.sort ?? (max?.m ?? 0) + 1, b.active ? 1 : 0).run();
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'codigo_duplicado', 'code');
    throw e;
  }
  return c.json({ code: b.code.toUpperCase() }, 201);
});

catalog.put('/positions/:code', async (c) => {
  const b = await parseBody(c, positionSchema);
  const cur = await c.env.DB.prepare('SELECT * FROM positions WHERE code=?').bind(c.req.param('code')).first<any>();
  if (!cur) throw new ApiError(404, 'no_encontrado');
  await c.env.DB.prepare('UPDATE positions SET name=?, x=?, y=?, sort=?, active=? WHERE code=?')
    .bind(b.name, b.x ?? cur.x, b.y ?? cur.y, b.sort ?? cur.sort, b.active ? 1 : 0, cur.code).run();
  return c.json({ ok: true });
});
