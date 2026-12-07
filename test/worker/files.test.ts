import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { api, createPlayer } from './helpers';

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
function form(file: Blob, name: string, extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set('file', new File([file], name, { type: file.type }));
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

describe('foto y documentos', () => {
  it('sube foto PNG y se puede descargar; reemplazar borra la anterior', async () => {
    const id = await createPlayer();
    const r = await api(`/api/players/${id}/photo`, { method: 'PUT', body: form(new Blob([png], { type: 'image/png' }), 'yo.png') });
    expect(r.status).toBe(200);
    const g = await api(`/api/players/${id}`);
    const url = g.data.player.photoUrl as string;
    expect(url).toMatch(new RegExp(`^/api/files/photos/${id}/`));
    const f = await api(url);
    expect(f.status).toBe(200);
    expect(f.res.headers.get('content-type')).toBe('image/png');

    await api(`/api/players/${id}/photo`, { method: 'PUT', body: form(new Blob([png], { type: 'image/png' }), 'otra.png') });
    expect(await env.FILES!.get(url.replace('/api/files/', ''))).toBeNull();
  });

  it('rechaza tipos no permitidos y archivos grandes', async () => {
    const id = await createPlayer();
    const t = await api(`/api/players/${id}/photo`, { method: 'PUT', body: form(new Blob(['hola'], { type: 'text/plain' }), 'a.txt') });
    expect(t.status).toBe(415);
    const big = new Blob([new Uint8Array(6 * 1024 * 1024)], { type: 'image/png' });
    const b = await api(`/api/players/${id}/photo`, { method: 'PUT', body: form(big, 'big.png') });
    expect(b.status).toBe(413);
  });

  it('documento por vencer aparece en ficha y lista; borrarlo lo quita', async () => {
    const id = await createPlayer({ firstNames: 'Docu', lastNames: 'Mento' });
    const pdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const r = await api(`/api/players/${id}/documents`, { method: 'POST', body: form(pdf, 'certificado.pdf', { docType: 'certificado_medico', expiresOn: '2026-12-20' }) });
    expect(r.status).toBe(201);
    const g = await api(`/api/players/${id}`);
    expect(g.data.documents).toEqual([expect.objectContaining({ docType: 'certificado_medico', fileName: 'certificado.pdf', expiry: 'por_vencer' })]);
    const list = (await api('/api/players?docs=alerta')).data.items;
    expect(list.map((i: any) => i.id)).toContain(id);
    expect(list.find((i: any) => i.id === id).docsAlert).toBe('por_vencer');

    const key = g.data.documents[0].url.replace('/api/files/', '');
    const d = await api(`/api/documents/${r.data.id}`, { method: 'DELETE' });
    expect(d.status).toBe(200);
    expect((await api(`/api/players/${id}`)).data.documents).toEqual([]);
    expect(await env.FILES!.get(key)).toBeNull();
  });

  it('tipo de documento inválido → 400', async () => {
    const id = await createPlayer();
    const r = await api(`/api/players/${id}/documents`, { method: 'POST', body: form(new Blob(['%PDF'], { type: 'application/pdf' }), 'x.pdf', { docType: 'pasaporte' }) });
    expect(r.status).toBe(400);
  });
});

it('un documento renovado del mismo tipo apaga la alerta', async () => {
  const id = await createPlayer({ firstNames: 'Renovado', lastNames: 'Cert' });
  const pdf = () => new Blob(['%PDF-1.4'], { type: 'application/pdf' });
  await api(`/api/players/${id}/documents`, { method: 'POST', body: form(pdf(), 'cert-2025.pdf', { docType: 'certificado_medico', expiresOn: '2025-11-01' }) });
  await api(`/api/players/${id}/documents`, { method: 'POST', body: form(pdf(), 'cert-2026.pdf', { docType: 'certificado_medico', expiresOn: '2027-11-01' }) });
  const item = (await api('/api/players?q=renovado')).data.items[0];
  expect(item.docsAlert).toBeNull();
  expect((await api('/api/players?docs=alerta')).data.items.map((i: any) => i.id)).not.toContain(id);
});

describe('sin R2 configurado', () => {
  it('fotos y documentos responden 503 pero el resto de la API funciona', async () => {
    const worker = (await import('../../src/worker/index')).default as any;
    const noR2 = { ...env, FILES: undefined };
    const id = await createPlayer();
    const put = await worker.fetch(new Request(`http://x/api/players/${id}/photo`, { method: 'PUT', body: new FormData() }), noR2);
    expect(put.status).toBe(503);
    expect(await put.json()).toEqual({ error: 'almacenamiento_no_configurado' });
    const list = await worker.fetch(new Request('http://x/api/players'), noR2);
    expect(list.status).toBe(200);
  });
});
