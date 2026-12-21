import { Hono } from 'hono';
import {
  cashTotals, expenseSchedule, type CashSummary, type ExpenseCategory, type ExpenseDef, type ExpenseListItem, type ExpenseView,
  type Movement, type UpcomingItem,
} from '../../shared/caja';
import { expenseCategorySchema, expenseEndSchema, expensePaySchema, expenseSchema, incomeSchema, openingSchema } from '../../shared/schemas';
import { fileUrl } from '../db/players';
import { ApiError, isUniqueViolation, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';
import { DOC_TYPES, MB, readFile } from './files';

export const caja = new Hono<AppEnv>();

const INCOME_LABEL: Record<string, string> = { auspicio: 'Auspicio', rifa: 'Rifa', aporte: 'Aporte', otro: 'Ingreso' };

type ExpenseRow = {
  id: string; description: string; category_id: string; category_name: string; kind: ExpenseDef['kind']; amount: number;
  installments: number; first_due: string; ended_on: string | null; note: string | null; doc_key: string | null; doc_name: string | null;
};
type PaymentRow = { expense_id: string; seq: number; paid_on: string; amount: number; receipt_key: string | null };

const defOf = (r: ExpenseRow): ExpenseDef => ({ kind: r.kind, amount: r.amount, installments: r.installments, firstDue: r.first_due, endedOn: r.ended_on });

function buildExpense(r: ExpenseRow, payments: PaymentRow[], today: string): ExpenseView {
  const paidBySeq = new Map(payments.map((p) => [p.seq, p]));
  const schedule = expenseSchedule(defOf(r), today);
  // Un mensual terminado o un pago fuera del calendario actual igual se muestra.
  for (const p of payments) if (!schedule.some((s) => s.seq === p.seq)) schedule.push({ seq: p.seq, dueOn: p.paid_on, amount: p.amount });
  schedule.sort((a, b) => a.seq - b.seq);
  const items = schedule.map((s) => {
    const p = paidBySeq.get(s.seq);
    return { ...s, amount: p ? p.amount : s.amount, paidOn: p?.paid_on ?? null, receiptUrl: fileUrl(p?.receipt_key ?? null), overdue: !p && s.dueOn < today };
  });
  const paid = items.filter((i) => i.paidOn).reduce((a, i) => a + i.amount, 0);
  const remaining = items.filter((i) => !i.paidOn).reduce((a, i) => a + i.amount, 0);
  return {
    id: r.id, description: r.description, categoryId: r.category_id, categoryName: r.category_name, kind: r.kind,
    amount: r.amount, installments: r.installments, firstDue: r.first_due, endedOn: r.ended_on, note: r.note,
    docUrl: fileUrl(r.doc_key), docName: r.doc_name, items, paid, remaining,
  };
}

const EXPENSE_SELECT = `SELECT e.*, c.name AS category_name FROM expenses e JOIN expense_categories c ON c.id = e.category_id`;

async function loadExpenses(db: D1Database, today: string, id?: string): Promise<ExpenseView[]> {
  const rows = id
    ? (await db.prepare(`${EXPENSE_SELECT} WHERE e.id=?`).bind(id).all<ExpenseRow>()).results
    : (await db.prepare(`${EXPENSE_SELECT} ORDER BY e.first_due DESC, e.created_at DESC`).all<ExpenseRow>()).results;
  const pays = id
    ? (await db.prepare('SELECT * FROM expense_payments WHERE expense_id=?').bind(id).all<PaymentRow>()).results
    : (await db.prepare('SELECT * FROM expense_payments').all<PaymentRow>()).results;
  const byExpense = new Map<string, PaymentRow[]>();
  for (const p of pays) byExpense.set(p.expense_id, [...(byExpense.get(p.expense_id) ?? []), p]);
  return rows.map((r) => buildExpense(r, byExpense.get(r.id) ?? [], today));
}

async function requireExpense(db: D1Database, id: string, today: string): Promise<ExpenseView> {
  const [e] = await loadExpenses(db, today, id);
  if (!e) throw new ApiError(404, 'no_encontrado');
  return e;
}

async function requireCategory(db: D1Database, id: string) {
  if (!(await db.prepare('SELECT 1 FROM expense_categories WHERE id=? AND active=1').bind(id).first())) throw new ApiError(400, 'categoria_invalida', 'categoryId');
}

async function loadOpening(db: D1Database) {
  const r = await db.prepare('SELECT amount, as_of FROM cash_opening WHERE id=1').first<{ amount: number; as_of: string }>();
  return r ? { amount: r.amount, asOf: r.as_of } : null;
}

const MONTH_NAMES = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

caja.get('/caja/summary', async (c) => {
  const db = c.env.DB;
  const today = c.var.today;
  const month = /^\d{4}-\d{2}$/.test(c.req.query('month') ?? '') ? c.req.query('month')! : today.slice(0, 7);
  const [opening, expenses, fees, incomes, expensePays, debtPays] = await Promise.all([
    loadOpening(db),
    loadExpenses(db, today),
    db.prepare('SELECT paid_on, amount FROM payments').all<{ paid_on: string; amount: number }>(),
    db.prepare('SELECT * FROM other_incomes').all<any>(),
    db.prepare('SELECT p.*, e.description, c.name AS category_name, e.kind, e.installments FROM expense_payments p JOIN expenses e ON e.id = p.expense_id JOIN expense_categories c ON c.id = e.category_id').all<any>(),
    db.prepare('SELECT p.paid_on, p.amount, d.year FROM old_debt_payments p JOIN old_debts d ON d.id = p.debt_id').all<{ paid_on: string; amount: number; year: number }>(),
  ]);
  const unpaid = expenses.flatMap((e) => e.items.filter((i) => !i.paidOn).map((i) => ({ e, i })));
  const totals = cashTotals({
    opening,
    inflows: [...fees.results.map((f) => ({ date: f.paid_on, amount: f.amount })), ...debtPays.results.map((f) => ({ date: f.paid_on, amount: f.amount })), ...incomes.results.map((i) => ({ date: i.received_on, amount: i.amount }))],
    outflows: expensePays.results.map((p) => ({ date: p.paid_on, amount: p.amount })),
    unpaid: unpaid.map(({ i }) => ({ dueOn: i.dueOn, amount: i.amount })),
    today,
  });
  const upcoming: UpcomingItem[] = unpaid
    .map(({ e, i }) => ({
      expenseId: e.id, description: e.description, categoryName: e.categoryName, kind: e.kind, seq: i.seq,
      of: e.kind === 'cuotas' ? e.installments : null, dueOn: i.dueOn, amount: i.amount, overdue: i.overdue,
    }))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));

  const inMonth = (d: string) => d.startsWith(month);
  const monthFees = fees.results.filter((f) => inMonth(f.paid_on));
  const monthDebts = debtPays.results.filter((f) => inMonth(f.paid_on));
  const [, mm] = month.split('-').map(Number);
  const movements: Movement[] = [
    ...(monthFees.length ? [{
      kind: 'cuotas' as const, date: monthFees.reduce((a, f) => (f.paid_on > a ? f.paid_on : a), ''), id: null,
      description: 'Cuotas recibidas', detail: `${monthFees.length === 1 ? '1 pago hecho' : `${monthFees.length} pagos hechos`} en ${MONTH_NAMES[mm]} (de cualquier mes)`,
      amount: monthFees.reduce((a, f) => a + f.amount, 0),
    }] : []),
    ...(monthDebts.length ? [{
      kind: 'deudas' as const, date: monthDebts.reduce((a, f) => (f.paid_on > a ? f.paid_on : a), ''), id: null,
      description: `Deudas ${[...new Set(monthDebts.map((f) => f.year))].sort().join(' y ')} cobradas`,
      detail: `${monthDebts.length === 1 ? '1 pago hecho' : `${monthDebts.length} pagos hechos`} en ${MONTH_NAMES[mm]}`,
      amount: monthDebts.reduce((a, f) => a + f.amount, 0),
    }] : []),
    ...incomes.results.filter((i) => inMonth(i.received_on)).map((i) => ({
      kind: 'ingreso' as const, date: i.received_on, id: i.id, description: i.description, detail: INCOME_LABEL[i.kind], amount: i.amount, receiptUrl: fileUrl(i.receipt_key),
    })),
    ...expensePays.results.filter((p) => inMonth(p.paid_on)).map((p) => ({
      kind: 'gasto' as const, date: p.paid_on, id: `${p.expense_id}:${p.seq}`, expenseId: p.expense_id,
      description: p.kind === 'cuotas' ? `${p.description} · cuota ${p.seq} de ${p.installments}` : p.description,
      detail: p.category_name, amount: -p.amount, receiptUrl: fileUrl(p.receipt_key),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const list: ExpenseListItem[] = expenses.map(({ items, note, docUrl, docName, ...e }) => ({
    ...e, paidCount: items.filter((i) => i.paidOn).length, itemCount: items.length, nextDue: items.find((i) => !i.paidOn)?.dueOn ?? null,
  }));
  const body: CashSummary = { ...totals, opening, upcoming, month, movements, expenses: list };
  return c.json(body);
});

// Gastos
caja.post('/caja/expenses', async (c) => {
  const b = await parseBody(c, expenseSchema);
  const db = c.env.DB;
  await requireCategory(db, b.categoryId);
  if (b.paidOn && b.kind !== 'una_vez') throw new ApiError(400, 'datos_invalidos', 'paidOn');
  // Meses o cuotas que ya se pagaron antes de registrar el gasto: solo los que ya vencieron.
  const already = b.paidCount && b.kind !== 'una_vez'
    ? expenseSchedule({ kind: b.kind, amount: b.amount, installments: b.kind === 'cuotas' ? b.installments : 1, firstDue: b.firstDue, endedOn: null }, c.var.today)
        .filter((i) => i.dueOn <= c.var.today)
    : [];
  if (b.paidCount > already.length) throw new ApiError(400, 'datos_invalidos', 'paidCount');
  const id = uuid();
  const now = nowIso();
  const stmts = [
    db.prepare('INSERT INTO expenses (id, description, category_id, kind, amount, installments, first_due, note, created_at, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(id, b.description, b.categoryId, b.kind, b.amount, b.kind === 'cuotas' ? b.installments : 1, b.firstDue, b.note, now, c.var.userEmail ?? null),
  ];
  if (b.paidOn) stmts.push(db.prepare('INSERT INTO expense_payments (expense_id, seq, paid_on, amount, created_at) VALUES (?,?,?,?,?)').bind(id, 1, b.paidOn, b.amount, now));
  for (const i of already.slice(0, b.paidCount)) {
    stmts.push(db.prepare('INSERT INTO expense_payments (expense_id, seq, paid_on, amount, created_at) VALUES (?,?,?,?,?)').bind(id, i.seq, i.dueOn, i.amount, now));
  }
  await db.batch(stmts);
  return c.json({ id }, 201);
});

caja.get('/caja/expenses/:id', async (c) => c.json(await requireExpense(c.env.DB, c.req.param('id'), c.var.today)));

caja.delete('/caja/expenses/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const row = await db.prepare('SELECT doc_key FROM expenses WHERE id=?').bind(id).first<{ doc_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  const { results } = await db.prepare('SELECT receipt_key FROM expense_payments WHERE expense_id=? AND receipt_key IS NOT NULL').bind(id).all<{ receipt_key: string }>();
  await db.batch([db.prepare('DELETE FROM expense_payments WHERE expense_id=?').bind(id), db.prepare('DELETE FROM expenses WHERE id=?').bind(id)]);
  const keys = [row.doc_key, ...results.map((r) => r.receipt_key)].filter(Boolean) as string[];
  if (keys.length && c.env.FILES) await c.env.FILES.delete(keys);
  return c.json({ ok: true });
});

caja.put('/caja/expenses/:id/end', async (c) => {
  const b = await parseBody(c, expenseEndSchema);
  const e = await requireExpense(c.env.DB, c.req.param('id'), c.var.today);
  if (e.kind !== 'mensual') throw new ApiError(400, 'solo_mensual');
  if (b.endedOn && b.endedOn < e.firstDue) throw new ApiError(400, 'fecha_invalida', 'endedOn');
  await c.env.DB.prepare('UPDATE expenses SET ended_on=? WHERE id=?').bind(b.endedOn, e.id).run();
  return c.json(await requireExpense(c.env.DB, e.id, c.var.today));
});

caja.post('/caja/expenses/:id/payments/:seq', async (c) => {
  const b = await parseBody(c, expensePaySchema);
  const e = await requireExpense(c.env.DB, c.req.param('id'), c.var.today);
  const seq = Number(c.req.param('seq'));
  const item = e.items.find((i) => i.seq === seq);
  if (!item) throw new ApiError(400, 'cuota_invalida', 'seq');
  if (item.paidOn) throw new ApiError(409, 'cuota_ya_pagada');
  try {
    await c.env.DB.prepare('INSERT INTO expense_payments (expense_id, seq, paid_on, amount, created_at) VALUES (?,?,?,?,?)').bind(e.id, seq, b.paidOn, item.amount, nowIso()).run();
  } catch (err) {
    if (isUniqueViolation(err)) throw new ApiError(409, 'cuota_ya_pagada');
    throw err;
  }
  return c.json(await requireExpense(c.env.DB, e.id, c.var.today), 201);
});

caja.delete('/caja/expenses/:id/payments/:seq', async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT receipt_key FROM expense_payments WHERE expense_id=? AND seq=?').bind(c.req.param('id'), Number(c.req.param('seq'))).first<{ receipt_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  await db.prepare('DELETE FROM expense_payments WHERE expense_id=? AND seq=?').bind(c.req.param('id'), Number(c.req.param('seq'))).run();
  if (row.receipt_key && c.env.FILES) await c.env.FILES.delete(row.receipt_key);
  return c.json(await requireExpense(db, c.req.param('id'), c.var.today));
});

// Archivos: documento del gasto, comprobante de un pago, comprobante de un ingreso.
async function storeFile(c: any, folder: string): Promise<{ key: string; name: string }> {
  if (!c.env.FILES) throw new ApiError(503, 'almacenamiento_no_configurado');
  const { file } = await readFile(c, DOC_TYPES, 10 * MB);
  const key = `caja/${folder}/${uuid()}`;
  await c.env.FILES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type, contentDisposition: `inline; filename="${encodeURIComponent(file.name)}"` } });
  return { key, name: file.name.slice(0, 200) };
}

