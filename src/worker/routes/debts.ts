import { Hono } from 'hono';
import { howToPaySchema, oldDebtCreateSchema, oldDebtFieldsSchema, oldDebtPaySchema, oldDebtWaiveSchema, playerFieldsSchema } from '../../shared/schemas';
import { shortName } from '../../shared/names';
import type { OldDebtList, OldDebtView } from '../../shared/types';
import { validatePlayerInput } from '../../shared/validation';
import { getHowToPay, loadDebts } from '../db/debts';
import { insertPlayerStatements, validPositionCodes } from '../db/players';
import { ApiError, isUniqueViolation, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';

/** Deudas de temporadas anteriores cargadas como monto total por persona. */
export const debts = new Hono<AppEnv>();

async function requireDebt(db: D1Database, id: string, today: string): Promise<OldDebtView> {
  const [d] = await loadDebts(db, today, { id });
  if (!d) throw new ApiError(404, 'no_encontrado');
  return d;
}

debts.get('/debts', async (c) => {
  const db = c.env.DB;
  const year = Number(c.req.query('year'));
  if (!Number.isInteger(year)) throw new ApiError(400, 'datos_invalidos', 'year');
  const list = await loadDebts(db, c.var.today, { year });
  const ids = [...new Set(list.map((d) => d.playerId))];
  const names = new Map<string, { first_names: string; last_names: string; rut: string }>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const { results } = await db.prepare(`SELECT id, first_names, last_names, rut FROM players WHERE id IN (${chunk.map(() => '?').join(',')})`)
      .bind(...chunk).all<{ id: string; first_names: string; last_names: string; rut: string }>();
    for (const r of results) names.set(r.id, r);
  }
  // Categoría de la temporada actual (la principal si tiene varias), para filtrar la lista por serie.
  const cats = new Map<string, { id: string; name: string }>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const { results } = await db.prepare(`SELECT e.player_id, c.id, c.name FROM enrollments e JOIN categories c ON c.id = e.category_id
      JOIN seasons s ON s.id = e.season_id AND s.is_current = 1
      WHERE e.player_id IN (${chunk.map(() => '?').join(',')}) ORDER BY e.role = 'principal' DESC, c.sort, c.name`)
      .bind(...chunk).all<{ player_id: string; id: string; name: string }>();
    for (const r of results) if (!cats.has(r.player_id)) cats.set(r.player_id, { id: r.id, name: r.name });
  }
  const items = list.map(({ payments, ...d }) => {
    const p = names.get(d.playerId)!;
    const cat = cats.get(d.playerId);
    return { ...d, fullName: `${p.first_names} ${p.last_names}`, shortName: shortName(p.first_names, p.last_names), rut: p.rut, lastPaidOn: payments[0]?.paidOn ?? null,
      categoryId: cat?.id ?? null, categoryName: cat?.name ?? null };
  });
  // Primero los que deben (los vencidos arriba, luego por saldo); al final los ya pagados.
  items.sort((a, b) => Number(b.balance > 0) - Number(a.balance > 0) || Number(b.overdue) - Number(a.overdue) || b.balance - a.balance || a.shortName.localeCompare(b.shortName, 'es'));
  const body: OldDebtList = {
    year,
    summary: {
      total: list.reduce((a, d) => a + d.amount, 0),
      paid: list.reduce((a, d) => a + d.paid, 0),
      waived: list.reduce((a, d) => a + d.waived, 0),
      pending: list.reduce((a, d) => a + d.balance, 0),
      owing: list.filter((d) => d.balance > 0).length,
    },
    items,
  };
  return c.json(body);
});

