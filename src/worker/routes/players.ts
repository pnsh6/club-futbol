import { Hono } from 'hono';
import { playerCreateSchema, playerFieldsSchema } from '../../shared/schemas';
import { validatePlayerInput } from '../../shared/validation';
import { getPlayerDetail, guardianInserts, insertPlayerStatements, playerColumns, validPositionCodes } from '../db/players';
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

players.get('/players/:id', async (c) => {
  const detail = await getPlayerDetail(c.env.DB, c.req.param('id'), c.var.today);
  if (!detail) throw new ApiError(404, 'no_encontrado');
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
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, 'rut_duplicado', 'rut');
    throw e;
  }
  return c.json({ ok: true });
});
