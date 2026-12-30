/**
 * Lectura de la página de una serie en liganorte.cl (HTML, sin API).
 * Desde diciembre de 2026 el sitio usa un diseño propio (clases `lnf-`); el anterior (JoomSport) se sigue entendiendo.
 */

export type LeagueRow = {
  pos: number; team: string; crest: string | null;
  pts: number; pj: number; pg: number; pe: number; pp: number; gf: number; gc: number; dg: number;
  form: ('G' | 'E' | 'P')[];
};
export type LeagueGroup = { name: string; rows: LeagueRow[] };
export type LeagueData = { groups: LeagueGroup[]; crests: Record<string, string> };

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const text = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const num = (s: string) => { const n = parseInt(text(s), 10); return Number.isFinite(n) ? n : 0; };
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? null;

/** Escudo real de un <img>: data-src (carga diferida) o src si no es el marcador vacío. */
function imgUrl(tag: string): string | null {
  const ds = attr(tag, 'data-src');
  if (ds && /^https?:/.test(ds)) return ds;
  const s = attr(tag, 'src');
  return s && /^https?:/.test(s) ? s : null;
}

/** Panel de una pestaña de la serie (tabla, resultados, fixture, jugadores...) en el diseño nuevo. */
function panel(html: string, name: string): string {
  // Con indexOf y no con una expresión regular: la página pesa ~250 KB y el plan gratis da 10 ms de CPU por lectura.
  const mark = 'role="tabpanel" id="lnf-serie-';
  for (let at = html.indexOf(mark); at >= 0;) {
    const next = html.indexOf(mark, at + mark.length);
    if (html.slice(at + mark.length, at + mark.length + 40).replace(/^\d+-p-/, '').startsWith(`${name}"`)) return html.slice(at, next < 0 ? undefined : next);
    at = next;
  }
  return '';
}
const isNew = (html: string) => html.includes('role="tabpanel" id="lnf-serie-');

/** Filas del cuerpo de una tabla nueva, por título de columna ("PTS", "Jugador"...). Las filas de aviso ("Sin goles") no cuentan. */
function rowsByHead(table: string): Record<string, string>[] {
  const heads = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((x) => text(x[1]).toUpperCase());
  const body = table.split(/<tbody[^>]*>/)[1]?.split('</tbody>')[0] ?? '';
  return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((tr) => [...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]))
    .filter((tds) => tds.length === heads.length)
    .map((tds) => Object.fromEntries(heads.map((h, i) => [h, tds[i]])));
}

