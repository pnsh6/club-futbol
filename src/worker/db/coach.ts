import { ageOn } from '../../shared/dates';
import { suspensionAfter } from '../../shared/matches';
import { initialName } from '../../shared/names';
import type { CoachEvent, CoachPlayer, MatchPlan, Squad } from '../../shared/types';
import { fileUrl } from './players';
import { blockedByDebt } from './debts';
import { SELECT_MATCH, chrono, leagueSuspensions, playedHistory, toEvent, type MatchRec } from './matches';

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

async function currentSeason(db: D1Database) {
  return db.prepare('SELECT id, name FROM seasons WHERE is_current=1').first<{ id: string; name: string }>();
}

/** Plantel de la categoría para el entrenador: condición, partidos jugados y goles (sin datos de dinero). */
export async function coachSquad(db: D1Database, categoryId: string, today: string): Promise<Squad> {
  const season = await currentSeason(db);
  if (!season) return { total: 0, players: [] };
  const { results } = await db.prepare(
    `SELECT p.id, p.first_names, p.last_names, p.nickname, p.primary_position, p.status, ps.name AS position_name
     FROM enrollments e JOIN players p ON p.id = e.player_id LEFT JOIN positions ps ON ps.code = p.primary_position
     WHERE e.category_id=? AND e.season_id=? AND p.status <> 'baja'`,
  ).bind(categoryId, season.id).all<{ id: string; first_names: string; last_names: string; nickname: string | null; primary_position: string | null; status: string; position_name: string | null }>();
  const h = await playedHistory(db, categoryId, season.id);
  const byLeague = await leagueSuspensions(db, h, categoryId);
  const blocked = await blockedByDebt(db, results.map((r) => r.id), today);
  const players = results.map((r) => {
    const mine = h.matches.map((m) => h.get(m.id, r.id));
    const s = suspensionAfter(mine.map(toEvent));
    return {
      playerId: r.id, name: initialName(r.first_names, r.last_names), nickname: r.nickname,
      position: r.primary_position, positionName: r.position_name,
      injured: r.status === 'lesionado',
      suspended: s.pendingGames > 0 || s.awaitingRuling || byLeague(r.id, null),
      blocked: blocked.has(r.id),
      yellows: s.yellows,
      played: mine.filter((x) => x?.attended).length,
      goals: mine.reduce((a, x) => a + (x?.goals ?? 0), 0),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return { total: h.matches.length, players };
}

/** Detalle futbolístico del jugador en su categoría principal de la temporada actual. */
export async function coachPlayer(db: D1Database, today: string, id: string): Promise<CoachPlayer | null> {
  const p = await db.prepare(`SELECT p.*, ps.name AS position_name FROM players p LEFT JOIN positions ps ON ps.code = p.primary_position WHERE p.id=?`).bind(id).first<any>();
  if (!p) return null;
  const season = await currentSeason(db);
  const enr = season ? await db.prepare(`SELECT e.category_id, e.shirt_number, c.name AS category_name FROM enrollments e JOIN categories c ON c.id = e.category_id
      WHERE e.player_id=? AND e.season_id=? ORDER BY e.role = 'principal' DESC LIMIT 1`).bind(id, season.id).first<{ category_id: string; shirt_number: number | null; category_name: string }>() : null;
  const secCodes: string[] = JSON.parse(p.secondary_positions || '[]');
  const { results: posRows } = await db.prepare('SELECT code, name FROM positions').all<{ code: string; name: string }>();
  const posName = (c: string) => posRows.find((x) => x.code === c)?.name ?? c;

  const out: CoachPlayer = {
    player: {
      id: p.id, firstNames: p.first_names, lastNames: p.last_names, nickname: p.nickname ?? null, photoUrl: fileUrl(p.photo_key),
      age: p.birth_date ? ageOn(p.birth_date, today) : null, shirtNumber: enr?.shirt_number ?? null,
      categoryId: enr?.category_id ?? null, categoryName: enr?.category_name ?? null,
      position: p.primary_position, positionName: p.position_name ?? null, secondary: secCodes.filter((c) => c !== p.primary_position).map(posName),
      status: p.status, statusNote: p.status_note ?? null,
    },
    condition: { injured: p.status === 'lesionado', suspended: false, blocked: (await blockedByDebt(db, [id], today)).has(id), yellows: 0 },
    season: { name: season?.name ?? null, played: 0, total: 0, goals: 0, yellow: 0, red: 0, league: null },
    next: null, matches: [], events: [],
  };
  const events: CoachEvent[] = [];

  if (enr && season) {
    const h = await playedHistory(db, enr.category_id, season.id);
    const byLeague = await leagueSuspensions(db, h, enr.category_id);
    const mine = h.matches.map((m) => ({ m, r: h.get(m.id, id) }));
    const s = suspensionAfter(mine.map((x) => toEvent(x.r)));
    out.condition = { ...out.condition, suspended: s.pendingGames > 0 || s.awaitingRuling || byLeague(id, null), yellows: s.yellows };
    out.season = {
      name: season.name, total: h.matches.length,
      played: mine.filter((x) => x.r?.attended).length,
      goals: mine.reduce((a, x) => a + (x.r?.goals ?? 0), 0),
      yellow: mine.reduce((a, x) => a + (x.r?.yellow ?? 0), 0),
      red: mine.filter((x) => x.r?.red).length,
      league: null,
    };
    out.matches = [...mine].reverse().map(({ m, r }) => ({
      matchId: m.id, date: m.match_date, rival: m.rival, goalsFor: m.goals_for, goalsAgainst: m.goals_against,
      attended: Boolean(r?.attended), goals: r?.goals ?? 0, yellow: r?.yellow ?? 0, red: Boolean(r?.red),
    }));
    // Sanciones: rojas y acumulación de amarillas, en orden.
    let acc = 0;
    for (const { m, r } of mine) {
      acc += r?.yellow ?? 0;
      while (acc >= 3) { acc -= 3; events.push({ kind: 'amarillas', date: m.match_date, text: `3 amarillas · 1 fecha (vs ${m.rival})` }); }
      if (r?.red) events.push({ kind: 'roja', date: m.match_date, text: `Roja vs ${m.rival}${r.red_games ? ` · ${r.red_games} ${r.red_games === 1 ? 'fecha' : 'fechas'}` : ' · esperando fallo de la liga'}` });
    }
    const lg = await db.prepare(`SELECT s.goals, s.yellows FROM league_player_stats s JOIN league_names n ON n.category_id = s.category_id AND n.league_name = s.league_name
                                 WHERE n.player_id=? AND s.category_id=?`).bind(id, enr.category_id).first<{ goals: number; yellows: number }>();
    if (lg) out.season.league = { goals: lg.goals, yellows: lg.yellows };
    const { results: sanc } = await db.prepare(`SELECT s.games, s.first_seen FROM league_sanctions s JOIN league_names n ON n.category_id = s.category_id AND n.league_name = s.league_name
                                                WHERE n.player_id=? AND s.category_id=?`).bind(id, enr.category_id).all<{ games: number; first_seen: string }>();
    for (const x of sanc) events.push({ kind: 'liga', date: x.first_seen.slice(0, 10), text: x.games >= 900 ? 'Expulsado de la liga' : `Castigo de la liga · ${x.games} ${x.games === 1 ? 'fecha' : 'fechas'}` });

    const { results: up } = await db.prepare(`${SELECT_MATCH} WHERE m.category_id=? AND m.season_id=? AND m.played=0 AND m.match_date >= ?`).bind(enr.category_id, season.id, today).all<MatchRec>();
    up.sort(chrono);
    if (up[0]) {
      const st = await db.prepare('SELECT status FROM match_players WHERE match_id=? AND player_id=?').bind(up[0].id, id).first<{ status: any }>();
      if (st) out.next = { matchId: up[0].id, date: up[0].match_date, rival: up[0].rival, status: st.status };
    }
  }

  // Lesiones registradas (desde que existe el historial) o la actual.
  const { results: log } = await db.prepare('SELECT status, note, changed_on FROM player_status_log WHERE player_id=? ORDER BY changed_on, created_at').bind(id).all<{ status: string; note: string | null; changed_on: string }>();
  log.forEach((l, i) => {
    if (l.status !== 'lesionado') return;
    const end = log.slice(i + 1).find((x) => x.status !== 'lesionado');
    events.push({ kind: 'lesion', date: l.changed_on, text: `Lesionado${l.note ? ` · ${l.note}` : ''} · ${ddmm(l.changed_on)}${end ? ` al ${ddmm(end.changed_on)}` : ' · sigue'}` });
  });
  if (!log.some((l) => l.status === 'lesionado') && p.status === 'lesionado') {
    const d = p.status_changed_at ?? today;
    events.push({ kind: 'lesion', date: d, text: `Lesionado${p.status_note ? ` · ${p.status_note}` : ''} · desde ${ddmm(d)}` });
  }
  out.events = events.sort((a, b) => b.date.localeCompare(a.date));
  return out;
}

export async function getPlan(db: D1Database, matchId: string): Promise<MatchPlan | null> {
  const r = await db.prepare('SELECT * FROM match_plans WHERE match_id=?').bind(matchId).first<{ lines: string; slots: string; notes: string | null; updated_at: string }>();
  if (!r) return null;
  return { lines: r.lines.split('-').map(Number), slots: JSON.parse(r.slots), notes: r.notes, updatedAt: r.updated_at };
}
