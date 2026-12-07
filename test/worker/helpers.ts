import { SELF } from 'cloudflare:test';

export const TODAY = '2026-12-07';

export async function api(path: string, init: RequestInit & { json?: unknown; today?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set('X-Test-Today', init.today ?? TODAY);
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
