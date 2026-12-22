import { Hono } from 'hono';
import { DEFAULT_FEE_SETTINGS, allocate, chargeableMonths, openMonths, type FeeSettings, type OpenMonth } from '../../shared/fees';
import { feeConfigSchema, feeOverrideSchema, paymentSchema, waiverSchema } from '../../shared/schemas';
import type { FeeConfig, FeeMonthRow, FeeMonthView, PaymentView, PlayerFees } from '../../shared/types';
import { seasonYear } from '../../shared/eligibility';
import { loadPlayerFees } from '../db/fees';
import { debtStatusByPlayer, getHowToPay, loadDebts } from '../db/debts';
import { ApiError, isUniqueViolation, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';
import { shortName } from '../../shared/names';

export const fees = new Hono<AppEnv>();

export async function requireSeason(db: D1Database, seasonId: string): Promise<{ id: string; name: string }> {
  const s = await db.prepare('SELECT id, name FROM seasons WHERE id=?').bind(seasonId).first<{ id: string; name: string }>();
  if (!s) throw new ApiError(400, 'temporada_invalida', 'seasonId');
  return s;
}

export async function requirePlayer(db: D1Database, playerId: string): Promise<void> {
  if (!(await db.prepare('SELECT 1 FROM players WHERE id=?').bind(playerId).first())) throw new ApiError(404, 'no_encontrado');
}

export async function seasonSettings(db: D1Database, seasonId: string): Promise<FeeSettings> {
  const r = await db.prepare('SELECT start_month, end_month, due_day FROM fee_settings WHERE season_id=?').bind(seasonId).first<any>();
  return r ? { startMonth: r.start_month, endMonth: r.end_month, dueDay: r.due_day } : { ...DEFAULT_FEE_SETTINGS };
}

async function loadConfig(db: D1Database, seasonId: string): Promise<FeeConfig> {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.name, r.monthly_amount FROM categories c
       LEFT JOIN fee_rates r ON r.category_id = c.id AND r.season_id = ?
       -- Las que juegan esa temporada, y también las que ya tienen monto o inscritos (para no perder cuotas por cobrar).
       WHERE EXISTS (SELECT 1 FROM season_categories sc WHERE sc.category_id = c.id AND sc.season_id = ? AND sc.active = 1)
          OR r.monthly_amount IS NOT NULL
          OR EXISTS (SELECT 1 FROM enrollments e WHERE e.category_id = c.id AND e.season_id = ?)
       ORDER BY c.sort, c.name`,
    )
    .bind(seasonId, seasonId, seasonId)
    .all<any>();
  return {
    seasonId,
    settings: await seasonSettings(db, seasonId),
    rates: results.map((r) => ({ categoryId: r.id, categoryName: r.name, monthlyAmount: r.monthly_amount ?? null })),
  };
}

fees.get('/fees/config', async (c) => {
  const s = await requireSeason(c.env.DB, c.req.query('seasonId') ?? '');
  return c.json(await loadConfig(c.env.DB, s.id));
});

fees.put('/fees/config', async (c) => {
  const b = await parseBody(c, feeConfigSchema);
  const db = c.env.DB;
  await requireSeason(db, b.seasonId);
  const { startMonth, endMonth, dueDay } = b.settings;
  await db.batch([
    db.prepare(
      `INSERT INTO fee_settings (season_id, start_month, end_month, due_day) VALUES (?,?,?,?)
       ON CONFLICT(season_id) DO UPDATE SET start_month=excluded.start_month, end_month=excluded.end_month, due_day=excluded.due_day`,
    ).bind(b.seasonId, startMonth, endMonth, dueDay),
    ...b.rates.map((r) =>
      r.monthlyAmount === null
        ? db.prepare('DELETE FROM fee_rates WHERE category_id=? AND season_id=?').bind(r.categoryId, b.seasonId)
        : db.prepare(
            `INSERT INTO fee_rates (category_id, season_id, monthly_amount) SELECT id, ?, ? FROM categories WHERE id=?
             ON CONFLICT(category_id, season_id) DO UPDATE SET monthly_amount=excluded.monthly_amount`,
          ).bind(b.seasonId, r.monthlyAmount, r.categoryId),
    ),
  ]);
  return c.json(await loadConfig(db, b.seasonId));
});

fees.put('/players/:id/fee-override', async (c) => {
  const id = c.req.param('id');
  const b = await parseBody(c, feeOverrideSchema);
  await requirePlayer(c.env.DB, id);
  await requireSeason(c.env.DB, b.seasonId);
  await c.env.DB.prepare(
    `INSERT INTO player_fee_overrides (player_id, season_id, monthly_amount, reason) VALUES (?,?,?,?)
     ON CONFLICT(player_id, season_id) DO UPDATE SET monthly_amount=excluded.monthly_amount, reason=excluded.reason`,
  ).bind(id, b.seasonId, b.monthlyAmount, b.reason).run();
  return c.body(null, 204);
});

fees.delete('/players/:id/fee-override', async (c) => {
  await c.env.DB.prepare('DELETE FROM player_fee_overrides WHERE player_id=? AND season_id=?')
    .bind(c.req.param('id'), c.req.query('seasonId') ?? '').run();
  return c.body(null, 204);
});

fees.get('/players/:id/fees', async (c) => {
  const id = c.req.param('id');
  const db = c.env.DB;
  await requirePlayer(db, id);
  const data = (await loadPlayerFees(db, [id], c.var.today)).get(id)!;
  const [pays, parts] = await db.batch([
    db.prepare(
      `SELECT p.*, s.name AS season_name FROM payments p JOIN seasons s ON s.id = p.season_id
       WHERE p.player_id=? ORDER BY p.paid_on DESC, p.created_at DESC`,
    ).bind(id),
    db.prepare(
      `SELECT pm.payment_id, pm.season_id, s.name AS season_name, pm.month, pm.amount, pm.full
       FROM payment_months pm JOIN seasons s ON s.id = pm.season_id WHERE pm.player_id=? ORDER BY s.name, pm.month`,
    ).bind(id),
  ]);
  const payments: PaymentView[] = (pays.results as any[]).map((r) => {
    const allocations = (parts.results as any[]).filter((a) => a.payment_id === r.id).map((a) => ({
      seasonId: a.season_id, seasonName: a.season_name, month: a.month, amount: a.amount, full: !!a.full,
    }));
    return {
      id: r.id, seasonId: r.season_id, seasonName: r.season_name, paidOn: r.paid_on, amount: r.amount, method: r.method,
      note: r.note ?? null, source: r.source, months: allocations.map((a) => a.month), allocations,
    };
  });
  const [debtList, oldDebt, howToPay, access] = await Promise.all([
    loadDebts(db, c.var.today, { playerIds: [id] }), debtStatusByPlayer(db, [id], c.var.today), getHowToPay(db),
    db.prepare('SELECT 1 FROM users WHERE player_id=? AND active=1 AND pin_hash IS NOT NULL').bind(id).first(),
  ]);
  const status = oldDebt.get(id) ? { ...data.status, oldDebt: oldDebt.get(id) } : data.status;
  const body: PlayerFees = { status, seasons: data.seasons, payments, debts: debtList, howToPay, hasAccess: !!access };
  return c.json(body);
});

/** Valida que los meses correspondan al jugador en esa temporada y no estén ya pagados o sin cobro. */
async function checkMonths(db: D1Database, playerId: string, seasonId: string, months: number[], today: string, allowWaived = false) {
  const season = (await loadPlayerFees(db, [playerId], today)).get(playerId)!.seasons.find((s) => s.seasonId === seasonId);
  if (season && season.months === null && !allowWaived) throw new ApiError(409, 'sin_monto', 'months');
  let allowed = new Set<number>();
  if (season) {
    const periods = (await db.prepare('SELECT joined_on, left_on FROM club_periods WHERE player_id=?').bind(playerId).all<any>()).results
      .map((r) => ({ joinedOn: r.joined_on, leftOn: r.left_on }));
    allowed = new Set(chargeableMonths(season.year, season.settings, periods));
  }
  const state = new Map((season?.months ?? []).map((m) => [m.month, m.state]));
  for (const m of months) {
    if (!allowed.has(m)) throw new ApiError(409, 'mes_no_cobrable', 'months');
    if (state.get(m) === 'pagado') throw new ApiError(409, 'mes_ya_pagado', 'months');
    if (!allowWaived && state.get(m) === 'sin_cobro') throw new ApiError(409, 'mes_sin_cobro', 'months');
    if (allowWaived && (season?.months ?? []).some((x) => x.month === m && x.paid > 0)) throw new ApiError(409, 'mes_con_abono', 'months');
  }
}

fees.post('/players/:id/payments', async (c) => {
  const id = c.req.param('id');
  const b = await parseBody(c, paymentSchema);
  const db = c.env.DB;
  await requirePlayer(db, id);
  let open: OpenMonth[];
  if (b.months?.length) {
    if (!b.seasonId) throw new ApiError(400, 'datos_invalidos', 'seasonId');
    await requireSeason(db, b.seasonId);
    const months = [...b.months].sort((x, y) => x - y);
    await checkMonths(db, id, b.seasonId, months, c.var.today);
    const season = (await loadPlayerFees(db, [id], c.var.today)).get(id)!.seasons.find((s) => s.seasonId === b.seasonId)!;
    open = openMonths([season]).filter((m) => months.includes(m.month));
  } else {
    open = openMonths((await loadPlayerFees(db, [id], c.var.today)).get(id)!.seasons);
    if (!open.length) throw new ApiError(409, 'sin_meses_pendientes', 'amount');
  }
  const { allocations, leftover } = allocate(open, b.amount);
  if (leftover > 0) throw new ApiError(409, 'monto_excede', 'amount', { max: b.amount - leftover });
  const paymentId = uuid();
  try {
    await db.batch([
      db.prepare('INSERT INTO payments (id, player_id, season_id, paid_on, amount, method, note, source, created_at, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .bind(paymentId, id, allocations[0].seasonId, b.paidOn, b.amount, b.method, b.note, 'manual', nowIso(), c.var.userEmail ?? null),
      ...allocations.map((a) =>
        db.prepare('INSERT INTO payment_months (payment_id, player_id, season_id, month, amount, full) VALUES (?,?,?,?,?,?)')
          .bind(paymentId, id, a.seasonId, a.month, a.amount, a.full ? 1 : 0),
      ),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'mes_ya_pagado', 'months');
    throw e;
  }
  return c.json({ id: paymentId, allocations }, 201);
});

fees.delete('/payments/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM payment_months WHERE payment_id=?').bind(id),
    c.env.DB.prepare('DELETE FROM payments WHERE id=?').bind(id),
  ]);
  return c.body(null, 204);
});

fees.put('/players/:id/waivers', async (c) => {
  const id = c.req.param('id');
  const b = await parseBody(c, waiverSchema);
  const db = c.env.DB;
  await requirePlayer(db, id);
  await requireSeason(db, b.seasonId);
  await checkMonths(db, id, b.seasonId, [b.month], c.var.today, true);
  await db.prepare(
    `INSERT INTO fee_waivers (player_id, season_id, month, reason, created_at) VALUES (?,?,?,?,?)
     ON CONFLICT(player_id, season_id, month) DO UPDATE SET reason=excluded.reason`,
  ).bind(id, b.seasonId, b.month, b.reason, nowIso()).run();
  return c.body(null, 204);
});

fees.delete('/players/:id/waivers', async (c) => {
  await c.env.DB.prepare('DELETE FROM fee_waivers WHERE player_id=? AND season_id=? AND month=?')
    .bind(c.req.param('id'), c.req.query('seasonId') ?? '', Number(c.req.query('month'))).run();
  return c.body(null, 204);
});

fees.get('/fees/month', async (c) => {
  const db = c.env.DB;
  const season = await requireSeason(db, c.req.query('seasonId') ?? '');
  const month = Number(c.req.query('month'));
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new ApiError(400, 'datos_invalidos', 'month');
  const categoryId = c.req.query('categoryId') || null;
  const { results } = await db
    .prepare(
      `SELECT p.id, p.first_names, p.last_names,
         (SELECT cat.name FROM enrollments pe JOIN categories cat ON cat.id = pe.category_id
           WHERE pe.player_id = p.id AND pe.season_id = ?1 ORDER BY pe.role = 'principal' DESC LIMIT 1) AS category_name
       FROM players p
       WHERE EXISTS (SELECT 1 FROM enrollments e WHERE e.player_id = p.id AND e.season_id = ?1 AND (?2 IS NULL OR e.category_id = ?2))
       ORDER BY p.last_names, p.first_names`,
    )
    .bind(season.id, categoryId)
    .all<any>();
  const data = await loadPlayerFees(db, results.map((r) => r.id), c.var.today);
  const rows: FeeMonthRow[] = [];
  for (const r of results) {
    const m = data.get(r.id)?.seasons.find((s) => s.seasonId === season.id)?.months?.find((x) => x.month === month);
    if (m) rows.push({ playerId: r.id, fullName: `${r.first_names} ${r.last_names}`, shortName: shortName(r.first_names, r.last_names), categoryName: r.category_name, state: m.state, amount: m.amount, paid: m.paid, due: m.due });
  }
  const ids = results.map((r) => r.id as string);
  // Pagado por adelantado = abonos a este mes hechos antes de que empezara.
  const year = seasonYear(season.name);
  const monthStart = year ? `${year}-${String(month).padStart(2, '0')}-01` : '';
  let collected = 0;
  let inAdvance = 0;
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const s = await db
      .prepare(
        `SELECT COALESCE(SUM(pm.amount), 0) AS t, COALESCE(SUM(CASE WHEN p.paid_on < ? THEN pm.amount ELSE 0 END), 0) AS adv
         FROM payment_months pm JOIN payments p ON p.id = pm.payment_id
         WHERE pm.season_id=? AND pm.month=? AND pm.player_id IN (${chunk.map(() => '?').join(',')})`,
      )
      .bind(monthStart, season.id, month, ...chunk)
      .first<{ t: number; adv: number }>();
    collected += s?.t ?? 0;
    inAdvance += s?.adv ?? 0;
  }
  const body: FeeMonthView = {
    seasonId: season.id,
    month,
    settings: await seasonSettings(db, season.id),
    summary: {
      collected,
      inAdvance,
      pending: rows.reduce((a, r) => a + r.due, 0),
      waived: rows.filter((r) => r.state === 'sin_cobro').length,
    },
    rows,
  };
  return c.json(body);
});
