import { Hono } from 'hono';
import { normalizePhone } from '../../shared/phone';
import { shortName } from '../../shared/names';
import { joinedOnSchema, proposalReviewSchema, selfDataSchema } from '../../shared/schemas';
import type { ProposalItem } from '../../shared/types';
import { fileUrl, validPositionCodes } from '../db/players';
import { ApiError, nowIso, parseBody, uuid } from '../http';
import type { AppEnv } from '../index';
import { MB, readFile } from './files';

/** Datos que completa el propio jugador, y lo que el club confirma después (posición y fecha de ingreso). */
export const self = new Hono<AppEnv>();

type Row = { id: string; birth_date: string; primary_position: string | null; photo_key: string | null; joined_estimated: number };

async function requirePlayer(db: D1Database, id: string): Promise<Row> {
  const r = await db.prepare(`SELECT p.id, p.birth_date, p.primary_position, p.photo_key,
      EXISTS (SELECT 1 FROM club_periods cp WHERE cp.player_id = p.id AND cp.left_on IS NULL AND cp.joined_estimated = 1) AS joined_estimated
    FROM players p WHERE p.id=?`).bind(id).first<Row>();
  if (!r) throw new ApiError(404, 'no_encontrado');
  return r;
}

/** Solo el dueño de la ficha: ni siquiera el super usuario entra por aquí (él usa la edición normal). */
function requireOwn(c: any) {
  if (c.var.user.playerId !== c.req.param('id')) throw new ApiError(403, 'sin_permiso');
}

self.put('/players/:id/self', async (c) => {
  requireOwn(c);
  const db = c.env.DB;
  const p = await requirePlayer(db, c.req.param('id'));
  const b = await parseBody(c, selfDataSchema);
  const phone = normalizePhone(b.phone);
  if (!phone) throw new ApiError(400, 'telefono_invalido', 'phone');
  const emergencyPhone = normalizePhone(b.emergencyPhone);
  if (!emergencyPhone) throw new ApiError(400, 'telefono_invalido', 'emergencyPhone');
  if (emergencyPhone === phone) throw new ApiError(400, 'telefono_repetido', 'emergencyPhone');
  // Solo se propone lo que el club todavía no tiene; lo ya confirmado no lo cambia el jugador.
  const joinedYear = p.joined_estimated ? b.joinedYear : null;
  const position = p.primary_position ? null : b.position;
  if (joinedYear !== null && (joinedYear > Number(c.var.today.slice(0, 4)) || joinedYear <= Number(p.birth_date.slice(0, 4)))) throw new ApiError(400, 'anio_invalido', 'joinedYear');
  if (position && !(await validPositionCodes(db)).has(position)) throw new ApiError(400, 'posicion_invalida', 'position');
  const now = nowIso();
  await db.batch([
    db.prepare(`UPDATE players SET phone=?, emergency_name=?, emergency_phone=?, emergency_relation=?, email=?, instagram=?, nickname=?, address=?, profession=?,
        health_provider=?, health_provider_name=?, updated_at=? WHERE id=?`)
      .bind(phone, b.emergencyName, emergencyPhone, b.emergencyRelation, b.email, b.instagram ?? null, b.nickname, b.address, b.profession,
        b.healthProvider, b.healthProvider && b.healthProvider !== 'fonasa' ? b.healthProviderName : null, now, p.id),
    db.prepare("UPDATE users SET phone=?, updated_at=? WHERE player_id=? AND role='jugador'").bind(phone, now, p.id),
    joinedYear !== null || position
      ? db.prepare(`INSERT INTO player_proposals (player_id, joined_year, position, created_at) VALUES (?,?,?,?)
          ON CONFLICT(player_id) DO UPDATE SET joined_year=excluded.joined_year, position=excluded.position, created_at=excluded.created_at`).bind(p.id, joinedYear, position, now)
      : db.prepare('DELETE FROM player_proposals WHERE player_id=?').bind(p.id),
  ]);
  return c.json({ ok: true });
});

