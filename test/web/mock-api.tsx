import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';

type Handler = (url: URL, init: RequestInit) => unknown;

/** Simula fetch: routes = { 'GET /api/players': (url) => body }. Devuelve el mock para revisar llamadas. */
export function mockApi(routes: Record<string, Handler | unknown>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init.method ?? 'GET').toUpperCase();
    const key = Object.keys(routes).find((k) => {
      const [m, p] = k.split(' ');
      if (m !== method) return false;
      const re = new RegExp(`^${p.replace(/:[^/]+/g, '[^/]+')}$`);
      return re.test(url.pathname);
    });
    if (!key) return new Response(JSON.stringify({ error: 'no_mock', path: `${method} ${url.pathname}` }), { status: 404 });
    const h = routes[key];
    const body = typeof h === 'function' ? (h as Handler)(url, init) : h;
    const status = (body as any)?.__status ?? 200;
    if (body && typeof body === 'object') delete (body as any).__status;
    return new Response(JSON.stringify(body ?? {}), { status, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function renderAt(path: string, routePath: string, element: ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={element} />
        <Route path="*" element={<div>otra página</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

export const POSITIONS = [
  { code: 'AR', name: 'Arquero', x: 50, y: 92, sort: 1, active: true },
  { code: 'DC', name: 'Delantero centro', x: 50, y: 14, sort: 10, active: true },
  { code: 'EI', name: 'Extremo izquierdo', x: 20, y: 24, sort: 8, active: true },
];
