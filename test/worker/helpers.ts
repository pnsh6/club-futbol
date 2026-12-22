import { SELF } from 'cloudflare:test';

export const TODAY = '2026-12-07';

export type As = { role: string; categories?: string[]; player?: string };

export async function api(path: string, init: RequestInit & { json?: unknown; today?: string; as?: As; cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set('X-Test-Today', init.today ?? TODAY);
  if (init.as) {
    headers.set('X-Test-Role', init.as.role);
    if (init.as.categories) headers.set('X-Test-Categories', init.as.categories.join(','));
    if (init.as.player) headers.set('X-Test-Player', init.as.player);
  }
  if (init.cookie) headers.set('Cookie', init.cookie);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(init.json);
  }
  const res = await SELF.fetch(`https://club.test${path}`, { ...init, headers, body });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, res };
}

let rutSeq = 20000000;
/** Genera un RUT válido distinto en cada llamada. */
export function nextRut(): string {
  rutSeq += 1;
  const body = String(rutSeq);
  let sum = 0, f = 2;
  for (let i = body.length - 1; i >= 0; i--) { sum += Number(body[i]) * f; f = f === 7 ? 2 : f + 1; }
  const r = 11 - (sum % 11);
  return `${body}-${r === 11 ? '0' : r === 10 ? 'K' : r}`;
}

export function playerPayload(over: Record<string, unknown> = {}) {
  return {
    rut: nextRut(),
    firstNames: 'Juan Andrés',
    lastNames: 'Pérez Soto',
    birthDate: '1998-04-10',
    joinedOn: '2024-03-01',
    phone: '+56911111111',
    primaryPosition: 'DC',
    secondaryPositions: ['EI'],
    guardians: [],
    ...over,
  };
}

export async function createPlayer(over: Record<string, unknown> = {}) {
  const r = await api('/api/players', { method: 'POST', json: playerPayload(over) });
  if (r.status !== 201) throw new Error(`createPlayer ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.id as string;
}

/** Envuelve la base y cuenta consultas como D1: cada ejecución suma 1 y un batch completo también suma 1. */
export function countQueries(real: D1Database) {
  let n = 0;
  const raw = new WeakMap<object, D1PreparedStatement>();
  const wrap = (s: D1PreparedStatement): D1PreparedStatement => {
    const w: any = {
      bind: (...v: unknown[]) => wrap(s.bind(...v)),
      first: (...a: []) => { n++; return s.first(...a); },
      all: () => { n++; return s.all(); },
      run: () => { n++; return s.run(); },
    };
    raw.set(w, s);
    return w;
  };
  const db = {
    prepare: (sql: string) => wrap(real.prepare(sql)),
    batch: (xs: D1PreparedStatement[]) => { n++; return real.batch(xs.map((x) => raw.get(x)!)); },
  } as unknown as D1Database;
  return { db, count: () => n };
}
