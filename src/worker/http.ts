import type { Context } from 'hono';
import type { ZodType } from 'zod';

export class ApiError extends Error {
  constructor(public status: number, public code: string, public field?: string, public extra?: Record<string, unknown>) {
    super(code);
  }
}

export async function parseBody<T>(c: Context, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError(400, 'json_invalido');
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new ApiError(400, 'datos_invalidos', issue?.path.join('.'));
  }
  return r.data;
}

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

export function isUniqueViolation(e: unknown): boolean {
  return String((e as Error)?.message ?? e).includes('UNIQUE constraint failed');
}
