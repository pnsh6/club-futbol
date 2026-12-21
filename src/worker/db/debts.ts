import type { DebtConcept, OldDebtStatus, OldDebtView } from '../../shared/types';

type DebtRow = {
  id: string; player_id: string; year: number; amount: number; concepts: string; detail: string | null; due_on: string | null;
  waived_amount: number; waived_reason: string | null;
};
type PayRow = { id: string; debt_id: string; paid_on: string; amount: number; method: any; note: string | null };

/** Saldo pendiente: lo que se debía menos lo pagado y lo condonado (nunca negativo). */
export const debtBalance = (amount: number, paid: number, waived: number) => Math.max(0, amount - paid - waived);

/** Pasó el plazo (sin contar el día del plazo) y todavía queda saldo. */
export const debtOverdue = (dueOn: string | null, balance: number, today: string) => balance > 0 && !!dueOn && dueOn < today;

const inList = (ids: string[]) => ids.map(() => '?').join(',');

/** Deudas anteriores con sus pagos. Sin `playerIds` trae todas (o las de `year`). */
export async function loadDebts(db: D1Database, today: string, opts: { playerIds?: string[]; year?: number; id?: string } = {}): Promise<OldDebtView[]> {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (opts.id) { where.push('id = ?'); binds.push(opts.id); }
  if (opts.year !== undefined) { where.push('year = ?'); binds.push(opts.year); }
  const ids = opts.playerIds ? [...new Set(opts.playerIds)] : null;
  if (ids && !ids.length) return [];
  const rows: DebtRow[] = [];
  const chunks = ids ? Array.from({ length: Math.ceil(ids.length / 90) }, (_, i) => ids.slice(i * 90, i * 90 + 90)) : [null];
  for (const chunk of chunks) {
    const w = [...where, ...(chunk ? [`player_id IN (${inList(chunk)})`] : [])];
    const { results } = await db.prepare(`SELECT * FROM old_debts${w.length ? ` WHERE ${w.join(' AND ')}` : ''} ORDER BY year, created_at`)
      .bind(...binds, ...(chunk ?? [])).all<DebtRow>();
    rows.push(...results);
  }
  if (!rows.length) return [];
  const pays: PayRow[] = [];
  for (let i = 0; i < rows.length; i += 90) {
    const chunk = rows.slice(i, i + 90).map((r) => r.id);
    const { results } = await db.prepare(`SELECT * FROM old_debt_payments WHERE debt_id IN (${inList(chunk)}) ORDER BY paid_on DESC, created_at DESC`)
      .bind(...chunk).all<PayRow>();
    pays.push(...results);
  }
  return rows.map((r) => {
    const mine = pays.filter((p) => p.debt_id === r.id);
    const paid = mine.reduce((a, p) => a + p.amount, 0);
    const balance = debtBalance(r.amount, paid, r.waived_amount);
    return {
      id: r.id, playerId: r.player_id, year: r.year, amount: r.amount,
      concepts: r.concepts.split(',').filter(Boolean) as DebtConcept[], detail: r.detail, dueOn: r.due_on,
      paid, waived: r.waived_amount, waivedReason: r.waived_reason, balance, overdue: debtOverdue(r.due_on, balance, today),
      payments: mine.map((p) => ({ id: p.id, paidOn: p.paid_on, amount: p.amount, method: p.method, note: p.note })),
    };
  });
}

/** Resumen por jugador de lo que queda por pagar de temporadas anteriores (solo quienes deben). */
export async function debtStatusByPlayer(db: D1Database, playerIds: string[], today: string): Promise<Map<string, OldDebtStatus>> {
  const out = new Map<string, OldDebtStatus>();
  for (const d of await loadDebts(db, today, { playerIds })) {
    if (d.balance <= 0) continue;
    const cur = out.get(d.playerId);
    if (!cur) { out.set(d.playerId, { year: d.year, balance: d.balance, dueOn: d.dueOn, overdue: d.overdue }); continue; }
    cur.balance += d.balance;
    cur.overdue ||= d.overdue;
    if (d.dueOn && (!cur.dueOn || d.dueOn < cur.dueOn)) cur.dueOn = d.dueOn;
  }
  return out;
}

/** Jugadores que no pueden jugar porque venció el plazo de una deuda anterior. */
export async function blockedByDebt(db: D1Database, playerIds: string[], today: string): Promise<Set<string>> {
  const s = await debtStatusByPlayer(db, playerIds, today);
  return new Set([...s].filter(([, v]) => v.overdue).map(([k]) => k));
}

export async function getHowToPay(db: D1Database): Promise<string | null> {
  const r = await db.prepare("SELECT value FROM club_settings WHERE key='como_pagar'").first<{ value: string | null }>();
  return r?.value ?? null;
}
