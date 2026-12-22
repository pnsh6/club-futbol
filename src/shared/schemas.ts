import { z } from 'zod';
import { normalizeInstagram } from './instagram';

const opt = z.string().trim().max(500).nullish().transform((v) => (v ? v : null));
const instagram = z
  .string()
  .nullish()
  .transform((v, ctx) => {
    if (!v || !v.trim()) return null;
    const h = normalizeInstagram(v);
    if (!h) ctx.addIssue({ code: 'custom', message: 'instagram_invalido' });
    return h;
  });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha_invalida');

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['adulta', 'serie', 'escuela']),
  birthYearFrom: z.number().int().nullish().transform((v) => v ?? null),
  birthYearTo: z.number().int().nullish().transform((v) => v ?? null),
  /** Si juega la temporada (seasonId, o la actual). Si no viene, no se cambia (al crear: sí juega). */
  active: z.boolean().optional(),
  seasonId: z.string().min(1).optional(),
  minAge: z.number().int().min(0).max(99).nullish().transform((v) => v ?? null),
  maxAge: z.number().int().min(0).max(99).nullish().transform((v) => v ?? null),
  exceptionSlots: z.number().int().min(0).max(30).optional().default(0),
  senioritySlots: z.number().int().min(0).max(30).optional().default(0),
  seniorityYears: z.number().int().min(0).max(50).optional().default(3),
  maxPlayers: z.number().int().min(1).max(999).nullish().transform((v) => v ?? null),
  /** Página de la serie en liganorte.cl (vacío = sin tabla). Si no viene, no se cambia. */
  leagueUrl: z.string().trim().max(300).transform((v) => v || null)
    .refine((v) => v === null || /^https:\/\/(www\.)?liganorte\.cl\//.test(v), { message: 'liga' }).nullable().optional(),
  leagueTeam: z.string().trim().max(80).transform((v) => v || null).nullable().optional(),
});

export const seasonSchema = z.object({ name: z.string().trim().min(1).max(40) });

export const positionSchema = z.object({
  code: z.string().trim().min(1).max(8).optional(),
  name: z.string().trim().min(1).max(60),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  sort: z.number().int().optional(),
  active: z.boolean().optional().default(true),
});

export const guardianSchema = z.object({
  name: z.string().trim().min(1).max(120),
  rut: opt,
  phone: z.string().trim().min(1).max(40),
  email: opt,
  relation: z.string().trim().min(1).max(40),
  isPrimary: z.boolean().optional().default(false),
});

export const playerFieldsSchema = z.object({
  rut: z.string(),
  firstNames: z.string().trim().min(1).max(120),
  lastNames: z.string().trim().min(1).max(120),
  birthDate: date,
  nationality: opt,
  phone: opt,
  email: opt,
  instagram,
  profession: opt,
  nickname: z.string().trim().max(40).nullish().transform((v) => (v ? v : null)),
  address: opt,
  leagueRegistrationNo: opt,
  primaryPosition: opt,
  secondaryPositions: z.array(z.string()).optional().default([]),
  dominantFoot: z.enum(['derecho', 'izquierdo', 'ambos']).nullish().transform((v) => v ?? null),
  heightCm: z.number().int().min(50).max(250).nullish().transform((v) => v ?? null),
  weightKg: z.number().min(10).max(250).nullish().transform((v) => v ?? null),
  healthProvider: z.enum(['fonasa', 'isapre', 'otra']).nullish().transform((v) => v ?? null),
  healthProviderName: opt,
  bloodType: opt,
  hasInsurance: z.boolean().optional().default(false),
  insuranceCompany: opt,
  insurancePolicy: opt,
  insuranceCoverage: opt,
  insuranceValidUntil: date.nullish().transform((v) => v ?? null),
  allergies: opt,
  emergencyName: opt,
  emergencyPhone: opt,
  emergencyRelation: opt,
  consentHealth: z.boolean().optional().default(false),
  consentImage: z.boolean().optional().default(false),
  consentDate: date.nullish().transform((v) => v ?? null),
  consentSignedBy: opt,
  guardians: z.array(guardianSchema).optional().default([]),
});

