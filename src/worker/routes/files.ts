import { Hono } from 'hono';
import { expiryState } from '../../shared/dates';
import type { DocType, DocumentView } from '../../shared/types';
import { fileUrl } from '../db/players';
import { ApiError, nowIso, uuid } from '../http';
import type { AppEnv } from '../index';

export const files = new Hono<AppEnv>();

// Mientras R2 no esté activado en la cuenta, fotos y documentos quedan deshabilitados sin botar el resto de la API.
const requireStorage = async (c: any, next: () => Promise<void>) => {
  if (!c.env.FILES) return c.json({ error: 'almacenamiento_no_configurado' }, 503);
  return next();
};
for (const path of ['/players/:id/photo', '/players/:id/documents', '/documents/:id', '/files/*']) files.use(path, requireStorage);

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf'];
const DOC_KINDS: DocType[] = ['cedula', 'certificado_medico', 'autorizacion_apoderado', 'consentimiento', 'otro'];
export const MB = 1024 * 1024;

export async function readFile(c: any, allowed: string[], maxBytes: number): Promise<{ file: File; form: FormData }> {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw new ApiError(400, 'archivo_requerido', 'file');
  }
  const file = form.get('file');
  if (!(file instanceof File)) throw new ApiError(400, 'archivo_requerido', 'file');
  if (!allowed.includes(file.type)) throw new ApiError(415, 'tipo_no_permitido', 'file');
  if (file.size > maxBytes) throw new ApiError(413, 'archivo_muy_grande', 'file');
  return { file, form };
}

async function requirePlayer(db: D1Database, id: string) {
  const row = await db.prepare('SELECT id, photo_key FROM players WHERE id=?').bind(id).first<{ id: string; photo_key: string | null }>();
  if (!row) throw new ApiError(404, 'no_encontrado');
  return row;
}

files.put('/players/:id/photo', async (c) => {
  const player = await requirePlayer(c.env.DB, c.req.param('id'));
  const { file } = await readFile(c, IMAGE_TYPES, 5 * MB);
  const key = `photos/${player.id}/${uuid()}`;
  await c.env.FILES!.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  await c.env.DB.prepare('UPDATE players SET photo_key=?, updated_at=? WHERE id=?').bind(key, nowIso(), player.id).run();
  if (player.photo_key) await c.env.FILES!.delete(player.photo_key);
  return c.json({ photoUrl: fileUrl(key) });
});

files.post('/players/:id/documents', async (c) => {
  const player = await requirePlayer(c.env.DB, c.req.param('id'));
  const { file, form } = await readFile(c, DOC_TYPES, 10 * MB);
  const docType = String(form.get('docType') ?? '') as DocType;
  if (!DOC_KINDS.includes(docType)) throw new ApiError(400, 'tipo_documento_invalido', 'docType');
  const expiresOn = String(form.get('expiresOn') ?? '') || null;
  if (expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) throw new ApiError(400, 'fecha_invalida', 'expiresOn');
  const id = uuid();
  const key = `documents/${player.id}/${id}`;
  await c.env.FILES!.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type, contentDisposition: `inline; filename="${encodeURIComponent(file.name)}"` } });
  await c.env.DB.prepare('INSERT INTO documents (id, player_id, doc_type, file_key, file_name, expires_on, uploaded_at) VALUES (?,?,?,?,?,?,?)')
    .bind(id, player.id, docType, key, file.name.slice(0, 200), expiresOn, nowIso()).run();
  return c.json({ id }, 201);
});

files.delete('/documents/:id', async (c) => {
  const doc = await c.env.DB.prepare('SELECT file_key FROM documents WHERE id=?').bind(c.req.param('id')).first<{ file_key: string }>();
  if (!doc) throw new ApiError(404, 'no_encontrado');
  await c.env.DB.prepare('DELETE FROM documents WHERE id=?').bind(c.req.param('id')).run();
  await c.env.FILES!.delete(doc.file_key);
  return c.json({ ok: true });
});

files.get('/files/*', async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/api\/files\//, ''));
  if (!/^(photos|documents|caja|planillas)\/[\w-]+\/[\w-]+$/.test(key)) throw new ApiError(404, 'no_encontrado');
  const obj = await c.env.FILES!.get(key);
  if (!obj) throw new ApiError(404, 'no_encontrado');
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('cache-control', 'private, max-age=3600');
  return new Response(obj.body, { headers });
});

export async function playerDocuments(db: D1Database, playerId: string, today: string): Promise<DocumentView[]> {
  const { results } = await db.prepare('SELECT * FROM documents WHERE player_id=? ORDER BY uploaded_at DESC').bind(playerId).all<any>();
  return results.map((r) => ({
    id: r.id, docType: r.doc_type, fileName: r.file_name, expiresOn: r.expires_on, expiry: expiryState(r.expires_on, today), url: fileUrl(r.file_key)!,
  }));
}
