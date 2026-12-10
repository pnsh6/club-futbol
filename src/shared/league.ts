/** Lectura de la página de una serie en liganorte.cl (HTML de JoomSport, sin API). */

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

export function parseLeague(html: string): LeagueData {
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

/** Clave para comparar nombres: sin tildes, minúsculas, sin el sufijo de la serie (SSR, SR, ...). */
export function teamKey(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(ssr|sr|dorados?|diamante|junior|senior)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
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

/** Fixture de la serie: cada partido con fecha, hora, cancha y resultado si ya se jugó. */
export function parseFixture(html: string): LeagueFixture[] {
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

export function parseLeagueFull(html: string): LeagueFull {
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