/** Lo que el jugador puede cambiar de su propia ficha. Nombre, RUT, nacimiento y categoría son del club. */
export const selfDataSchema = z.object({
  phone: z.string().trim().min(1).max(40),
  emergencyName: z.string().trim().min(1).max(120),
  emergencyPhone: z.string().trim().min(1).max(40),
  emergencyRelation: opt,
  email: z.string().trim().max(200).nullish().transform((v) => (v ? v : null)).refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), { message: 'correo' }),
  instagram,
  nickname: z.string().trim().max(40).nullish().transform((v) => (v ? v : null)),
  address: opt,
  profession: opt,
  healthProvider: z.enum(['fonasa', 'isapre', 'otra']).nullish().transform((v) => v ?? null),
  healthProviderName: opt,
  /** Propuestas: las confirma el club. */
  joinedYear: z.number().int().min(1940).max(2100).nullish().transform((v) => v ?? null),
  position: opt,
});
export const joinedOnSchema = z.object({ joinedOn: date });
export const proposalReviewSchema = z.object({ accept: z.boolean() });

export const playerCreateSchema = playerFieldsSchema.extend({ joinedOn: date });

export type PlayerInput = z.infer<typeof playerFieldsSchema>;
export type GuardianInput = z.infer<typeof guardianSchema>;

export const statusChangeSchema = z.object({
  status: z.enum(['activo', 'lesionado', 'prestamo', 'baja']),
  date,
  note: opt,
  leaveReason: z.enum(['fin_contrato', 'traspaso', 'retiro', 'otro']).nullish().transform((v) => v ?? null),
});

export const enrollmentsSchema = z.object({
  seasonId: z.string().min(1),
  items: z.array(
    z.object({
      categoryId: z.string().min(1),
      role: z.enum(['principal', 'adicional']),
      shirtNumber: z.number().int().min(0).max(999).nullish().transform((v) => v ?? null),
    }),
  ),
});

const amount = z.number().int().min(0).max(10_000_000);
const month = z.number().int().min(1).max(12);

export const feeConfigSchema = z.object({
  seasonId: z.string().min(1),
  settings: z
    .object({ startMonth: month, endMonth: month, dueDay: z.number().int().min(1).max(28) })
    .refine((s) => s.startMonth <= s.endMonth, { message: 'meses_invalidos', path: ['endMonth'] }),
  rates: z.array(z.object({ categoryId: z.string().min(1), monthlyAmount: amount.nullable() })).max(100),
});

export const feeOverrideSchema = z.object({
  seasonId: z.string().min(1),
  monthlyAmount: amount,
  reason: opt,
});

export const paymentSchema = z.object({
  /** Con meses elegidos: temporada de esos meses. Sin meses: el monto se reparte desde el mes más antiguo que se debe. */
  seasonId: z.string().min(1).nullish(),
  months: z.array(month).min(1).max(12).refine((m) => new Set(m).size === m.length, 'meses_repetidos').nullish(),
  paidOn: date,
  amount: z.number().int().min(1).max(10_000_000),
  method: z.enum(['transferencia', 'efectivo', 'otro']),
  note: opt,
});

const debtConcepts = z.array(z.enum(['cuotas', 'inscripcion', 'indumentaria', 'otro'])).min(1).max(4)
  .transform((c) => [...new Set(c)]);
