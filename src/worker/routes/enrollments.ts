import { Hono } from 'hono';
import { seniorityMonths } from '../../shared/dates';
import { checkEligibility, seasonYear, type CategoryRule, type Eligibility } from '../../shared/eligibility';
import { enrollmentsSchema } from '../../shared/schemas';
import type { EnrollmentView, PlayerDetail } from '../../shared/types';
import { loadPlayerFees } from '../db/fees';
import { ApiError, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';

export const enrollments = new Hono<AppEnv>();

/** Quien debe cuotas de temporadas anteriores no puede entrar a una temporada nueva. */
async function assertNoPriorDebt(db: D1Database, playerId: string, seasonId: string, year: number | null, today: string) {
  if (year === null) return;
  const already = await db.prepare('SELECT 1 FROM enrollments WHERE player_id=? AND season_id=? LIMIT 1').bind(playerId, seasonId).first();
  if (already) return;
  const data = (await loadPlayerFees(db, [playerId], today)).get(playerId);
  const amount = (data?.seasons ?? [])
    .filter((s) => s.year < year)
    .flatMap((s) => s.months ?? [])
    .filter((m) => m.state === 'vencido' || m.state === 'pendiente' || m.state === 'abonado')
    .reduce((a, m) => a + m.due, 0);
  if (amount > 0) throw new ApiError(409, 'deuda_pendiente', 'items', { amount });
}

type Usage = { total: number; exceptions: number; seniority: number };

const ruleOf = (r: any): CategoryRule => ({
  minAge: r.min_age ?? null, maxAge: r.max_age ?? null, exceptionSlots: r.exception_slots ?? 0,
  senioritySlots: r.seniority_slots ?? 0, seniorityYears: r.seniority_years ?? 3,
});

/** Inscritos por categoría en la temporada, separando los que entraron por excepción. */
/** Años cumplidos en el club (suma de períodos) por jugador. */
async function yearsInClub(db: D1Database, playerIds: string[], today: string): Promise<Record<string, number>> {
  if (!playerIds.length) return {};
  const ids = [...new Set(playerIds)];
  const { results } = await db
    .prepare(`SELECT player_id, joined_on, left_on FROM club_periods WHERE player_id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<any>();
  const out: Record<string, number> = {};
  for (const id of ids) {
    const periods = results.filter((r) => r.player_id === id).map((r) => ({ joinedOn: r.joined_on, leftOn: r.left_on }));
    out[id] = Math.floor(seniorityMonths(periods, today) / 12);
  }
  return out;
}

async function categoryUsage(db: D1Database, seasonId: string, year: number | null, excludePlayerId: string | null, today: string): Promise<Record<string, Usage>> {
  const { results } = await db
    .prepare(
      `SELECT e.category_id, e.player_id, p.birth_date, c.min_age, c.max_age, c.exception_slots, c.seniority_slots, c.seniority_years
       FROM enrollments e JOIN players p ON p.id = e.player_id JOIN categories c ON c.id = e.category_id
       WHERE e.season_id = ? AND e.player_id != ?`,
    )
    .bind(seasonId, excludePlayerId ?? '')
    .all<any>();
  const years = await yearsInClub(db, results.map((r) => r.player_id), today);
  const usage: Record<string, Usage> = {};
  for (const r of results) {
    const u = (usage[r.category_id] ??= { total: 0, exceptions: 0, seniority: 0 });
    const elig = checkEligibility(ruleOf(r), r.birth_date, year, years[r.player_id] ?? 0);
    u.total++;
    if (elig === 'excepcion' || elig === 'excepcion_antiguedad') u.exceptions++;
    if (elig === 'excepcion_antiguedad') u.seniority++;
  }
  return usage;
}

enrollments.get('/categories/usage', async (c) => {
  const seasonId = c.req.query('seasonId') ?? '';
  const season = await c.env.DB.prepare('SELECT name FROM seasons WHERE id=?').bind(seasonId).first<{ name: string }>();
  if (!season) throw new ApiError(400, 'temporada_invalida', 'seasonId');
  return c.json({ items: await categoryUsage(c.env.DB, seasonId, seasonYear(season.name), c.req.query('excludePlayerId') ?? null, c.var.today) });
});

enrollments.put('/players/:id/enrollments', async (c) => {
  const id = c.req.param('id');
  const b = await parseBody(c, enrollmentsSchema);
  const db = c.env.DB;
  const player = await db.prepare('SELECT birth_date FROM players WHERE id=?').bind(id).first<{ birth_date: string }>();
  if (!player) throw new ApiError(404, 'no_encontrado');
  const season = await db.prepare('SELECT name FROM seasons WHERE id=?').bind(b.seasonId).first<{ name: string }>();
  if (!season) throw new ApiError(400, 'temporada_invalida', 'seasonId');
  if (b.items.length) await assertNoPriorDebt(db, id, b.seasonId, seasonYear(season.name), c.var.today);
  if (b.items.length && b.items.filter((i) => i.role === 'principal').length !== 1) throw new ApiError(400, 'una_principal', 'items');
  const ids = b.items.map((i) => i.categoryId);
  if (new Set(ids).size !== ids.length) throw new ApiError(400, 'categoria_repetida', 'items');
  if (ids.length) {
    const { results } = await db.prepare(`SELECT * FROM categories WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<any>();
    if (results.length !== ids.length) throw new ApiError(400, 'categoria_invalida', 'items');
    const year = seasonYear(season.name);
    const usage = await categoryUsage(db, b.seasonId, year, id, c.var.today);
    const myYears = (await yearsInClub(db, [id], c.var.today))[id] ?? 0;
    for (const cat of results) {
      const elig: Eligibility = checkEligibility(ruleOf(cat), player.birth_date, year, myYears);
      if (elig === 'no') throw new ApiError(400, 'categoria_no_permitida', 'items');
      const u = usage[cat.id] ?? { total: 0, exceptions: 0, seniority: 0 };
      if (cat.max_players !== null && u.total >= cat.max_players) throw new ApiError(409, 'cupo_lleno', 'items');
      if (elig !== 'base' && u.exceptions >= (cat.exception_slots ?? 0)) throw new ApiError(409, 'cupo_excepcion_lleno', 'items');
      if (elig === 'excepcion_antiguedad' && u.seniority >= (cat.seniority_slots ?? 0)) throw new ApiError(409, 'cupo_antiguedad_lleno', 'items');
    }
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
