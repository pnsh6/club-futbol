import { addDays, ageOn, formatSeniority, seniorityMonths } from '../../shared/dates';
import { playerSearchText, searchKey } from '../../shared/search';
import type { GuardianInput, PlayerInput } from '../../shared/schemas';
import type { FeeStatus, Guardian, MissingData, Player, PlayerDetail, PlayerListItem } from '../../shared/types';
import { nowIso, uuid } from '../http';
import { playerEnrollments } from '../routes/enrollments';
import { playerDocuments } from '../routes/files';
import { shortName } from '../../shared/names';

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
    instagram: r.instagram ?? null,
    profession: r.profession ?? null,
    nickname: r.nickname ?? null,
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
    instagram: input.instagram ?? null,
    profession: input.profession ?? null,
    nickname: input.nickname ?? null,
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
    search_text: playerSearchText({ ...input, rut }),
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

export function insertPlayerStatements(db: D1Database, id: string, input: PlayerInput, rut: string, joinedOn: string, joinedEstimated = false) {
  const [cols, vals] = playerColumns(input, rut);
  const now = nowIso();
  return [
    db
      .prepare(`INSERT INTO players (id, ${cols.join(', ')}, status, status_changed_at, created_at, updated_at) VALUES (?, ${cols.map(() => '?').join(', ')}, 'activo', ?, ?, ?)`)
      .bind(id, ...vals, joinedOn, now, now),
    db.prepare('INSERT INTO club_periods (id, player_id, joined_on, joined_estimated) VALUES (?,?,?,?)').bind(uuid(), id, joinedOn, joinedEstimated ? 1 : 0),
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
  const [g, p, prop] = await db.batch([
    db.prepare('SELECT * FROM guardians WHERE player_id=? ORDER BY is_primary DESC, name').bind(id),
    db.prepare('SELECT * FROM club_periods WHERE player_id=? ORDER BY joined_on').bind(id),
    db.prepare('SELECT joined_year, position FROM player_proposals WHERE player_id=?').bind(id),
  ]);
  const guardians: Guardian[] = (g.results as any[]).map((r) => ({
    id: r.id, name: r.name, rut: r.rut, phone: r.phone, email: r.email, relation: r.relation, isPrimary: !!r.is_primary,
  }));
  const periods = (p.results as any[]).map((r) => ({ id: r.id, joinedOn: r.joined_on, leftOn: r.left_on, leaveReason: r.leave_reason }));
  const months = seniorityMonths(periods, today);
  const joinedEstimated = (p.results as any[]).some((r) => !r.left_on && r.joined_estimated);
  const pending = prop.results[0] as { joined_year: number | null; position: string | null } | undefined;
  return {
    player: rowToPlayer(row, today),
    guardians,
    periods,
    seniority: { months, text: joinedEstimated ? 'Antigüedad por confirmar' : formatSeniority(months, periods.length) },
    joinedEstimated,
    proposal: pending ? { joinedYear: pending.joined_year, position: pending.position } : null,
    enrollments: await playerEnrollments(db, id),
    documents: await playerDocuments(db, id, today),
    fee: { status: 'sin_informacion' },
  };
}

/** Qué le falta a la ficha (fila de players con joined_estimated). */
export function missingData(r: any): MissingData[] {
  const out: MissingData[] = [];
  if (!r.phone) out.push('telefono');
  if (!r.emergency_name || !r.emergency_phone) out.push('emergencia');
  if (!r.primary_position) out.push('posicion');
  if (r.joined_estimated) out.push('ingreso');
  return out;
}

export type ListFilters = { q?: string; categoryId?: string; seasonId?: string; status?: string; docs?: string; ficha?: string };

export async function listPlayers(db: D1Database, f: ListFilters, today: string): Promise<Omit<PlayerListItem, 'fee'>[]> {
  const season = f.seasonId
    ? f.seasonId
    : (await db.prepare('SELECT id FROM seasons WHERE is_current=1').first<{ id: string }>())?.id ?? '';
  const where: string[] = [];
  const args: unknown[] = [];
  // 'todos' incluye a los dados de baja (Finanzas los necesita si quedaron debiendo).
  if (f.status === 'todos') where.push('1=1');
  else if (f.status) { where.push('p.status = ?'); args.push(f.status); }
  else where.push("p.status <> 'baja'");
  if (f.q?.trim()) {
    for (const word of searchKey(f.q).split(' ')) { where.push('p.search_text LIKE ?'); args.push(`%${word}%`); }
  }
  if (f.categoryId) {
    where.push('EXISTS (SELECT 1 FROM enrollments e WHERE e.player_id = p.id AND e.category_id = ? AND e.season_id = ?)');
    args.push(f.categoryId, season);
  }
  const soon = addDays(today, 30);
  const { results } = await db
    .prepare(
      `SELECT p.*,
        (SELECT json_group_array(json_object('name', c.name, 'role', e.role)) FROM
           (SELECT * FROM enrollments WHERE player_id = p.id AND season_id = ? ORDER BY role DESC) e
           JOIN categories c ON c.id = e.category_id) AS cats,
        (SELECT MIN(d.expires_on) FROM documents d WHERE d.player_id = p.id AND d.expires_on IS NOT NULL
           AND d.uploaded_at = (SELECT MAX(d2.uploaded_at) FROM documents d2 WHERE d2.player_id = d.player_id AND d2.doc_type = d.doc_type)) AS next_expiry,
        EXISTS (SELECT 1 FROM club_periods cp WHERE cp.player_id = p.id AND cp.left_on IS NULL AND cp.joined_estimated = 1) AS joined_estimated
       FROM players p WHERE ${where.join(' AND ')}
       ORDER BY p.last_names COLLATE NOCASE, p.first_names COLLATE NOCASE`,
    )
    .bind(season, ...args)
    .all<any>();
  const items = results.map((r) => {
    const sortKey = searchKey(`${r.last_names} ${r.first_names}`);
    const docsAlert: PlayerListItem['docsAlert'] = !r.next_expiry ? null : r.next_expiry < today ? 'vencido' : r.next_expiry <= soon ? 'por_vencer' : null;
    return {
      id: r.id,
      fullName: `${r.first_names} ${r.last_names}`,
      shortName: shortName(r.first_names, r.last_names),
      rut: r.rut,
      age: ageOn(r.birth_date, today),
      primaryPosition: r.primary_position,
      status: r.status,
      categories: JSON.parse(r.cats || '[]').filter((c: any) => c.name),
      docsAlert,
      photoUrl: fileUrl(r.photo_key),
      missing: missingData(r),
      sortKey,
    };
  });
  // Orden por apellido sin tildes (SQLite NOCASE no ignora tildes).
  items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const clean = items.map(({ sortKey: _s, ...rest }) => rest);
  return clean.filter((i) => (f.docs !== 'alerta' || i.docsAlert) && (f.ficha !== 'incompleta' || i.missing!.length > 0));
}

export function withFees<T extends { id: string }>(items: T[], fees: Map<string, FeeStatus>): (T & { fee: FeeStatus })[] {
  return items.map((i) => ({ ...i, fee: fees.get(i.id) ?? { status: 'sin_informacion' } }));
}
