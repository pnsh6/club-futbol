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