/** Nombre dentro del enlace de un equipo. Sin escudo, la liga pone las iniciales en un <span class="lnf-esc...">, que no cuentan. */
const teamName = (a: string) => text(a.replace(/<span class="lnf-esc[^"]*"[^>]*>[\s\S]*?<\/span>/g, ''));
function teamCell(html: string): { team: string; crest: string | null } {
  const a = html.match(/<a\b[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? html;
  const img = a.match(/<img\b[^>]*>/)?.[0];
  return { team: teamName(a), crest: img ? imgUrl(img) : null };
}

function parseNewTable(html: string): LeagueData {
  const crests: Record<string, string> = {};
  const groups: LeagueGroup[] = [];
  for (const g of panel(html, 'tabla').matchAll(/<h3 class="lnf-h">([\s\S]*?)<\/h3>[\s\S]*?(<table\b[\s\S]*?<\/table>)/g)) {
    const rows = rowsByHead(g[2]).map((r): LeagueRow => {
      const { team, crest } = teamCell(r.EQUIPO ?? '');
      if (crest && !crests[team]) crests[team] = crest;
      const form = [...(r.EQUIPO ?? '').matchAll(/lnf-r-([ved])\b/g)].map((x) => (x[1] === 'v' ? 'G' : x[1] === 'e' ? 'E' : 'P') as 'G' | 'E' | 'P');
      const n = (h: string) => num(r[h] ?? '');
      return { pos: n('#'), team, crest, pts: n('PTS'), pj: n('PJ'), pg: n('PG'), pe: n('PE'), pp: n('PP'), gf: n('GF'), gc: n('GC'), dg: n('DG'), form };
    });
    groups.push({ name: text(g[1]), rows });
  }
  return { groups, crests };
}

export function parseLeague(html: string): LeagueData {
  if (isNew(html)) return parseNewTable(html);
  const crests: Record<string, string> = {};
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const alt = attr(m[0], 'alt');
    const url = imgUrl(m[0]);
    if (alt && url && /wp-content\/uploads/.test(url) && !crests[decode(alt)]) crests[decode(alt)] = url;
  }
  const groups: LeagueGroup[] = [];
  const re = /<h2 class="groups">([\s\S]*?)<\/h2>[\s\S]*?<table[^>]*jsStandings[^>]*>([\s\S]*?)<\/table>/g;
  for (const g of html.matchAll(re)) {
    const body = g[2].split(/<tbody[^>]*>/)[1] ?? '';
    const rows: LeagueRow[] = [];
    for (const tr of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
      const tds = [...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]);
      if (tds.length < 9) continue;
      const links = [...tds[1].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((x) => text(x[1])).filter(Boolean);
      const team = links[links.length - 1] ?? text(tds[1]);
      const [gf, gc] = text(tds[7]).split('-').map((x) => parseInt(x, 10) || 0);
      const formHtml = tds[10] ?? '';
      const form = [...formHtml.matchAll(/match_(win|draw|loose)/g)].map((x) => (x[1] === 'win' ? 'G' : x[1] === 'draw' ? 'E' : 'P') as 'G' | 'E' | 'P');
      const img = tds[1].match(/<img\b[^>]*>/)?.[0];
      rows.push({
        pos: num(tds[0]), team, crest: (img && imgUrl(img)) || crests[team] || null,
        pts: num(tds[2]), pj: num(tds[3]), pg: num(tds[4]), pe: num(tds[5]), pp: num(tds[6]), gf: gf ?? 0, gc: gc ?? 0, dg: num(tds[8]), form,
      });
    }
    groups.push({ name: text(g[1]), rows });
  }
  return { groups, crests };
}

/** Clave para comparar nombres: sin tildes, minúsculas, sin el sufijo de la serie (SSR, SR, D, ...). */
export function teamKey(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(ssr|sr|dorados?|diamante|junior|senior)\b/g, '').replace(/\sd\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** "AGUILAS SSR" -> "Aguilas"; "ATL STGO NORTE SSR" -> "Atl Stgo Norte". */
export function teamLabel(s: string): string {
  const k = teamKey(s);
  return k.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Escudo de un rival escrito a mano ("Judiciales") buscando en los nombres de la liga. */
export function crestFor(crests: Record<string, string>, name: string): string | null {
  const k = teamKey(name);
  if (!k) return null;
  for (const [team, url] of Object.entries(crests)) if (teamKey(team) === k) return url;
  for (const [team, url] of Object.entries(crests)) { const t = teamKey(team); if (t.startsWith(k) || k.startsWith(t)) return url; }
  return null;
}

/** "DECENSOS PARTIDOS IDA" -> "Decensos partidos ida". */
export function groupLabel(s: string): string {
  const t = s.toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type LeagueFixture = {
  key: string; date: string; time: string | null; home: string; away: string;
  homeGoals: number | null; awayGoals: number | null; field: string | null;
};
export type LeaguePlayerLine = { name: string; team: string; value: number };
export type LeagueSanction = { name: string; team: string; games: number; trRound: number | null; returnRound: number | null; state: string; reason: string };
export type LeagueFull = LeagueData & { fixture: LeagueFixture[]; scorers: LeaguePlayerLine[]; yellows: LeaguePlayerLine[]; sanctions: LeagueSanction[] };

/** Trozos de la página por título de sección (<h3 class="gdlr-item-title">). */
function sections(html: string): Map<string, string> {
  const out = new Map<string, string>();
  const parts = html.split(/<h3 class="gdlr-item-title[^"]*"[^>]*>/);
  for (const p of parts.slice(1)) {
    const end = p.indexOf('</h3>');
    const title = text(p.slice(0, end)).toUpperCase();
    if (!out.has(title)) out.set(title, p.slice(end + 5));
  }
  return out;
}

function findSection(s: Map<string, string>, word: string): string {
  for (const [k, v] of s) if (k.includes(word)) return v;
  return '';
}

const toIso = (d: string) => { const m = d.match(/(\d{2})-(\d{2})-(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/**
 * Partidos del diseño nuevo: los por jugar vienen en Fixture (lnf-ff) y los jugados en Resultados (lnf-partido).
 * El fixture no trae identificador, así que la clave es grupo + local + visita: no cambia al jugarse ni al moverse de día.
 */
function parseNewFixture(html: string): LeagueFixture[] {
  const out = new Map<string, LeagueFixture>();
  for (const sec of [panel(html, 'resultados'), panel(html, 'fixture')]) {
    let date: string | null = null;
    for (const part of sec.split('<div class="lnf-').slice(1).reduce<string[]>((xs, x) => {
      // Cada trozo empieza en un día o un partido; los <div> interiores del partido se le vuelven a unir.
      if (/^(dia-h|partido|ff)"/.test(x)) xs.push(x); else if (xs.length) xs[xs.length - 1] += `<div class="lnf-${x}`;
      return xs;
    }, [])) {
      if (part.startsWith('dia-h"')) { date = toIso(text(part.slice(part.indexOf('>') + 1, part.indexOf('</div>')))); continue; } // "Fecha 2" sin día: aún no se programa
      if (!date) continue;
      const teams = [...part.matchAll(/<a class="lnf-(?:team|ff-eq)\b[^>]*href="([^"]*)"[^>]*>[\s\S]*?<\/a>/g)];
      if (teams.length < 2) continue;
      const [home, away] = teams.map((x) => teamName(x[0]));
      const slug = (url: string) => url.match(/\/equipo\/([^/]+)/)?.[1] ?? url;
      const key = `lnf-${attr(part, 'data-grupo') ?? ''}-${slug(teams[0][1])}-vs-${slug(teams[1][1])}`;
      if (out.has(key)) continue; // el resultado manda sobre el fixture
      const goals = [...part.matchAll(/<span class="lnf-g">\s*(\d+)\s*<\/span>/g)].map((x) => Number(x[1]));
      const played = goals.length === 2;
      const info = part.match(/<(div|span) class="lnf-(?:meta|ff-hora)"[^>]*>([\s\S]*?)<\/\1>/)?.[2] ?? '';
      const t = text(info).match(/(\d{1,2}):(\d{2})/);
      const c = text(info + (part.match(/<span class="lnf-ff-cancha"[^>]*>([\s\S]*?)<\/span>/)?.[0] ?? '')).match(/\bC\s*(\d+)/i);
      out.set(key, {
        key, date, time: t ? `${t[1].padStart(2, '0')}:${t[2]}` : null, home, away,
        homeGoals: played ? goals[0] : null, awayGoals: played ? goals[1] : null, field: c ? c[1] : null,
      });
    }
  }
  return [...out.values()];
}

/** Fixture de la serie: cada partido con fecha, hora, cancha y resultado si ya se jugó. */
export function parseFixture(html: string): LeagueFixture[] {
  if (isNew(html)) return parseNewFixture(html);
  const sec = findSection(sections(html), 'FIXTURE');
  const out: LeagueFixture[] = [];
  let date: string | null = null;
  for (const tr of sec.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
    const row = tr[1];
    const d = row.match(/class="jsmatchdate"[^>]*>([\s\S]*?)<\/div>/);
    if (d) { date = toIso(text(d[1])) ?? date; continue; }
    if (!/jstdhometeam/.test(row) || !date) continue;
    const name = (cls: string) => {
      const td = row.match(new RegExp(`class="[^"]*${cls}[^"]*"[^>]*>([\\s\\S]*?)<\\/td>`))?.[1] ?? '';
      const links = [...td.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((x) => text(x[1])).filter(Boolean);
      return links[links.length - 1] ?? text(td);
    };
    const scoreA = row.match(/class="jsScoreDiv[^"]*"[^>]*>\s*<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/);
    const score = scoreA ? text(scoreA[2]) : '';
    const sm = score.match(/^(\d+)\s*-\s*(\d+)$/);
    const time = row.match(/class="jsmatchtime"[^>]*>([\s\S]*?)<\/td>/)?.[1];
    const t = time ? text(time).match(/(\d{1,2}):(\d{2})/) : null;
    const venue = row.match(/class="jsmatchvenue"[^>]*>([\s\S]*?)<\/td>/)?.[1];
    const c = venue ? text(venue).match(/C\s*(\d+)/i) : null;
    const slug = scoreA?.[1].replace(/\/+$/, '').split('/').pop() ?? '';
    out.push({
      key: slug || `${date}|${name('jstdhometeam')}|${name('jstdawayteam')}`, date,
      time: t ? `${t[1].padStart(2, '0')}:${t[2]}` : null,
      home: name('jstdhometeam'), away: name('jstdawayteam'),
      homeGoals: sm ? Number(sm[1]) : null, awayGoals: sm ? Number(sm[2]) : null, field: c ? c[1] : null,
    });
  }
  return out;
}

function tableRows(sec: string): string[][] {
  const body = sec.split(/<tbody[^>]*>/)[1]?.split('</tbody>')[0] ?? '';
  return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((tr) => [...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => text(x[1]).replace(/^[⁠​\s]+/, '')));
}

const lines = (sec: string): LeaguePlayerLine[] =>
  tableRows(sec).filter((r) => r.length >= 3 && r[0]).map((r) => ({ name: r[0], team: r[1], value: parseInt(r[2], 10) || 0 }));

const firstInt = (s: string) => { const m = s.match(/\d+/); return m ? Number(m[0]) : null; };
const EXPELLED_GAMES = 900; // misma convención que usaba la liga: 900 fechas = expulsado
/** Jugador y equipo de una celda: <strong>nombre</strong><span class="lnf-sub...">equipo</span>. */
const playerCell = (html: string) => {
  // En celular la liga repite el motivo del castigo debajo del equipo: no es parte del nombre.
  const [name, sub = ''] = html.split('<span class="lnf-motivo"')[0].split(/<span class="lnf-sub[^"]*"[^>]*>/);
  return { name: text(name), team: text(sub) };
};

function parseNewSanctions(html: string): LeagueSanction[] {
  const table = panel(html, 'estadisticas').match(/<table class="[^"]*lnf-cast\b[\s\S]*?<\/table>/)?.[0] ?? '';
  const out = rowsByHead(table).map((r): LeagueSanction => {
    const games = text(r.CASTIGO ?? '');
    return {
      ...playerCell(r.JUGADOR ?? ''), games: firstInt(games) ?? (/expuls/i.test(games) ? EXPELLED_GAMES : 0),
      trRound: firstInt(text(r['FECHA TR'] ?? '')), returnRound: firstInt(text(r.REGRESO ?? '')), state: text(r.ESTADO ?? ''), reason: text(r.MOTIVO ?? ''),
    };
  });
  // "Expulsados <año>": castigos que vienen de la temporada anterior ("Vuelve: fecha 3 · 2027" o "Expulsado de la liga").
  const box = html.match(/<section class="lnf-exp"[\s\S]*?<\/section>/)?.[0] ?? '';
  const year = firstInt(box.match(/aria-label="([^"]*)"/)?.[1] ?? '');
  for (const p of box.split(/<div class="lnf-exp-j\b/).slice(1)) {
    const get = (cls: string) => text(p.match(new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)<\\/(?:span|div)>`))?.[1] ?? '');
    const name = get('lnf-exp-n'), team = get('lnf-exp-e'), badge = get('lnf-exp-b');
    if (out.some((x) => x.name.toUpperCase() === name.toUpperCase() && x.team === team)) continue;
    const back = badge.match(/fecha\s+(\d+)\D+(\d{4})/i);
    const thisYear = back !== null && Number(back[2]) === year;
    out.push({
      name, team, games: thisYear ? Number(back[1]) - 1 : EXPELLED_GAMES,
      trRound: null, returnRound: thisYear ? Number(back[1]) : null, state: 'EXPULSADO', reason: get('lnf-exp-m'),
    });
  }
  return out.filter((x) => x.name && x.games > 0);
}

function parseNewFull(html: string): LeagueFull {
  // La pestaña Jugadores trae los goles y amarillas de todos (Goleadores y "A una amarilla" son solo una parte).
  const players = rowsByHead(panel(html, 'jugadores').match(/<table\b[\s\S]*?<\/table>/)?.[0] ?? '').map((r) => ({ ...playerCell(r.JUGADOR ?? ''), goals: num(r.G ?? ''), yellows: num(r.TA ?? '') }));
  const line = (k: 'goals' | 'yellows') => players.filter((p) => p.name && p[k] > 0).map((p) => ({ name: p.name, team: p.team, value: p[k] }));
  return { ...parseNewTable(html), fixture: parseNewFixture(html), scorers: line('goals'), yellows: line('yellows'), sanctions: parseNewSanctions(html) };
}

export function parseLeagueFull(html: string): LeagueFull {
  if (isNew(html)) return parseNewFull(html);
  const s = sections(html);
  return {
    ...parseLeague(html),
    fixture: parseFixture(html),
    scorers: lines(findSection(s, 'GOLEADORES')),
    yellows: lines(findSection(s, 'AMARILLAS')),
    sanctions: tableRows(findSection(s, 'EXPULSADOS')).filter((r) => r.length >= 7 && r[0]).map((r) => ({
      name: r[0], team: r[1], games: parseInt(r[2], 10) || 0,
      trRound: parseInt(r[3], 10) || null, returnRound: parseInt(r[4], 10) || null, state: r[5], reason: r[6],
    })),
  };
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Busca al jugador de la liga ("EDUARDO MANZO R") entre los del club: primer nombre + primer apellido
 * (+ inicial del segundo apellido si viene y hay más de uno). Devuelve el id solo si hay uno.
 */
export function matchLeagueName(leagueName: string, players: { id: string; firstNames: string; lastNames: string }[]): string | null {
  const t = plain(leagueName).split(' ').filter((w) => w.length > 0);
  if (t.length < 2) return null;
  const cands = players.filter((p) => {
    const f = plain(p.firstNames).split(' '), l = plain(p.lastNames).split(' ');
    return f[0] === t[0] && l[0] === t[1];
  });
  // Si la liga trae la inicial del segundo apellido, tiene que coincidir (si el jugador lo tiene).
  const ini = t[2]?.[0];
  const fits = ini ? cands.filter((p) => { const sec = plain(p.lastNames).split(' ')[1]; return !sec || sec[0] === ini; }) : cands;
  if (fits.length === 1) return fits[0].id;
  if (!ini) return null;
  const exact = fits.filter((p) => plain(p.lastNames).split(' ')[1]?.[0] === ini);
  return exact.length === 1 ? exact[0].id : null;
}

/** Ventana de la tabla alrededor de un equipo: 2 arriba y 2 abajo; si va 1° muestra 4 abajo, si va último 4 arriba. */
export function tableWindow<T>(rows: T[], idx: number, size = 5): T[] {
  if (idx < 0 || rows.length <= size) return rows.slice(0, size);
  const start = Math.min(Math.max(idx - Math.floor(size / 2), 0), rows.length - size);
  return rows.slice(start, start + size);
}
