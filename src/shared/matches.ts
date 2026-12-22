/** Lógica pura del módulo Deportivo: convocatoria, mensaje para el DT y suspensiones. */

export type CallStatus = 'va' | 'no_va' | 'por_confirmar' | 'trabajo';
export const CALL_STATUSES: CallStatus[] = ['va', 'no_va', 'por_confirmar', 'trabajo'];

export type CallRow = {
  playerId: string; name: string; categoryName: string; kind: 'plantel' | 'apoyo';
  status: CallStatus; note: string | null; goalkeeper: boolean; injured: boolean; owes: boolean; suspended: boolean;
  /** Venció el plazo de una deuda anterior: no habilitado por secretaría (sin decir el motivo al DT). */
  blocked: boolean;
};

export type MatchInfo = { date: string; rival: string; presentationTime: string | null; kickoffTime: string | null; field: string | null; phrase: string | null };

export type Mark = '✅' | '❌' | '🔜' | '⚒️' | '♿' | '🟥' | '🚫';
export const STATUS_MARK: Record<CallStatus, Mark> = { va: '✅', no_va: '❌', por_confirmar: '🔜', trabajo: '⚒️' };

export const LEGEND = ['Voy partido ✅', 'No voy ❌', 'Por confirmar 🔜', 'Lesionado ♿', 'Trabajo ⚒️', 'Suspendido 🟥'].join('\n');

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** "2026-12-12" → "Sábado 12/12". */
export function matchDayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

/** "08:45" → "8:45". */
export const timeLabel = (t: string) => t.replace(/^0(\d)/, '$1');

export function effectiveMark(r: CallRow): Mark {
  if (r.injured) return '♿';
  if (r.suspended) return '🟥';
  if (r.blocked) return '🚫';
  return STATUS_MARK[r.status];
}

export function orderRows(rows: CallRow[]): CallRow[] {
  return [...rows].sort((a, b) => Number(b.goalkeeper) - Number(a.goalkeeper) || a.name.localeCompare(b.name, 'es'));
}

/** Conteo para la barra: "fuera" son solo lesionados y suspendidos (no pueden ir); trabajo cuenta como no va. */
export function countMarks(rows: CallRow[]): { va: number; no_va: number; por_confirmar: number; fuera: number } {
  const c = { va: 0, no_va: 0, por_confirmar: 0, fuera: 0 };
  for (const r of rows) {
    const m = effectiveMark(r);
    if (m === '✅') c.va++;
    else if (m === '❌' || m === '⚒️') c.no_va++;
    else if (m === '🔜') c.por_confirmar++;
    else c.fuera++;
  }
  return c;
}

export type PositionGroup = 'arqueros' | 'defensas' | 'volantes' | 'delanteros' | 'sin';
export const GROUP_LABEL: Record<PositionGroup, string> = { arqueros: 'Arqueros', defensas: 'Defensas', volantes: 'Volantes', delanteros: 'Delanteros', sin: 'Sin posición' };
export const GROUP_ICON: Record<PositionGroup, string> = { arqueros: '🥅', defensas: '🛡️', volantes: '🔄', delanteros: '⚽', sin: '❔' };
export const GROUP_ORDER: PositionGroup[] = ['arqueros', 'defensas', 'volantes', 'delanteros', 'sin'];

/** Agrupa por la posición principal de la ficha (códigos del catálogo; los nuevos se reconocen por nombre). */
export function positionGroup(code: string | null, name?: string | null): PositionGroup {
  const c = (code ?? '').toUpperCase();
  if (c === 'AR') return 'arqueros';
  if (['DFC', 'LI', 'LD'].includes(c)) return 'defensas';
  if (['VC', 'VM', 'VO'].includes(c)) return 'volantes';
  if (['EI', 'ED', 'DC'].includes(c)) return 'delanteros';
  const n = (name ?? '').toLowerCase();
  if (/arquer/.test(n)) return 'arqueros';
  if (/defens|lateral|zaguer|central|líbero|libero/.test(n)) return 'defensas';
  if (/volante|medio|contenci/.test(n)) return 'volantes';
  if (/delanter|extrem|punta/.test(n)) return 'delanteros';
  return 'sin';
}

