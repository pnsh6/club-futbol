import { matchLeagueName, parseLeague, parseLeagueFull, teamKey, teamLabel, type LeagueData, type LeagueFull } from '../shared/league';
import type { Env } from './index';
import { createMatchStatements } from './db/matches';
import { nowIso } from './http';

const TTL = 30 * 60;
const cacheKey = (url: string) => new Request(`https://league-cache.club/${encodeURIComponent(url)}`);
const edgeCache = () => (globalThis as any).caches?.default as Cache | undefined;

export async function fetchLeagueHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (club-futbol)', accept: 'text/html' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function cacheTable(url: string, data: LeagueData & { fetchedAt: string }) {
  const cache = edgeCache();
  if (cache) await cache.put(cacheKey(url), new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${TTL}` } }));
}

/** Tabla y escudos de una serie, con caché de 30 min en el borde. */
export async function readLeagueTable(url: string): Promise<LeagueData & { fetchedAt: string }> {
  const hit = await edgeCache()?.match(cacheKey(url));
  if (hit) return hit.json();
  const data = { ...parseLeague(await fetchLeagueHtml(url)), fetchedAt: new Date().toISOString() };
  await cacheTable(url, data);
  return data;
}

export type LeagueSettings = {
  name: string; siteUrl: string; autoDaily: boolean; importFixture: boolean; importResults: boolean; importStats: boolean; importSanctions: boolean;
  lastRunAt: string | null; lastOk: boolean | null;
};

export async function getLeagueSettings(db: D1Database): Promise<LeagueSettings> {
  const r = await db.prepare('SELECT * FROM league_settings WHERE id=1').first<any>();
  return {
    name: r?.name ?? 'Liga Norte de Fútbol', siteUrl: r?.site_url ?? 'https://liganorte.cl', autoDaily: Boolean(r?.auto_daily ?? 1),
    importFixture: Boolean(r?.import_fixture ?? 1), importResults: Boolean(r?.import_results ?? 1), importStats: Boolean(r?.import_stats ?? 1), importSanctions: Boolean(r?.import_sanctions ?? 1),
    lastRunAt: r?.last_run_at ?? null, lastOk: r?.last_ok === null || r?.last_ok === undefined ? null : Boolean(r.last_ok),
  };
}

export type CategoryRun = { categoryId: string; name: string; ok: boolean; error?: string; teams?: number; created?: number; linked?: number; results?: number; names?: number; sanctions?: number };

const dayDiff = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000;
const minus45 = (t: string) => { const [h, m] = t.split(':').map(Number); const x = h * 60 + m - 45; return x < 0 ? null : `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

type MRec = { id: string; match_date: string; rival: string; kickoff_time: string | null; presentation_time: string | null; field: string | null; goals_for: number | null; league_key: string | null; played: number };

type Sanction = { league_name: string; tr_round: number; games: number; first_seen: string };
type LeagueName = { league_name: string; player_id: string | null; auto: number };

/**
 * Aplica lo leído de una serie a una categoría. Separado de la descarga para poder probarlo.
 * Lee todo en un batch, calcula en memoria y escribe en otro: para D1 son dos consultas sin importar cuántos
 * partidos, castigos o nombres traiga la liga (el plan gratis admite 50 por llamada). Si algo falla, no queda a medias.
 */
export async function applyLeague(db: D1Database, today: string, cat: { id: string; name: string; team: string }, d: LeagueFull, s: LeagueSettings): Promise<CategoryRun> {
  const CURRENT = '(SELECT id FROM seasons WHERE is_current=1)';
  const [seasonRes, matchesRes, sanctionsRes, namesRes, playersRes] = await db.batch<any>([
    db.prepare('SELECT id FROM seasons WHERE is_current=1'),
    db.prepare(`SELECT id, match_date, rival, kickoff_time, presentation_time, field, goals_for, league_key, played FROM matches WHERE category_id=? AND season_id=${CURRENT}`).bind(cat.id),
    db.prepare('SELECT league_name, tr_round, games, first_seen FROM league_sanctions WHERE category_id=?').bind(cat.id),
    db.prepare('SELECT league_name, player_id, auto FROM league_names WHERE category_id=?').bind(cat.id),
    db.prepare(`SELECT p.id, p.first_names AS firstNames, p.last_names AS lastNames FROM enrollments e JOIN players p ON p.id = e.player_id WHERE e.category_id=? AND e.season_id=${CURRENT}`).bind(cat.id),
  ]);
  const season = seasonRes.results[0] as { id: string } | undefined;
  if (!season) return { categoryId: cat.id, name: cat.name, ok: false, error: 'Sin temporada actual' };
  const us = teamKey(cat.team);
  const isUs = (t: string) => teamKey(t) === us;
  const run: CategoryRun = { categoryId: cat.id, name: cat.name, ok: true, teams: Object.keys(d.crests).length, created: 0, linked: 0, results: 0, names: 0, sanctions: 0 };
  const now = nowIso();
  const writes: D1PreparedStatement[] = [];

  if (s.importFixture || s.importResults) {
    const ms = matchesRes.results as MRec[];
    for (const f of d.fixture.filter((x) => isUs(x.home) || isUs(x.away))) {
      const home = isUs(f.home);
      const other = home ? f.away : f.home;
      const ourGoals = home ? f.homeGoals : f.awayGoals, theirGoals = home ? f.awayGoals : f.homeGoals;
      let m = ms.find((x) => x.league_key === f.key);
      if (!m) {
        const cands = ms.filter((x) => !x.league_key && teamKey(x.rival) === teamKey(other) && dayDiff(x.match_date, f.date) <= 14)
          .sort((a, b) => dayDiff(a.match_date, f.date) - dayDiff(b.match_date, f.date));
        m = cands[0];
        if (m) {
          // Partido creado a mano: se vincula y solo se completan los datos que falten.
          writes.push(db.prepare('UPDATE matches SET league_key=?, kickoff_time=COALESCE(kickoff_time, ?), presentation_time=COALESCE(presentation_time, ?), field=COALESCE(field, ?), updated_at=? WHERE id=?')
            .bind(f.key, f.time, f.time ? minus45(f.time) : null, f.field, now, m.id));
          m.league_key = f.key;
          run.linked!++;
        }
      }
      if (!m && s.importFixture && (f.date >= today || (s.importResults && ourGoals !== null))) {
        const { id, stmts } = createMatchStatements(db, season.id, { categoryId: cat.id, date: f.date, rival: teamLabel(other), presentationTime: f.time ? minus45(f.time) : null, kickoffTime: f.time, field: f.field, phrase: null, leagueKey: f.key });
        writes.push(...stmts);
        m = { id, match_date: f.date, rival: teamLabel(other), kickoff_time: f.time, presentation_time: null, field: f.field, goals_for: null, league_key: f.key, played: 0 };
        ms.push(m);
        run.created!++;
      }
      if (m && s.importResults && ourGoals !== null && theirGoals !== null && m.goals_for === null) {
        writes.push(db.prepare('UPDATE matches SET goals_for=?, goals_against=?, played=1, updated_at=? WHERE id=? AND goals_for IS NULL').bind(ourGoals, theirGoals, now, m.id));
        m.goals_for = ourGoals;
        run.results!++;
      }
    }
  }

  const ours = <T extends { team: string }>(xs: T[]) => xs.filter((x) => isUs(x.team));
  const names = new Set<string>();
  if (s.importStats) {
    const stats = new Map<string, { goals: number; yellows: number }>();
    for (const x of ours(d.scorers)) stats.set(x.name, { goals: x.value, yellows: stats.get(x.name)?.yellows ?? 0 });
    for (const x of ours(d.yellows)) stats.set(x.name, { goals: stats.get(x.name)?.goals ?? 0, yellows: x.value });
    writes.push(db.prepare('DELETE FROM league_player_stats WHERE category_id=?').bind(cat.id));
    for (const [n, v] of stats) { names.add(n); writes.push(db.prepare('INSERT INTO league_player_stats (category_id, league_name, goals, yellows, updated_at) VALUES (?,?,?,?,?)').bind(cat.id, n, v.goals, v.yellows, now)); }
  }
  // Castigos ya guardados más los de esta lectura (first_seen se conserva).
  const sanctionKey = (name: string, round: number) => `${name}|${round}`;
  const sanctions = new Map((sanctionsRes.results as Sanction[]).map((x) => [sanctionKey(x.league_name, x.tr_round), x]));
  if (s.importSanctions) {
    for (const x of d.sanctions.filter((y) => isUs(y.team))) {
      names.add(x.name);
      const round = x.trRound ?? 0;
      const seen = sanctions.get(sanctionKey(x.name, round));
      sanctions.set(sanctionKey(x.name, round), { league_name: x.name, tr_round: round, games: x.games, first_seen: seen?.first_seen ?? today });
      writes.push(db.prepare(`INSERT INTO league_sanctions (category_id, league_name, games, tr_round, return_round, state, reason, first_seen) VALUES (?,?,?,?,?,?,?,?)
                                  ON CONFLICT (category_id, league_name, tr_round) DO UPDATE SET games=excluded.games, return_round=excluded.return_round, state=excluded.state, reason=excluded.reason`)
        .bind(cat.id, x.name, x.games, round, x.returnRound, x.state, x.reason, today));
      if (!seen) run.sanctions!++;
    }
  }

  if (names.size) {
    const players = playersRes.results as { id: string; firstNames: string; lastNames: string }[];
    const linked = new Map((namesRes.results as LeagueName[]).map((x) => [x.league_name, x]));
    for (const n of names) {
      const known = linked.get(n);
      if (known && !known.auto) continue; // decidido a mano (vincular o quitar): no se toca
      const pid = matchLeagueName(n, players);
      // auto=1 en el UPDATE: si alguien lo decidió a mano mientras se leía la liga, manda esa decisión.
      if (known) {
        if (known.player_id !== pid) writes.push(db.prepare('UPDATE league_names SET player_id=? WHERE category_id=? AND league_name=? AND auto=1').bind(pid, cat.id, n));
      } else {
        writes.push(db.prepare('INSERT INTO league_names (category_id, league_name, player_id, auto) VALUES (?,?,?,1)').bind(cat.id, n, pid));
        run.names!++;
      }
      linked.set(n, { league_name: n, player_id: pid, auto: 1 });
    }
    // Si la planilla tiene una roja sin fechas y la liga publicó el castigo, se anotan las fechas.
    const bySanction = [...sanctions.values()].sort((a, b) => (a.league_name < b.league_name ? -1 : a.league_name > b.league_name ? 1 : a.tr_round - b.tr_round));
    for (const x of bySanction) {
      const pid = linked.get(x.league_name)?.player_id;
      if (!pid) continue;
      writes.push(db.prepare(`UPDATE match_players SET red_games=? WHERE player_id=? AND red=1 AND red_games IS NULL AND match_id = (
                                SELECT m.id FROM matches m JOIN match_players mp ON mp.match_id = m.id AND mp.player_id=?
                                WHERE m.category_id=? AND m.season_id=? AND m.played=1 AND m.match_date <= ? AND mp.red=1 ORDER BY m.match_date DESC LIMIT 1)`)
        .bind(x.games, pid, pid, cat.id, season.id, x.first_seen));
    }
  }
  if (writes.length) await db.batch(writes);
  return run;
}

/** Lee la liga para todas las categorías configuradas y guarda el resultado. */
/** onlyCategoryId: leer solo esa serie (botón de cada categoría). */
export async function syncLeague(env: Env, today: string, getHtml: (url: string) => Promise<string> = fetchLeagueHtml, onlyCategoryId?: string): Promise<CategoryRun[]> {
  const db = env.DB;
  const s = await getLeagueSettings(db);
  const { results: cats } = await db.prepare(`SELECT c.id, c.name, sc.league_url, sc.league_team FROM categories c
                                                 JOIN season_categories sc ON sc.category_id = c.id AND sc.season_id = (SELECT id FROM seasons WHERE is_current=1)
                                                 WHERE sc.active=1 AND sc.league_url IS NOT NULL AND sc.league_team IS NOT NULL ORDER BY c.sort, c.name`)
    .all<{ id: string; name: string; league_url: string; league_team: string }>();
  const out: CategoryRun[] = [];
  for (const c of cats.filter((x) => !onlyCategoryId || x.id === onlyCategoryId)) {
    let run: CategoryRun;
    try {
      const html = await getHtml(c.league_url);
      const d = parseLeagueFull(html);
      if (d.groups.length === 0 && d.fixture.length === 0) throw new Error('La página no tiene tabla ni fixture');
      await cacheTable(c.league_url, { groups: d.groups, crests: d.crests, fetchedAt: new Date().toISOString() });
      run = await applyLeague(db, today, { id: c.id, name: c.name, team: c.league_team }, d, s);
    } catch (e: any) {
      run = { categoryId: c.id, name: c.name, ok: false, error: String(e?.message ?? e).slice(0, 200) };
    }
    out.push(run);
    await db.prepare('INSERT INTO league_runs (category_id, ran_at, ok, info) VALUES (?,?,?,?) ON CONFLICT (category_id) DO UPDATE SET ran_at=excluded.ran_at, ok=excluded.ok, info=excluded.info')
      .bind(c.id, nowIso(), run.ok ? 1 : 0, JSON.stringify(run)).run();
  }
  if (!onlyCategoryId) await db.prepare('UPDATE league_settings SET last_run_at=?, last_ok=? WHERE id=1').bind(nowIso(), out.every((r) => r.ok) ? 1 : 0).run();
  return out;
}