self.put('/players/:id/self-photo', async (c) => {
  requireOwn(c);
  if (!c.env.FILES) throw new ApiError(503, 'almacenamiento_no_configurado');
  const p = await requirePlayer(c.env.DB, c.req.param('id'));
  const { file } = await readFile(c, ['image/jpeg', 'image/png', 'image/webp'], 5 * MB);
  const key = `photos/${p.id}/${uuid()}`;
  await c.env.FILES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  await c.env.DB.prepare('UPDATE players SET photo_key=?, updated_at=? WHERE id=?').bind(key, nowIso(), p.id).run();
  if (p.photo_key) await c.env.FILES.delete(p.photo_key);
  return c.json({ photoUrl: fileUrl(key) });
});

// --- Lo que revisa el club ---

self.get('/proposals', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT x.player_id, x.joined_year, x.position, p.first_names, p.last_names, ps.name AS position_name,
      (SELECT cat.name FROM enrollments e JOIN categories cat ON cat.id = e.category_id JOIN seasons s ON s.id = e.season_id AND s.is_current = 1
        WHERE e.player_id = p.id ORDER BY e.role = 'principal' DESC LIMIT 1) AS category_name
    FROM player_proposals x JOIN players p ON p.id = x.player_id LEFT JOIN positions ps ON ps.code = x.position
    WHERE p.status <> 'baja' ORDER BY x.created_at`).all<any>();
  const items: ProposalItem[] = results.map((r) => ({
    playerId: r.player_id, fullName: `${r.first_names} ${r.last_names}`, shortName: shortName(r.first_names, r.last_names),
    joinedYear: r.joined_year, position: r.position, positionName: r.position_name, categoryName: r.category_name,
  }));
  return c.json({ items });
});

/** Fecha de ingreso del período vigente, corregida por el club. Deja de ser estimada. */
async function joinedOnStatements(db: D1Database, playerId: string, joinedOn: string, today: string): Promise<D1PreparedStatement[]> {
  if (joinedOn > today) throw new ApiError(400, 'fecha_invalida', 'joinedOn');
  const { results } = await db.prepare('SELECT id, left_on FROM club_periods WHERE player_id=?').bind(playerId).all<{ id: string; left_on: string | null }>();
  const open = results.find((r) => !r.left_on);
  if (!open) throw new ApiError(409, 'sin_periodo_vigente', 'joinedOn');
  if (results.some((r) => r.left_on && joinedOn < r.left_on)) throw new ApiError(400, 'fecha_invalida', 'joinedOn');
  return [db.prepare('UPDATE club_periods SET joined_on=?, joined_estimated=0 WHERE id=?').bind(joinedOn, open.id)];
}

self.put('/players/:id/joined-on', async (c) => {
  const db = c.env.DB;
  const p = await requirePlayer(db, c.req.param('id'));
  const b = await parseBody(c, joinedOnSchema);
  await db.batch([
    ...(await joinedOnStatements(db, p.id, b.joinedOn, c.var.today)),
    db.prepare('UPDATE player_proposals SET joined_year=NULL WHERE player_id=?').bind(p.id),
    db.prepare('DELETE FROM player_proposals WHERE player_id=? AND joined_year IS NULL AND position IS NULL').bind(p.id),
  ]);
  return c.json({ ok: true });
});

self.post('/players/:id/proposal', async (c) => {
  const db = c.env.DB;
  const p = await requirePlayer(db, c.req.param('id'));
  const { accept } = await parseBody(c, proposalReviewSchema);
  const x = await db.prepare('SELECT joined_year, position FROM player_proposals WHERE player_id=?').bind(p.id).first<{ joined_year: number | null; position: string | null }>();
  if (!x) throw new ApiError(404, 'no_encontrado');
  const stmts: D1PreparedStatement[] = [];
  if (accept) {
    if (x.joined_year !== null && p.joined_estimated) stmts.push(...(await joinedOnStatements(db, p.id, `${x.joined_year}-01-01`, c.var.today)));
    if (x.position && !p.primary_position) {
      // Si el club ya la tenía como secundaria, pasa a principal y no queda repetida.
      stmts.push(db.prepare(`UPDATE players SET primary_position=?1, updated_at=?2,
          secondary_positions=(SELECT json_group_array(value) FROM json_each(COALESCE(NULLIF(secondary_positions, ''), '[]')) WHERE value <> ?1) WHERE id=?3`).bind(x.position, nowIso(), p.id));
    }
  }
  stmts.push(db.prepare('DELETE FROM player_proposals WHERE player_id=?').bind(p.id));
  await db.batch(stmts);
  return c.json({ ok: true });
});