export type CoachRow = CallRow & { position: string | null; positionName?: string | null; yellowsAfter: number };
export type CoachGroup = { group: PositionGroup; going: number; rows: CoachRow[] };

const ORDER_MARK: Partial<Record<Mark, number>> = { '✅': 0, '🔜': 1, '⚒️': 2, '❌': 3 };

/**
 * Vista del entrenador: los que pueden ir, agrupados por posición (van primero), y aparte
 * los lesionados y suspendidos. "going" = cuántos del grupo van (✅).
 */
export function coachBoard(rows: CoachRow[]): { groups: CoachGroup[]; out: CoachRow[] } {
  const byName = (a: CoachRow, b: CoachRow) => a.name.localeCompare(b.name, 'es');
  const out = rows.filter((r) => r.injured || r.suspended || r.blocked).sort(byName);
  const ok = rows.filter((r) => !r.injured && !r.suspended && !r.blocked);
  const groups: CoachGroup[] = [];
  for (const g of GROUP_ORDER) {
    const list = ok.filter((r) => positionGroup(r.position, r.positionName) === g)
      .sort((a, b) => (ORDER_MARK[effectiveMark(a)] ?? 9) - (ORDER_MARK[effectiveMark(b)] ?? 9) || byName(a, b));
    if (list.length) groups.push({ group: g, going: list.filter((r) => effectiveMark(r) === '✅').length, rows: list });
  }
  return { groups, out };
}

/** Pocos disponibles en la posición: arqueros con 1 o ninguno, el resto con menos de la mitad. */
export const groupIsShort = (g: CoachGroup) => (g.group === 'arqueros' ? g.going <= 1 : g.going * 2 < g.rows.length);

const line = (r: CallRow, i: number) =>
  `${i + 1}. ${r.name}${r.goalkeeper ? ' 🥅' : ''} ${effectiveMark(r)}${r.note ? ` (${r.note})` : ''}`;

/** Mensaje para el DT (sin cuotas: el DT no debe saber quién debe) con el formato que usa el club. */
const WDAY = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mensaje para el grupo del plantel: datos del partido y el enlace para que cada uno confirme en la app. */
export function askMessage(m: MatchInfo, club: string, link: string): string {
  const [y, mo, d] = m.date.split('-').map(Number);
  const when = `${WDAY[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]} ${d} de ${MON[mo - 1]}`;
  const hour = m.kickoffTime ? ` · ${m.kickoffTime.slice(0, 5)}` : '';
  const field = m.field ? ` · Cancha ${m.field}` : '';
  return `⚽ ${club} vs ${m.rival}\n${when}${hour}${field}\n\n¿Vas? Confirma en la app: ${link}`;
}

export function dtMessage(m: MatchInfo, rows: CallRow[]): string {
  const times = [m.presentationTime && `Presentación: ${timeLabel(m.presentationTime)} hrs`, m.kickoffTime && `Partido: ${timeLabel(m.kickoffTime)} hrs`].filter(Boolean).join(' | ');
  const head = [
    `📆${matchDayLabel(m.date)}`,
    times && `🔜${times}`,
    `🆚 ${m.rival.trim().toUpperCase()}`,
    m.field?.trim() && `🏟️Cancha N° ${m.field.trim()}`,
    m.phrase?.trim(),
  ].filter(Boolean) as string[];
  const blocks = [head.join('\n')];
  const squad = orderRows(rows.filter((r) => r.kind === 'plantel'));
  if (squad.length) blocks.push(squad.map(line).join('\n'));
  const support = rows.filter((r) => r.kind === 'apoyo');
  const cats = [...new Set(support.map((r) => r.categoryName))];
  for (const cat of cats) {
    const list = orderRows(support.filter((r) => r.categoryName === cat));
    blocks.push(`Apoyo ${cat.toLowerCase()}:\n${list.map(line).join('\n')}`);
  }
  // "No habilitado" solo se explica si alguien lo está (no se dice el motivo: el DT no ve cuotas).
  blocks.push(rows.some((r) => r.blocked && !r.injured && !r.suspended) ? `${LEGEND}\nNo habilitado 🚫` : LEGEND);
  return blocks.join('\n\n');
}

