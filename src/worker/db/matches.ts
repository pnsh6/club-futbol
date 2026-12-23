import { countMarks, suspensionAfter, suspensionLeft, EXPELLED, teamStats, type CallStatus, type CardEvent } from '../../shared/matches';
import { displayName, initialName } from '../../shared/names';
import type { MatchDetail, MatchListItem, MatchRow, MatchStats, MatchSummary, PlayerSports } from '../../shared/types';
import { getFeeProvider } from '../fees';
import type { Env } from '../index';
import { fileUrl } from './players';
import { nowIso, uuid } from '../http';

type NewMatch = { categoryId: string; date: string; rival: string; presentationTime: string | null; kickoffTime: string | null; field: string | null; phrase: string | null; leagueKey?: string | null };

/** Sentencias para crear el partido con todos los inscritos activos de la categoría en "por confirmar". */
export function createMatchStatements(db: D1Database, seasonId: string, b: NewMatch): { id: string; stmts: D1PreparedStatement[] } {
  const id = uuid();
  const now = nowIso();
  return {
    id,
    stmts: [
      db.prepare(`INSERT INTO matches (id, category_id, season_id, match_date, rival, presentation_time, kickoff_time, field, phrase, league_key, created_at, updated_at)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(id, b.categoryId, seasonId, b.date, b.rival, b.presentationTime, b.kickoffTime, b.field, b.phrase, b.leagueKey ?? null, now, now),
      db.prepare(`INSERT INTO match_players (match_id, player_id, kind)
                  SELECT ?, e.player_id, 'plantel' FROM enrollments e JOIN players p ON p.id = e.player_id
                  WHERE e.category_id=? AND e.season_id=? AND p.status <> 'baja'`)
        .bind(id, b.categoryId, seasonId),
    ],
  };
}

export async function createMatch(db: D1Database, seasonId: string, b: NewMatch): Promise<string> {
  const { id, stmts } = createMatchStatements(db, seasonId, b);
  await db.batch(stmts);
  return id;
}

export type MatchRec = {
  id: string; category_id: string; category_name: string; season_id: string; match_date: string; rival: string;
  presentation_time: string | null; kickoff_time: string | null; field: string | null; phrase: string | null;
  goals_for: number | null; goals_against: number | null; played: number; created_at: string;
};
export type MP = {
  match_id: string; player_id: string; kind: 'plantel' | 'apoyo'; status: CallStatus; note: string | null;
  attended: number; goals: number; yellow: number; red: number; red_games: number | null;
};

export const SELECT_MATCH = 'SELECT m.*, c.name AS category_name FROM matches m JOIN categories c ON c.id = m.category_id';

/** Orden cronológico estable: fecha, hora de partido, creación. */
export const chrono = (a: MatchRec, b: MatchRec) =>
  a.match_date.localeCompare(b.match_date) || (a.kickoff_time ?? '').localeCompare(b.kickoff_time ?? '') || a.created_at.localeCompare(b.created_at);

export const toEvent = (mp: MP | undefined): CardEvent => ({ yellow: mp?.yellow ?? 0, red: Boolean(mp?.red), redGames: mp?.red_games ?? null });

/** Partidos jugados de una categoría/temporada, en orden, con las filas de cada uno por jugador. */
export async function playedHistory(db: D1Database, categoryId: string, seasonId: string) {
  const { results: ms } = await db.prepare(`${SELECT_MATCH} WHERE m.category_id=? AND m.season_id=? AND m.played=1`).bind(categoryId, seasonId).all<MatchRec>();
  ms.sort(chrono);
  const { results: mps } = await db
    .prepare('SELECT mp.* FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE m.category_id=? AND m.season_id=? AND m.played=1')
    .bind(categoryId, seasonId).all<MP>();
  const by = new Map<string, MP>(mps.map((r) => [`${r.match_id}|${r.player_id}`, r]));
  return { matches: ms, get: (matchId: string, playerId: string) => by.get(`${matchId}|${playerId}`) };
}

/** Partidos jugados antes de `m` (o todos si m es null). */
export function before(h: Awaited<ReturnType<typeof playedHistory>>, m: MatchRec | null) {
  return m ? h.matches.filter((x) => x.id !== m.id && chrono(x, m) < 0) : h.matches;
}

/**
 * Castigos de la liga para jugadores vinculados: devuelve, para un partido (o null = el próximo),
 * cuántas fechas le quedan al jugador (0 = puede jugar, Infinity = expulsado de la liga). Fechas cumplidas = partidos jugados de la categoría después del
 * último partido jugado antes de que apareciera el castigo; 900+ fechas = expulsado de la liga.
 */
export async function leagueGamesLeft(db: D1Database, h: Awaited<ReturnType<typeof playedHistory>>, categoryId: string) {
  const { results } = await db.prepare(`SELECT n.player_id, s.games, s.first_seen FROM league_sanctions s
                                        JOIN league_names n ON n.category_id = s.category_id AND n.league_name = s.league_name
                                        WHERE s.category_id=? AND n.player_id IS NOT NULL`).bind(categoryId).all<{ player_id: string; games: number; first_seen: string }>();
  return (playerId: string, target: MatchRec | null) => results.reduce((most, r) => {
    if (r.player_id !== playerId) return most;
    const expelledOn = h.matches.filter((x) => x.match_date <= r.first_seen).map((x) => x.match_date).pop() ?? r.first_seen;
    if (target && target.match_date <= expelledOn) return most;
    if (r.games >= EXPELLED) return Infinity;
    const served = before(h, target).filter((x) => x.match_date > expelledOn).length;
    return Math.max(most, r.games - served);
  }, 0);
}

/** Lo mismo, como sí o no: ¿sigue suspendido por la liga? */
export async function leagueSuspensions(...args: Parameters<typeof leagueGamesLeft>) {
  const left = await leagueGamesLeft(...args);
  return (playerId: string, target: MatchRec | null) => left(playerId, target) > 0;
}

export async function getMatch(db: D1Database, id: string): Promise<MatchRec | null> {
  return db.prepare(`${SELECT_MATCH} WHERE m.id=?`).bind(id).first<MatchRec>();
}

type DetailRow = MP & {
  nickname: string | null; first_names: string; last_names: string; primary_position: string | null; position_name: string | null; player_status: string; category_name: string | null;
};

/**
 * Convocados de varios partidos, con cuotas y suspensiones. Cada cosa se lee una sola vez para todos
 * (y el historial una vez por categoría y temporada): el plan gratis de D1 admite 50 consultas por llamada.
 */
async function loadMatchRows(env: Env, today: string, ms: MatchRec[]): Promise<Map<string, MatchRow[]>> {
  const db = env.DB;
  const called = new Map<string, DetailRow[]>(ms.map((m) => [m.id, []]));
  for (let i = 0; i < ms.length; i += 90) {
    const chunk = ms.slice(i, i + 90).map((m) => m.id);
    const { results } = await db
      .prepare(
        `SELECT mp.*, p.nickname, p.first_names, p.last_names, p.primary_position, p.status AS player_status,
                (SELECT ps.name FROM positions ps WHERE ps.code = p.primary_position) AS position_name,
                (SELECT c.name FROM enrollments e JOIN categories c ON c.id = e.category_id
                  WHERE e.player_id = p.id AND e.season_id = m.season_id ORDER BY e.role = 'principal' DESC LIMIT 1) AS category_name
         FROM match_players mp JOIN players p ON p.id = mp.player_id JOIN matches m ON m.id = mp.match_id
         WHERE mp.match_id IN (${chunk.map(() => '?').join(',')})`,
      )
      .bind(...chunk).all<DetailRow>();
    for (const r of results) called.get(r.match_id)!.push(r);
  }
  const playerIds = [...new Set([...called.values()].flat().map((r) => r.player_id))];
  const fees = await getFeeProvider(env, today).getMany(playerIds);

  type History = { h: Awaited<ReturnType<typeof playedHistory>>; byLeague: Awaited<ReturnType<typeof leagueSuspensions>> };
  const histories = new Map<string, History>();
  const out = new Map<string, MatchRow[]>();
  for (const m of ms) {
    const key = `${m.category_id}|${m.season_id}`;
    let hist = histories.get(key);
    if (!hist) {
      const h = await playedHistory(db, m.category_id, m.season_id);
      hist = { h, byLeague: await leagueSuspensions(db, h, m.category_id) };
      histories.set(key, hist);
    }
    const { h, byLeague } = hist;
    const prev = before(h, m);
    out.set(m.id, called.get(m.id)!.map((r) => {
      const past = prev.map((x) => toEvent(h.get(x.id, r.player_id)));
      const s = suspensionAfter(past);
      const after = m.played ? suspensionAfter([...past, toEvent(r)]) : s;
      return {
        playerId: r.player_id,
        name: displayName(r.nickname, r.first_names, r.last_names),
        categoryName: r.category_name ?? '',
        kind: r.kind,
        status: r.status,
        note: r.note,
        goalkeeper: r.primary_position === 'AR',
        injured: r.player_status === 'lesionado',
        owes: fees.get(r.player_id)?.status === 'atrasado',
        suspended: s.pendingGames > 0 || s.awaitingRuling || byLeague(r.player_id, m),
        blocked: !!fees.get(r.player_id)?.oldDebt?.overdue,
        attended: Boolean(r.attended),
        goals: r.goals,
        yellow: r.yellow,
        red: Boolean(r.red),
        redGames: r.red_games,
        yellowsAfter: after.yellows,
        position: r.primary_position,
        positionName: r.position_name,
      };
    }));
  }
  return out;
}

export async function loadMatchDetail(env: Env, today: string, id: string): Promise<MatchDetail | null> {
  const db = env.DB;
  const m = await getMatch(db, id);
  if (!m) return null;
  const rows = (await loadMatchRows(env, today, [m])).get(m.id)!;
  const { results: photos } = await db.prepare('SELECT id, file_key FROM match_photos WHERE match_id=? ORDER BY uploaded_at').bind(id).all<{ id: string; file_key: string }>();
  return {
    match: {
      id: m.id, categoryId: m.category_id, categoryName: m.category_name, date: m.match_date, rival: m.rival,
      presentationTime: m.presentation_time, kickoffTime: m.kickoff_time, field: m.field, phrase: m.phrase,
      played: Boolean(m.played), goalsFor: m.goals_for, goalsAgainst: m.goals_against,
    },
    rows,
    photos: photos.map((p) => ({ id: p.id, url: fileUrl(p.file_key)! })),
  };
}

export async function listMatches(env: Env, today: string, categoryId: string | undefined, playerId?: string | null): Promise<MatchListItem[]> {
  const db = env.DB;
  const where = categoryId ? 'WHERE m.season_id = (SELECT id FROM seasons WHERE is_current=1) AND m.category_id=?' : 'WHERE m.season_id = (SELECT id FROM seasons WHERE is_current=1)';
  const stmt = db.prepare(`${SELECT_MATCH} ${where}`);
  const { results: ms } = await (categoryId ? stmt.bind(categoryId) : stmt).all<MatchRec>();
  return toListItems(env, today, ms, playerId);
}

/** Partidos de la temporada a los que el jugador va de apoyo, en categorías donde no está inscrito. */
export async function supportMatches(env: Env, today: string, playerId: string): Promise<MatchListItem[]> {
  const { results: ms } = await env.DB.prepare(`${SELECT_MATCH} JOIN match_players mp ON mp.match_id = m.id AND mp.player_id = ?1
      WHERE m.season_id = (SELECT id FROM seasons WHERE is_current=1)
        AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.player_id = ?1 AND e.season_id = m.season_id AND e.category_id = m.category_id)`)
    .bind(playerId).all<MatchRec>();
  return toListItems(env, today, ms, playerId);
}

async function toListItems(env: Env, today: string, ms: MatchRec[], playerId?: string | null): Promise<MatchListItem[]> {
  const rowsOf = await loadMatchRows(env, today, ms);
  const items: MatchListItem[] = ms.map((m) => {
    const rows = rowsOf.get(m.id)!;
    const me = playerId ? rows.find((r) => r.playerId === playerId) : undefined;
    return {
      id: m.id, categoryId: m.category_id, categoryName: m.category_name, date: m.match_date, rival: m.rival, kickoffTime: m.kickoff_time, field: m.field,
      played: Boolean(m.played), goalsFor: m.goals_for, goalsAgainst: m.goals_against,
      counts: countMarks(rows), attended: rows.filter((r) => r.attended).length,
      yellows: rows.reduce((a, r) => a + r.yellow, 0), reds: rows.filter((r) => r.red).length,
      presentationTime: m.presentation_time,
      ...(playerId ? { mine: me ? { status: me.status, blocked: me.suspended || me.injured, attended: me.attended, goals: me.goals, yellow: me.yellow, red: me.red } : null } : {}),
    };
  });
  const upcoming = items.filter((i) => !i.played).sort((a, b) => a.date.localeCompare(b.date) || (a.kickoffTime ?? '').localeCompare(b.kickoffTime ?? ''));
  const played = items.filter((i) => i.played).sort((a, b) => b.date.localeCompare(a.date) || (b.kickoffTime ?? '').localeCompare(a.kickoffTime ?? ''));
  return [...upcoming, ...played];
}

/** Resumen de un partido jugado para un jugador: resultado, goles y solo su propia participación. */
export async function matchSummary(db: D1Database, m: MatchRec, playerId: string): Promise<MatchSummary> {
  const { results } = await db.prepare(`SELECT mp.player_id, mp.goals, p.first_names, p.last_names FROM match_players mp JOIN players p ON p.id = mp.player_id
      WHERE mp.match_id=? AND mp.goals > 0 ORDER BY mp.goals DESC, p.last_names`).bind(m.id).all<{ player_id: string; goals: number; first_names: string; last_names: string }>();
  const me = await db.prepare('SELECT * FROM match_players WHERE match_id=? AND player_id=?').bind(m.id, playerId).first<MP>();
  return {
    match: { id: m.id, categoryId: m.category_id, categoryName: m.category_name, date: m.match_date, rival: m.rival, goalsFor: m.goals_for, goalsAgainst: m.goals_against },
    scorers: results.map((r) => ({ playerId: r.player_id, name: initialName(r.first_names, r.last_names), goals: r.goals })),
    mine: me ? { attended: Boolean(me.attended), goals: me.goals, yellow: me.yellow, red: Boolean(me.red) } : null,
  };
}

/** Asistencia y tarjetas del jugador en su categoría principal de la temporada actual. */
export async function playerSports(db: D1Database, playerId: string): Promise<PlayerSports> {
  const enr = await db
    .prepare(`SELECT e.category_id, s.id AS season_id, s.name AS season_name FROM enrollments e JOIN seasons s ON s.id = e.season_id
              WHERE e.player_id=? AND s.is_current=1 ORDER BY e.role = 'principal' DESC LIMIT 1`)
    .bind(playerId).first<{ category_id: string; season_id: string; season_name: string }>();
  if (!enr) return { seasonName: null, played: 0, total: 0, goals: 0, yellow: 0, red: 0, suspended: false, suspension: null };
  const h = await playedHistory(db, enr.category_id, enr.season_id);
  const mine = h.matches.map((m) => h.get(m.id, playerId));
  const s = suspensionAfter(mine.map(toEvent));
  const suspension = suspensionLeft(s, (await leagueGamesLeft(db, h, enr.category_id))(playerId, null));
  return {
    seasonName: enr.season_name,
    played: mine.filter((x) => x?.attended).length,
    total: h.matches.length,
    goals: mine.reduce((a, x) => a + (x?.goals ?? 0), 0),
    yellow: mine.reduce((a, x) => a + (x?.yellow ?? 0), 0),
    red: mine.filter((x) => x?.red).length,
    suspended: suspension !== null,
    suspension,
  };
}

/** Rendimiento de la temporada actual en una categoría: equipo y jugadores (según planilla). */
export async function matchStats(db: D1Database, categoryId: string): Promise<MatchStats> {
  const season = await db.prepare('SELECT id, name FROM seasons WHERE is_current=1').first<{ id: string; name: string }>();
  if (!season) return { seasonName: null, team: teamStats([]), players: [], league: { goals: [], yellows: [] } };
  const h = await playedHistory(db, categoryId, season.id);
  const { results } = await db
    .prepare(`SELECT mp.player_id, p.first_names, p.last_names, SUM(mp.goals) AS goals, SUM(mp.attended) AS attended,
                     SUM(mp.yellow) AS yellow, SUM(mp.red) AS red
              FROM match_players mp JOIN matches m ON m.id = mp.match_id JOIN players p ON p.id = mp.player_id
              WHERE m.category_id=? AND m.season_id=? AND m.played=1 AND mp.attended=1
              GROUP BY mp.player_id`)
    .bind(categoryId, season.id).all<{ player_id: string; first_names: string; last_names: string; goals: number; attended: number; yellow: number; red: number }>();
  const att = new Map<string, number>();
  const { results: counts } = await db
    .prepare('SELECT mp.match_id, COUNT(*) AS n FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE m.category_id=? AND m.season_id=? AND m.played=1 AND mp.attended=1 GROUP BY mp.match_id')
    .bind(categoryId, season.id).all<{ match_id: string; n: number }>();
  for (const r of counts) att.set(r.match_id, r.n);
  const { results: lg } = await db.prepare(`SELECT s.league_name, s.goals, s.yellows, n.player_id, p.first_names, p.last_names FROM league_player_stats s
      LEFT JOIN league_names n ON n.category_id = s.category_id AND n.league_name = s.league_name LEFT JOIN players p ON p.id = n.player_id
      WHERE s.category_id=?`).bind(categoryId).all<{ league_name: string; goals: number; yellows: number; player_id: string | null; first_names: string | null; last_names: string | null }>();
  const lname = (r: (typeof lg)[number]) => (r.player_id ? initialName(r.first_names, r.last_names) : r.league_name.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()));
  const top = (k: 'goals' | 'yellows') => lg.filter((r) => r[k] > 0).sort((a, b) => b[k] - a[k]).map((r) => ({ name: lname(r), playerId: r.player_id, value: r[k] }));
  return {
    league: { goals: top('goals'), yellows: top('yellows') },
    seasonName: season.name,
    team: teamStats(h.matches.map((m) => ({ goalsFor: m.goals_for, goalsAgainst: m.goals_against, attended: att.get(m.id) ?? 0 }))),
    players: results.map((r) => ({ playerId: r.player_id, name: initialName(r.first_names, r.last_names), goals: r.goals, attended: r.attended, yellow: r.yellow, red: r.red })),
  };
}
