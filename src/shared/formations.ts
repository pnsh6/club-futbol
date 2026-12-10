/** Formaciones: líneas de atrás hacia adelante, la primera es el arquero (1). */
export type Lines = number[];

export const PRESETS: { name: string; lines: Lines }[] = [
  { name: '4-4-2', lines: [1, 4, 4, 2] },
  { name: '4-3-3', lines: [1, 4, 3, 3] },
  { name: '3-5-2', lines: [1, 3, 5, 2] },
  { name: '4-2-3-1', lines: [1, 4, 2, 3, 1] },
  { name: '5-3-2', lines: [1, 5, 3, 2] },
];

export const TEAM_SIZE = 11;
export const MAX_LINES = 7;
export const MAX_PER_LINE = 6;

export const linesTotal = (l: Lines) => l.reduce((a, b) => a + b, 0);
export const linesLabel = (l: Lines) => l.join('-');

/** "1-3-2-1-2-2" → [1,3,2,1,2,2]; null si no es válida. */
export function parseLines(s: string): Lines | null {
  if (!/^\d+(-\d+)*$/.test(s)) return null;
  const l = s.split('-').map(Number);
  return validLines(l) ? l : null;
}

export function validLines(l: Lines): boolean {
  return l.length >= 2 && l.length <= MAX_LINES && l[0] === 1 && l.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_PER_LINE) && linesTotal(l) <= TEAM_SIZE;
}

/** Nombre corto de un preset ("4-4-2") o las líneas completas si es personalizada. */
export function formationName(l: Lines): string {
  return PRESETS.find((p) => linesLabel(p.lines) === linesLabel(l))?.name ?? linesLabel(l);
}

/**
 * Puestos en la cancha (porcentaje del ancho y alto; y=0 arriba = arco rival).
 * El arquero abajo, la última línea arriba; cada línea reparte sus jugadores a lo ancho.
 */
export function slotPositions(l: Lines): { x: number; y: number; line: number }[] {
  const out: { x: number; y: number; line: number }[] = [];
  const bottom = 88, top = 14;
  const step = l.length > 1 ? (bottom - top) / (l.length - 1) : 0;
  l.forEach((n, li) => {
    const y = Math.round(bottom - li * step);
    for (let j = 0; j < n; j++) out.push({ x: Math.round(((j + 1) * 100) / (n + 1)), y, line: li });
  });
  return out;
}

/** Ajusta los puestos al nuevo total: conserva el orden; los que sobran quedan fuera. */
export function resizeSlots(slots: (string | null)[], total: number): { slots: (string | null)[]; dropped: string[] } {
  const next = slots.slice(0, total);
  while (next.length < total) next.push(null);
  const dropped = slots.slice(total).filter((x): x is string => Boolean(x));
  return { slots: next, dropped };
}

export type PlanText = { rival: string; date: string; lines: Lines; slots: (string | null)[]; bench: string[]; nameOf: (id: string) => string };

/** Texto para WhatsApp: formación por línea y banca (sin la estrategia). */
export function planMessage(p: PlanText): string {
  const [, m, d] = p.date.split('-');
  const rows: string[] = [`⚽ Formación ${formationName(p.lines)} vs ${p.rival} (${d}/${m})`, ''];
  let k = 0;
  p.lines.forEach((n, li) => {
    const names = p.slots.slice(k, k + n).map((id) => (id ? p.nameOf(id) : '—'));
    k += n;
    rows.push(`${li === 0 ? '🥅' : `${li}.`} ${names.join(' · ')}`);
  });
  if (p.bench.length) rows.push('', `Banca: ${p.bench.map(p.nameOf).join(', ')}`);
  return rows.join('\n');
}

/** Lunes de la semana de una fecha (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const wd = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - wd);
  return t.toISOString().slice(0, 10);
}

/** La disponibilidad de un partido se muestra desde el lunes de su semana. */
export const availabilityOpen = (today: string, matchDate: string) => today >= mondayOf(matchDate);