debts.post('/debts', async (c) => {
  const b = await parseBody(c, oldDebtCreateSchema);
  const db = c.env.DB;
  const stmts: D1PreparedStatement[] = [];
  let playerId = b.playerId ?? null;
  if (playerId) {
    if (!(await db.prepare('SELECT 1 FROM players WHERE id=?').bind(playerId).first())) throw new ApiError(404, 'no_encontrado', 'playerId');
  } else {
    // Persona que no está en la app: se crea su ficha con lo mínimo y se completa después.
    const input = playerFieldsSchema.parse({ ...b.newPlayer!, secondaryPositions: [], guardians: [] });
    const { errors, rut } = validatePlayerInput(input, c.var.today, await validPositionCodes(db));
    if (errors.length) throw new ApiError(400, errors[0].error, `newPlayer.${errors[0].field}`);
    if (await db.prepare('SELECT 1 FROM players WHERE rut=?').bind(rut).first()) throw new ApiError(409, 'rut_duplicado', 'newPlayer.rut');
    playerId = uuid();
    stmts.push(...insertPlayerStatements(db, playerId, input, rut!, c.var.today, true));
  }
  const id = uuid();
  stmts.push(db.prepare('INSERT INTO old_debts (id, player_id, year, amount, concepts, detail, due_on, created_at, created_by) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, playerId, b.year, b.amount, b.concepts.join(','), b.detail, b.dueOn, nowIso(), c.var.userEmail ?? null));
  try {
    await db.batch(stmts);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'deuda_duplicada', 'playerId');
    throw e;
  }
  return c.json({ id, playerId }, 201);
});

debts.put('/debts/:id', async (c) => {
  const b = await parseBody(c, oldDebtFieldsSchema);
  const db = c.env.DB;
  const d = await requireDebt(db, c.req.param('id'), c.var.today);
  if (b.amount < d.paid + d.waived) throw new ApiError(409, 'monto_menor_que_pagado', 'amount', { min: d.paid + d.waived });
  await db.prepare('UPDATE old_debts SET amount=?, concepts=?, detail=?, due_on=? WHERE id=?')
    .bind(b.amount, b.concepts.join(','), b.detail, b.dueOn, d.id).run();
  return c.json(await requireDebt(db, d.id, c.var.today));
});

debts.delete('/debts/:id', async (c) => {
  const db = c.env.DB;
  const d = await requireDebt(db, c.req.param('id'), c.var.today);
  await db.batch([
    db.prepare('DELETE FROM old_debt_payments WHERE debt_id=?').bind(d.id),
    db.prepare('DELETE FROM old_debts WHERE id=?').bind(d.id),
  ]);
  return c.body(null, 204);
});

debts.post('/debts/:id/payments', async (c) => {
  const b = await parseBody(c, oldDebtPaySchema);
  const db = c.env.DB;
  const d = await requireDebt(db, c.req.param('id'), c.var.today);
  if (b.paidOn > c.var.today) throw new ApiError(400, 'fecha_invalida', 'paidOn');
  if (b.amount > d.balance) throw new ApiError(409, 'monto_excede', 'amount', { max: d.balance });
  const id = uuid();
  await db.prepare('INSERT INTO old_debt_payments (id, debt_id, player_id, paid_on, amount, method, note, created_at, created_by) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, d.id, d.playerId, b.paidOn, b.amount, b.method, b.note, nowIso(), c.var.userEmail ?? null).run();
  return c.json({ id }, 201);
});

debts.delete('/debt-payments/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM old_debt_payments WHERE id=?').bind(c.req.param('id')).run();
  return c.body(null, 204);
});

debts.put('/debts/:id/waive', async (c) => {
  const b = await parseBody(c, oldDebtWaiveSchema);
  const db = c.env.DB;
  const d = await requireDebt(db, c.req.param('id'), c.var.today);
  if (b.amount > d.amount - d.paid) throw new ApiError(409, 'monto_excede', 'amount', { max: d.amount - d.paid });
  await db.prepare('UPDATE old_debts SET waived_amount=?, waived_reason=? WHERE id=?').bind(b.amount, b.amount ? b.reason : null, d.id).run();
  return c.json(await requireDebt(db, d.id, c.var.today));
});

debts.get('/fees/how-to-pay', async (c) => c.json({ text: await getHowToPay(c.env.DB) }));

debts.put('/fees/how-to-pay', async (c) => {
  const b = await parseBody(c, howToPaySchema);
  await c.env.DB.prepare("INSERT INTO club_settings (key, value) VALUES ('como_pagar', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .bind(b.text).run();
  return c.json({ text: b.text });
});