caja.put('/caja/expenses/:id/document', async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT doc_key FROM expenses WHERE id=?').bind(c.req.param('id')).first<{ doc_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  const f = await storeFile(c, 'gastos');
  await db.prepare('UPDATE expenses SET doc_key=?, doc_name=? WHERE id=?').bind(f.key, f.name, c.req.param('id')).run();
  if (row.doc_key) await c.env.FILES!.delete(row.doc_key);
  return c.json({ url: fileUrl(f.key) });
});

caja.put('/caja/expenses/:id/payments/:seq/receipt', async (c) => {
  const db = c.env.DB;
  const seq = Number(c.req.param('seq'));
  const row = await db.prepare('SELECT receipt_key FROM expense_payments WHERE expense_id=? AND seq=?').bind(c.req.param('id'), seq).first<{ receipt_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  const f = await storeFile(c, 'pagos');
  await db.prepare('UPDATE expense_payments SET receipt_key=?, receipt_name=? WHERE expense_id=? AND seq=?').bind(f.key, f.name, c.req.param('id'), seq).run();
  if (row.receipt_key) await c.env.FILES!.delete(row.receipt_key);
  return c.json({ url: fileUrl(f.key) });
});

// Otros ingresos
caja.post('/caja/incomes', async (c) => {
  const b = await parseBody(c, incomeSchema);
  const id = uuid();
  await c.env.DB.prepare('INSERT INTO other_incomes (id, received_on, amount, kind, description, created_at, created_by) VALUES (?,?,?,?,?,?,?)')
    .bind(id, b.receivedOn, b.amount, b.kind, b.description, nowIso(), c.var.userEmail ?? null).run();
  return c.json({ id }, 201);
});

caja.delete('/caja/incomes/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT receipt_key FROM other_incomes WHERE id=?').bind(c.req.param('id')).first<{ receipt_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  await c.env.DB.prepare('DELETE FROM other_incomes WHERE id=?').bind(c.req.param('id')).run();
  if (row.receipt_key && c.env.FILES) await c.env.FILES.delete(row.receipt_key);
  return c.json({ ok: true });
});