export type CardEvent = { yellow: number; red: boolean; redGames: number | null };

/**
 * Estado de suspensión tras una lista de partidos jugados de la categoría, en orden.
 * Antes de sumar las tarjetas de cada partido se descuenta una fecha pendiente (se cumplió en ese partido).
 * 3 amarillas acumuladas = 1 partido; roja = redGames partidos (null = esperando fallo de la liga).
 */
export function suspensionAfter(history: CardEvent[]): { pendingGames: number; awaitingRuling: boolean; yellows: number } {
  let pending = 0, yellows = 0, awaiting = false;
  for (const e of history) {
    if (pending > 0) pending--;
    yellows += e.yellow;
    while (yellows >= 3) { pending += 1; yellows -= 3; }
    if (e.red) {
      if (e.redGames === null || e.redGames === undefined) awaiting = true;
      else { pending += e.redGames; awaiting = false; }
    }
  }
  return { pendingGames: pending, awaitingRuling: awaiting, yellows };
}

/** Desde aquí, la liga lo usa para decir "expulsado de la liga" y no un número de fechas. */
export const EXPELLED = 900;

/** Suspensión vigente: fechas que quedan, a la espera de que la liga las defina, o expulsado de la liga. */
export type Suspension = { kind: 'fechas'; games: number } | { kind: 'fallo' } | { kind: 'expulsado' };

/** Une lo que dice la planilla con el castigo publicado por la liga. Es la misma sanción vista dos veces: vale la mayor, no la suma. */
export function suspensionLeft(sheet: ReturnType<typeof suspensionAfter>, leagueLeft: number): Suspension | null {
  const games = Math.max(sheet.pendingGames, leagueLeft);
  // La planilla descuenta fechas de a una: un 999 nunca baja de 900 en una temporada.
  if (games >= EXPELLED - 100) return { kind: 'expulsado' };
  if (sheet.awaitingRuling && leagueLeft === 0) return { kind: 'fallo' };
  return games > 0 ? { kind: 'fechas', games } : null;
}

export type Result = 'G' | 'E' | 'P';
export type TeamStats = { played: number; won: number; drawn: number; lost: number; goalsFor: number; goalsAgainst: number; performance: number; cleanSheets: number; last5: Result[]; avgPlayers: number };

/** Resumen del equipo a partir de los partidos jugados con resultado, en orden cronológico. */
export function teamStats(games: { goalsFor: number | null; goalsAgainst: number | null; attended: number }[]): TeamStats {
  const g = games.filter((x) => x.goalsFor !== null && x.goalsAgainst !== null) as { goalsFor: number; goalsAgainst: number; attended: number }[];
  const res = g.map((x): Result => (x.goalsFor > x.goalsAgainst ? 'G' : x.goalsFor < x.goalsAgainst ? 'P' : 'E'));
  const won = res.filter((r) => r === 'G').length, drawn = res.filter((r) => r === 'E').length;
  const played = g.length;
  return {
    played, won, drawn, lost: played - won - drawn,
    goalsFor: g.reduce((a, x) => a + x.goalsFor, 0),
    goalsAgainst: g.reduce((a, x) => a + x.goalsAgainst, 0),
    performance: played ? Math.round(((won * 3 + drawn) / (played * 3)) * 100) : 0,
    cleanSheets: g.filter((x) => x.goalsAgainst === 0).length,
    last5: res.slice(-5),
    avgPlayers: played ? Math.round(g.reduce((a, x) => a + x.attended, 0) / played) : 0,
  };
}

const dec1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-CL');

/** Promedio en palabras: "1 cada 2,7 partidos"; si hay uno o más por partido, "1,3 por partido". Null si no hay qué promediar. */
export function cadaPartidos(count: number, played: number): string | null {
  if (count <= 0 || played <= 0) return null;
  return count >= played ? `${dec1(count / played)} por partido` : `1 cada ${dec1(played / count)} partidos`;
}
