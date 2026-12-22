import { Hono } from 'hono';
import type { PlayerDetail } from '../../shared/types';
import { playerCreateSchema, playerFieldsSchema, statusChangeSchema } from '../../shared/schemas';
import { validatePlayerInput } from '../../shared/validation';
import { getPlayerDetail, guardianInserts, insertPlayerStatements, listPlayers, playerColumns, validPositionCodes, withFees } from '../db/players';
import { getFeeProvider } from '../fees';
import { ApiError, isUniqueViolation, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';

export const players = new Hono<AppEnv>();

function firstError(errors: { field: string; error: string }[]) {
  if (errors.length) throw new ApiError(400, errors[0].error, errors[0].field);
}

players.post('/players', async (c) => {
  const input = await parseBody(c, playerCreateSchema);
  const { errors, rut } = validatePlayerInput(input, c.var.today, await validPositionCodes(c.env.DB));
  firstError(errors);
  const id = uuid();
  try {
    await c.env.DB.batch(insertPlayerStatements(c.env.DB, id, input, rut!, input.joinedOn));
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'rut_duplicado', 'rut');
    throw e;
  }
  return c.json({ id }, 201);
});

players.get('/players', async (c) => {
  const q = c.req.query();
  const base = await listPlayers(c.env.DB, q, c.var.today);
  let items = withFees(base, await getFeeProvider(c.env, c.var.today).getMany(base.map((i) => i.id)));
  if (q.fee) items = items.filter((i) => i.fee.status === q.fee);
  return c.json({ items });
});

players.get('/players/:id', async (c) => {
  const detail = await getPlayerDetail(c.env.DB, c.req.param('id'), c.var.today);
  if (!detail) throw new ApiError(404, 'no_encontrado');
  detail.fee = (await getFeeProvider(c.env, c.var.today).getMany([detail.player.id])).get(detail.player.id) ?? { status: 'sin_informacion' };
  if (c.var.user.role === 'contador') return c.json(forAccountant(detail));
  return c.json(detail);
});

players.put('/players/:id', async (c) => {
  const id = c.req.param('id');
  const input = await parseBody(c, playerFieldsSchema);
  const exists = await c.env.DB.prepare('SELECT 1 FROM players WHERE id=?').bind(id).first();
  if (!exists) throw new ApiError(404, 'no_encontrado');
  const { errors, rut } = validatePlayerInput(input, c.var.today, await validPositionCodes(c.env.DB));
  firstError(errors);
  const [cols, vals] = playerColumns(input, rut!);
  const db = c.env.DB;
  try {
    await db.batch([
      db.prepare(`UPDATE players SET ${cols.map((k) => `${k}=?`).join(', ')}, updated_at=? WHERE id=?`).bind(...vals, nowIso(), id),
      db.prepare('DELETE FROM guardians WHERE player_id=?').bind(id),
      ...guardianInserts(db, id, input.guardians ?? []),
      // Si el club ya puso la posición, la que propuso el jugador deja de estar pendiente.
      ...(input.primaryPosition ? [
        db.prepare('UPDATE player_proposals SET position=NULL WHERE player_id=?').bind(id),
        db.prepare('DELETE FROM player_proposals WHERE player_id=? AND joined_year IS NULL AND position IS NULL').bind(id),
      ] : []),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'rut_duplicado', 'rut');
    throw e;
  }
  return c.json({ ok: true });
});

players.post('/players/:id/status', async (c) => {
  const id = c.req.param('id');
  const b = await parseBody(c, statusChangeSchema);
  const db = c.env.DB;
  const cur = await db.prepare('SELECT status FROM players WHERE id=?').bind(id).first<{ status: string }>();
  if (!cur) throw new ApiError(404, 'no_encontrado');
  const open = await db.prepare('SELECT * FROM club_periods WHERE player_id=? AND left_on IS NULL').bind(id).first<any>();
  const last = await db.prepare('SELECT MAX(COALESCE(left_on, joined_on)) AS d FROM club_periods WHERE player_id=?').bind(id).first<{ d: string | null }>();
  const stmts: D1PreparedStatement[] = [];
  if (b.status === 'baja') {
    if (!b.leaveReason) throw new ApiError(400, 'motivo_requerido', 'leaveReason');
    if (open) {
      if (b.date < open.joined_on) throw new ApiError(400, 'fecha_invalida', 'date');
      stmts.push(db.prepare('UPDATE club_periods SET left_on=?, leave_reason=? WHERE id=?').bind(b.date, b.leaveReason, open.id));
    }
    // Dado de baja: pierde el acceso a la app.
    stmts.push(
      db.prepare(`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE player_id=? AND role='jugador')`).bind(id),
      db.prepare(`UPDATE users SET active=0, updated_at=? WHERE player_id=? AND role='jugador'`).bind(nowIso(), id),
    );
  } else if (!open) {
    if (last?.d && b.date < last.d) throw new ApiError(400, 'fecha_invalida', 'date');
    stmts.push(db.prepare('INSERT INTO club_periods (id, player_id, joined_on) VALUES (?,?,?)').bind(uuid(), id, b.date));
  }
  stmts.push(
    db.prepare('UPDATE players SET status=?, status_changed_at=?, status_note=?, updated_at=? WHERE id=?').bind(b.status, b.date, b.note, nowIso(), id),
    db.prepare('INSERT INTO player_status_log (id, player_id, status, note, changed_on, created_at) VALUES (?,?,?,?,?,?)').bind(uuid(), id, b.status, b.note, b.date, nowIso()),
  );
  await db.batch(stmts);
  return c.json({ ok: true });
});

/** El contador ve nombre, RUT, categoría y contacto; sin salud, seguro, emergencia ni documentos. */
function forAccountant(d: PlayerDetail): PlayerDetail {
  const p = d.player as any;
  const hidden = ['healthProvider', 'healthProviderName', 'bloodType', 'insuranceCompany', 'insurancePolicy', 'insuranceCoverage', 'insuranceValidUntil',
    'allergies', 'emergencyName', 'emergencyPhone', 'emergencyRelation', 'address', 'profession', 'heightCm', 'weightKg'];
  const player = { ...p, hasInsurance: false };
  for (const k of hidden) player[k] = null;
  return { ...d, player, documents: [] };
}