caja.put('/caja/incomes/:id/receipt', async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT receipt_key FROM other_incomes WHERE id=?').bind(c.req.param('id')).first<{ receipt_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  const f = await storeFile(c, 'ingresos');
  await db.prepare('UPDATE other_incomes SET receipt_key=?, receipt_name=? WHERE id=?').bind(f.key, f.name, c.req.param('id')).run();
  if (row.receipt_key) await c.env.FILES!.delete(row.receipt_key);
  return c.json({ url: fileUrl(f.key) });
});

// Saldo inicial
caja.get('/caja/opening', async (c) => c.json({ opening: await loadOpening(c.env.DB) }));
caja.put('/caja/opening', async (c) => {
  const b = await parseBody(c, openingSchema);
  await c.env.DB.prepare(
    `INSERT INTO cash_opening (id, amount, as_of, updated_at) VALUES (1,?,?,?)
     ON CONFLICT(id) DO UPDATE SET amount=excluded.amount, as_of=excluded.as_of, updated_at=excluded.updated_at`,
  ).bind(b.amount, b.asOf, nowIso()).run();
  return c.json({ opening: { amount: b.amount, asOf: b.asOf } });
});

// Categorías de gastos
const listCategories = async (db: D1Database): Promise<ExpenseCategory[]> =>
  (await db.prepare('SELECT * FROM expense_categories ORDER BY sort, name').all<any>()).results.map((r) => ({ id: r.id, name: r.name, sort: r.sort, active: !!r.active }));

caja.get('/caja/categories', async (c) => c.json({ items: await listCategories(c.env.DB) }));
caja.post('/caja/categories', async (c) => {
  const b = await parseBody(c, expenseCategorySchema);
  try {
    await c.env.DB.prepare('INSERT INTO expense_categories (id, name, sort) VALUES (?,?,50)').bind(uuid(), b.name).run();
  } catch (err) {
    if (isUniqueViolation(err)) throw new ApiError(409, 'categoria_repetida', 'name');
    throw err;
  }
  return c.json({ items: await listCategories(c.env.DB) }, 201);
});
caja.put('/caja/categories/:id', async (c) => {
  const b = await parseBody(c, expenseCategorySchema);
  try {
    const r = await c.env.DB.prepare('UPDATE expense_categories SET name=? WHERE id=?').bind(b.name, c.req.param('id')).run();
    if (!r.meta.changes) throw new ApiError(404, 'no_encontrado');
  } catch (err) {
    if (isUniqueViolation(err)) throw new ApiError(409, 'categoria_repetida', 'name');
    throw err;
  }
  return c.json({ items: await listCategories(c.env.DB) });
});
