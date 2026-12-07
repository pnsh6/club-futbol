import { Hono } from 'hono';
import { z } from 'zod';
import { playerFieldsSchema } from '../../shared/schemas';
import type { ImportResult, ImportRow } from '../../shared/types';
import { validatePlayerInput } from '../../shared/validation';
import { insertPlayerStatements, validPositionCodes } from '../db/players';
import { parseBody, uuid } from '../http';
import type { AppEnv } from '../index';

export const importer = new Hono<AppEnv>();

const bodySchema = z.object({ rows: z.array(z.record(z.string(), z.unknown())).max(1000) });
const REQUIRED: (keyof ImportRow)[] = ['rut', 'firstNames', 'lastNames', 'birthDate', 'joinedOn'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

importer.post('/import', async (c) => {
  const { rows } = await parseBody(c, bodySchema);
  const dryRun = c.req.query('dryRun') !== '0';
  const today = c.var.today;
  const positions = await validPositionCodes(c.env.DB);
  const errors: ImportResult['errors'] = [];
  const seen = new Map<string, number>();
  const valid: { input: any; rut: string; joinedOn: string }[] = [];

  const { results: existing } = await c.env.DB.prepare('SELECT rut FROM players').all<{ rut: string }>();
  const existingRuts = new Set(existing.map((r) => r.rut));

  rows.forEach((raw, i) => {
    const src = Number((raw as any).sourceRow);
    const n = Number.isInteger(src) && src > 0 ? src : i + 1;
    const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, str(v)])) as Record<string, string>;
    const rowErrors: { field: string; error: string }[] = [];
    for (const f of REQUIRED) if (!r[f]) rowErrors.push({ field: f, error: 'requerido' });
    for (const f of ['birthDate', 'joinedOn']) if (r[f] && !DATE.test(r[f])) rowErrors.push({ field: f, error: 'fecha_invalida' });
    if (rowErrors.length) return errors.push(...rowErrors.map((e) => ({ row: n, ...e })));

    const guardians = r.guardianName ? [{ name: r.guardianName, phone: r.guardianPhone || '', relation: r.guardianRelation || 'Apoderado' }] : [];
    const parsed = playerFieldsSchema.safeParse({
      rut: r.rut, firstNames: r.firstNames, lastNames: r.lastNames, birthDate: r.birthDate,
      phone: r.phone || null, email: r.email || null, instagram: r.instagram || null, primaryPosition: r.primaryPosition || null, guardians,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return errors.push({ row: n, field: issue.path.join('.') || 'fila', error: 'dato_invalido' });
    }
    const v = validatePlayerInput(parsed.data, today, positions);
    for (const e of v.errors) errors.push({ row: n, ...e });
    if (v.rut) {
      if (existingRuts.has(v.rut) || seen.has(v.rut)) errors.push({ row: n, field: 'rut', error: 'rut_duplicado' });
      seen.set(v.rut, n);
    }
    if (!v.errors.length && v.rut) valid.push({ input: parsed.data, rut: v.rut, joinedOn: r.joinedOn });
  });

  errors.sort((a, b) => a.row - b.row);
  if (errors.length || dryRun) return c.json({ ok: errors.length === 0, errors, created: 0 } satisfies ImportResult);
  const db = c.env.DB;
  await db.batch(valid.flatMap((v) => insertPlayerStatements(db, uuid(), v.input, v.rut, v.joinedOn)));
  return c.json({ ok: true, errors: [], created: valid.length } satisfies ImportResult);
});
