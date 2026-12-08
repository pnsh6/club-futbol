import { seasonYear } from '../../shared/eligibility';
import { DEFAULT_FEE_SETTINGS, seasonMonths, summarizeFees, type FeePeriod, type FeeSettings } from '../../shared/fees';
import type { FeeStatus, PlayerSeasonFees } from '../../shared/types';

export type PlayerFeeData = { seasons: PlayerSeasonFees[]; status: FeeStatus };

/** D1 admite hasta 100 parámetros por consulta: consulta por tandas. */
async function inChunks<T>(db: D1Database, ids: string[], sql: (placeholders: string) => string): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const { results } = await db.prepare(sql(chunk.map(() => '?').join(','))).bind(...chunk).all<T>();
    out.push(...results);
  }
  return out;
}

const group = <T, K>(rows: T[], key: (r: T) => K) => {
  const m = new Map<K, T[]>();
  for (const r of rows) (m.get(key(r)) ?? m.set(key(r), []).get(key(r))!).push(r);
  return m;
};

/** Estado de cuotas de cada jugador, sumando todas las temporadas en que estuvo inscrito. */
export async function loadPlayerFees(db: D1Database, playerIds: string[], today: string): Promise<Map<string, PlayerFeeData>> {
  const ids = [...new Set(playerIds)];
  const result = new Map<string, PlayerFeeData>();
  if (!ids.length) return result;

  const [enr, periods, overrides, paid, waivers, last] = await Promise.all([
    inChunks<any>(db, ids, (q) =>
      `SELECT e.player_id, e.season_id, e.category_id, e.role, s.name AS season_name
       FROM enrollments e JOIN seasons s ON s.id = e.season_id WHERE e.player_id IN (${q})`),
    inChunks<any>(db, ids, (q) => `SELECT player_id, joined_on, left_on FROM club_periods WHERE player_id IN (${q})`),
    inChunks<any>(db, ids, (q) => `SELECT player_id, season_id, monthly_amount, reason FROM player_fee_overrides WHERE player_id IN (${q})`),
    inChunks<any>(db, ids, (q) => `SELECT player_id, season_id, month, amount, full FROM payment_months WHERE player_id IN (${q})`),
    inChunks<any>(db, ids, (q) => `SELECT player_id, season_id, month FROM fee_waivers WHERE player_id IN (${q})`),
    inChunks<any>(db, ids, (q) => `SELECT player_id, MAX(paid_on) AS last FROM payments WHERE player_id IN (${q}) GROUP BY player_id`),
  ]);
  const [ratesRes, settingsRes] = await db.batch([
    db.prepare('SELECT category_id, season_id, monthly_amount FROM fee_rates'),
    db.prepare('SELECT season_id, start_month, end_month, due_day FROM fee_settings'),
  ]);
  const rates = new Map((ratesRes.results as any[]).map((r) => [`${r.category_id}|${r.season_id}`, r.monthly_amount as number]));
  const settings = new Map<string, FeeSettings>(
    (settingsRes.results as any[]).map((r) => [r.season_id, { startMonth: r.start_month, endMonth: r.end_month, dueDay: r.due_day }]),
  );
  const enrBy = group(enr, (r) => r.player_id);
  const periodsBy = group(periods, (r) => r.player_id);
  const overrideBy = new Map(overrides.map((r) => [`${r.player_id}|${r.season_id}`, r]));
  const paidBy = group(paid, (r) => `${r.player_id}|${r.season_id}`);
  const waivedBy = group(waivers, (r) => `${r.player_id}|${r.season_id}`);
  const lastBy = new Map(last.map((r) => [r.player_id, r.last as string]));

  for (const id of ids) {
    const playerPeriods: FeePeriod[] = (periodsBy.get(id) ?? []).map((r) => ({ joinedOn: r.joined_on, leftOn: r.left_on }));
    const bySeason = group(enrBy.get(id) ?? [], (r) => r.season_id);
    const seasons: PlayerSeasonFees[] = [];
    for (const [seasonId, rows] of bySeason) {
      const year = seasonYear(rows[0].season_name);
      if (year === null) continue;
      const principal = rows.find((r) => r.role === 'principal') ?? rows[0];
      const key = `${id}|${seasonId}`;
      const ov = overrideBy.get(key);
      const monthlyAmount = ov ? (ov.monthly_amount as number) : rates.get(`${principal.category_id}|${seasonId}`) ?? null;
      const s = settings.get(seasonId) ?? { ...DEFAULT_FEE_SETTINGS };
      seasons.push({
        seasonId,
        seasonName: rows[0].season_name,
        year,
        settings: s,
        monthlyAmount,
        override: ov ? { monthlyAmount: ov.monthly_amount, reason: ov.reason ?? null } : null,
        months: seasonMonths({
          year, settings: s, monthlyAmount, periods: playerPeriods,
          payments: (paidBy.get(key) ?? []).map((r) => ({ month: r.month, amount: r.amount, full: !!r.full })),
          waivedMonths: (waivedBy.get(key) ?? []).map((r) => r.month),
        }, today),
      });
    }
    seasons.sort((a, b) => a.year - b.year);
    result.set(id, { seasons, status: summarizeFees(seasons.map((s) => s.months), lastBy.get(id) ?? null) });
  }
  return result;
}