export const oldDebtFieldsSchema = z.object({
  amount: z.number().int().min(1).max(10_000_000),
  concepts: debtConcepts,
  detail: optShortDebt(),
  dueOn: date.nullish().transform((v) => v ?? null),
});
function optShortDebt() { return z.string().trim().max(200).nullish().transform((v) => (v ? v : null)); }
/** Registrar una deuda: a un jugador que ya está o creando uno nuevo con lo mínimo. */
export const oldDebtCreateSchema = oldDebtFieldsSchema.extend({
  year: z.number().int().min(2000).max(2100),
  playerId: z.string().min(1).nullish(),
  newPlayer: z.object({
    rut: z.string(),
    firstNames: z.string().trim().min(1).max(120),
    lastNames: z.string().trim().min(1).max(120),
    birthDate: date,
    phone: opt,
  }).nullish(),
}).refine((d) => !!d.playerId !== !!d.newPlayer, { message: 'jugador_requerido', path: ['playerId'] });
export const oldDebtPaySchema = z.object({
  paidOn: date,
  amount: z.number().int().min(1).max(10_000_000),
  method: z.enum(['transferencia', 'efectivo', 'otro']),
  note: opt,
});
export const oldDebtWaiveSchema = z.object({
  /** Monto perdonado en total (0 = quitar la condonación). */
  amount: z.number().int().min(0).max(10_000_000),
  reason: z.string().trim().max(200).nullish().transform((v) => (v ? v : null)),
}).refine((w) => w.amount === 0 || !!w.reason, { message: 'motivo_requerido', path: ['reason'] });
export const howToPaySchema = z.object({ text: z.string().trim().max(500).nullish().transform((v) => (v ? v : null)) });

export const waiverSchema = z.object({
  seasonId: z.string().min(1),
  month,
  reason: z.string().trim().min(1).max(200),
});

// Caja del club.
const money = z.number().int().min(1).max(100_000_000);
export const expenseSchema = z.object({
  description: z.string().trim().min(1).max(120),
  categoryId: z.string().min(1),
  kind: z.enum(['una_vez', 'mensual', 'cuotas']),
  amount: money,
  installments: z.number().int().min(1).max(60).optional().default(1),
  firstDue: date,
  /** Solo una_vez: si ya está pagado, la fecha de pago. */
  paidOn: date.nullish().transform((v) => v ?? null),
  /** Mensual/cuotas: cuántos de los primeros vencimientos ya se pagaron (se marcan pagados en su fecha de vencimiento). */
  paidCount: z.number().int().min(0).max(600).optional().default(0),
  note: opt,
}).refine((e) => e.kind !== 'cuotas' || e.installments >= 2, { message: 'cuotas_minimo_2', path: ['installments'] });
export const expensePaySchema = z.object({ paidOn: date });
export const expenseEndSchema = z.object({ endedOn: date.nullable() });
export const incomeSchema = z.object({
  receivedOn: date,
  amount: money,
  kind: z.enum(['auspicio', 'rifa', 'aporte', 'otro']),
  description: z.string().trim().min(1).max(120),
});
export const openingSchema = z.object({ amount: z.number().int().min(-100_000_000).max(100_000_000), asOf: date });
export const expenseCategorySchema = z.object({ name: z.string().trim().min(1).max(40) });

const time = z.string().regex(/^\d{2}:\d{2}$/, 'hora_invalida').nullish().transform((v) => v || null);
const optShort = z.string().trim().max(200).nullish().transform((v) => (v ? v : null));
export const matchFieldsSchema = z.object({
  date,
  rival: z.string().trim().min(1).max(80),
  presentationTime: time,
  kickoffTime: time,
  field: z.string().trim().max(20).nullish().transform((v) => (v ? v : null)),
  phrase: optShort,
});
export const matchCreateSchema = matchFieldsSchema.extend({ categoryId: z.string().min(1) });
/** Lo que responde el propio jugador. */
export const selfCallSchema = z.object({ status: z.enum(['va', 'no_va', 'trabajo']) });

export const callUpdateSchema = z.object({
  status: z.enum(['va', 'no_va', 'por_confirmar', 'trabajo']).optional(),
  note: z.string().trim().max(80).nullish().transform((v) => (v === undefined ? undefined : v ? v : null)),
});
export const supportSchema = z.object({ playerId: z.string().min(1), note: z.string().trim().max(80).nullish().transform((v) => (v ? v : null)) });
export const sheetSchema = z.object({
  goalsFor: z.number().int().min(0).max(99).nullable(),
  goalsAgainst: z.number().int().min(0).max(99).nullable(),
  players: z.array(z.object({
    playerId: z.string().min(1),
    goals: z.number().int().min(0).max(20).default(0),
    yellow: z.number().int().min(0).max(2).default(0),
    red: z.boolean().default(false),
    redGames: z.number().int().min(1).max(999).nullish().transform((v) => v ?? null),
  })).max(60),
});
