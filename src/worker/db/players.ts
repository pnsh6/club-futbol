import { ageOn, formatSeniority, seniorityMonths } from '../../shared/dates';
import type { GuardianInput, PlayerInput } from '../../shared/schemas';
import type { Guardian, Player, PlayerDetail } from '../../shared/types';
import { nowIso, uuid } from '../http';
import { playerEnrollments } from '../routes/enrollments';

export const fileUrl = (key: string | null) => (key ? `/api/files/${key}` : null);

export function rowToPlayer(r: any, today: string): Player {
  return {
    id: r.id,
    rut: r.rut,
    firstNames: r.first_names,
    lastNames: r.last_names,
    birthDate: r.birth_date,
    nationality: r.nationality,
    phone: r.phone,
    email: r.email,
    address: r.address,
    photoUrl: fileUrl(r.photo_key),
    leagueRegistrationNo: r.league_registration_no,
    primaryPosition: r.primary_position,
    secondaryPositions: JSON.parse(r.secondary_positions || '[]'),
    dominantFoot: r.dominant_foot,
    heightCm: r.height_cm,
    weightKg: r.weight_kg,
    healthProvider: r.health_provider,
    healthProviderName: r.health_provider_name,
    bloodType: r.blood_type,
    hasInsurance: !!r.has_insurance,
    insuranceCompany: r.insurance_company,
    insurancePolicy: r.insurance_policy,
    insuranceCoverage: r.insurance_coverage,
    insuranceValidUntil: r.insurance_valid_until,
    allergies: r.allergies,
    emergencyName: r.emergency_name,
    emergencyPhone: r.emergency_phone,
    emergencyRelation: r.emergency_relation,
    status: r.status,
    statusChangedAt: r.status_changed_at,
    statusNote: r.status_note,
    consentHealth: !!r.consent_health,
    consentImage: !!r.consent_image,
    consentDate: r.consent_date,
    consentSignedBy: r.consent_signed_by,
    age: ageOn(r.birth_date, today),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Columnas editables de la ficha, en orden, y sus valores. */
export function playerColumns(input: PlayerInput, rut: string): [string[], unknown[]] {
  const insurance = input.hasInsurance;
  const cols: Record<string, unknown> = {
    rut,
    first_names: input.firstNames,
    last_names: input.lastNames,
    birth_date: input.birthDate,
    nationality: input.nationality,
    phone: input.phone,
    email: input.email,
    address: input.address,
    league_registration_no: input.leagueRegistrationNo,
    primary_position: input.primaryPosition,
    secondary_positions: JSON.stringify(input.secondaryPositions ?? []),
    dominant_foot: input.dominantFoot,
    height_cm: input.heightCm,
    weight_kg: input.weightKg,
    health_provider: input.healthProvider,
    health_provider_name: input.healthProviderName,
    blood_type: input.bloodType,
    has_insurance: insurance ? 1 : 0,
    insurance_company: insurance ? input.insuranceCompany : null,
    insurance_policy: insurance ? input.insurancePolicy : null,
    insurance_coverage: insurance ? input.insuranceCoverage : null,
    insurance_valid_until: insurance ? input.insuranceValidUntil : null,
    allergies: input.allergies,
    emergency_name: input.emergencyName,
    emergency_phone: input.emergencyPhone,
    emergency_relation: input.emergencyRelation,
    consent_health: input.consentHealth ? 1 : 0,
    consent_image: input.consentImage ? 1 : 0,
    consent_date: input.consentDate,
    consent_signed_by: input.consentSignedBy,
  };
  return [Object.keys(cols), Object.values(cols)];
}

export function guardianInserts(db: D1Database, playerId: string, guardians: GuardianInput[]) {
  return guardians.map((g, i) =>
    db
      .prepare('INSERT INTO guardians (id, player_id, name, rut, phone, email, relation, is_primary) VALUES (?,?,?,?,?,?,?,?)')
      .bind(uuid(), playerId, g.name, g.rut, g.phone, g.email, g.relation, g.isPrimary || (i === 0 && !guardians.some((x) => x.isPrimary)) ? 1 : 0),
  );
}

export function insertPlayerStatements(db: D1Database, id: string, input: PlayerInput, rut: string, joinedOn: string) {
  const [cols, vals] = playerColumns(input, rut);
  const now = nowIso();
  return [
    db
      .prepare(`INSERT INTO players (id, ${cols.join(', ')}, status, status_changed_at, created_at, updated_at) VALUES (?, ${cols.map(() => '?').join(', ')}, 'activo', ?, ?, ?)`)
      .bind(id, ...vals, joinedOn, now, now),
    db.prepare('INSERT INTO club_periods (id, player_id, joined_on) VALUES (?,?,?)').bind(uuid(), id, joinedOn),
    ...guardianInserts(db, id, input.guardians ?? []),
  ];
}

export async function validPositionCodes(db: D1Database): Promise<Set<string>> {
  const { results } = await db.prepare('SELECT code FROM positions').all<{ code: string }>();
  return new Set(results.map((r) => r.code));
}

export type DetailExtras = {
  enrollments?: PlayerDetail['enrollments'];
  documents?: PlayerDetail['documents'];
  fee?: PlayerDetail['fee'];
};

export async function getPlayerDetail(db: D1Database, id: string, today: string): Promise<PlayerDetail | null> {
  const row = await db.prepare('SELECT * FROM players WHERE id=?').bind(id).first();
  if (!row) return null;
  const [g, p] = await db.batch([
    db.prepare('SELECT * FROM guardians WHERE player_id=? ORDER BY is_primary DESC, name').bind(id),
    db.prepare('SELECT * FROM club_periods WHERE player_id=? ORDER BY joined_on').bind(id),
  ]);
  const guardians: Guardian[] = (g.results as any[]).map((r) => ({
    id: r.id, name: r.name, rut: r.rut, phone: r.phone, email: r.email, relation: r.relation, isPrimary: !!r.is_primary,
  }));
  const periods = (p.results as any[]).map((r) => ({ id: r.id, joinedOn: r.joined_on, leftOn: r.left_on, leaveReason: r.leave_reason }));
  const months = seniorityMonths(periods, today);
  return {
    player: rowToPlayer(row, today),
    guardians,
    periods,
    seniority: { months, text: formatSeniority(months, periods.length) },
    enrollments: await playerEnrollments(db, id),
    documents: [],
    fee: { status: 'sin_informacion' },
  };
}
