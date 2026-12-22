import type { ExpiryState } from './dates';

export type PlayerStatus = 'activo' | 'lesionado' | 'prestamo' | 'baja';
export type LeaveReason = 'fin_contrato' | 'traspaso' | 'retiro' | 'otro';
export type CategoryKind = 'adulta' | 'serie' | 'escuela';
export type EnrollmentRole = 'principal' | 'adicional';
export type DocType = 'cedula' | 'certificado_medico' | 'autorizacion_apoderado' | 'consentimiento' | 'otro';

export type Position = { code: string; name: string; x: number; y: number; sort: number; active: boolean };
export type Category = { id: string; name: string; kind: CategoryKind; birthYearFrom: number | null; birthYearTo: number | null; active: boolean;
  minAge: number | null; maxAge: number | null; exceptionSlots: number; senioritySlots: number; seniorityYears: number; maxPlayers: number | null;
  leagueUrl?: string | null; leagueTeam?: string | null };
export type Season = { id: string; name: string; isCurrent: boolean };

export type FeeStatus = {
  status: 'al_dia' | 'atrasado' | 'sin_informacion'; amountDue?: number; lastPaymentOn?: string;
  /** Deuda de temporadas anteriores cargada como monto total (aparte de las cuotas). Solo si queda saldo. */
  oldDebt?: OldDebtStatus;
};
export type OldDebtStatus = { year: number; balance: number; dueOn: string | null; overdue: boolean };

export type Guardian = { id?: string; name: string; rut: string | null; phone: string; email: string | null; relation: string; isPrimary: boolean };

export type PlayerFields = {
  rut: string;
  firstNames: string;
  lastNames: string;
  birthDate: string;
  nationality: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  profession: string | null;
  nickname: string | null;
  address: string | null;
  leagueRegistrationNo: string | null;
  primaryPosition: string | null;
  secondaryPositions: string[];
  dominantFoot: 'derecho' | 'izquierdo' | 'ambos' | null;
  heightCm: number | null;
  weightKg: number | null;
  healthProvider: 'fonasa' | 'isapre' | 'otra' | null;
  healthProviderName: string | null;
  bloodType: string | null;
  hasInsurance: boolean;
  insuranceCompany: string | null;
  insurancePolicy: string | null;
  insuranceCoverage: string | null;
  insuranceValidUntil: string | null;
  allergies: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  emergencyRelation: string | null;
  consentHealth: boolean;
  consentImage: boolean;
  consentDate: string | null;
  consentSignedBy: string | null;
};

export type Player = PlayerFields & {
  id: string;
  photoUrl: string | null;
  status: PlayerStatus;
  statusChangedAt: string | null;
  statusNote: string | null;
  age: number;
  createdAt: string;
  updatedAt: string;
};

export type ClubPeriod = { id: string; joinedOn: string; leftOn: string | null; leaveReason: LeaveReason | null };

export type EnrollmentView = { categoryId: string; categoryName: string; seasonId: string; seasonName: string; role: EnrollmentRole; shirtNumber: number | null };

export type DocumentView = { id: string; docType: DocType; fileName: string; expiresOn: string | null; expiry: ExpiryState; url: string };

export type PlayerDetail = {
  player: Player;
  guardians: Guardian[];
  periods: ClubPeriod[];
  seniority: { months: number; text: string };
  enrollments: { current: EnrollmentView[]; history: { seasonId: string; seasonName: string; items: EnrollmentView[] }[] };
  documents: DocumentView[];
  fee: FeeStatus;
  /** La fecha de ingreso no es real: se creó a la persona sin preguntarla. */
  joinedEstimated?: boolean;
  /** Lo que propuso el jugador y falta revisar. */
  proposal?: PlayerProposal | null;
};

export type PlayerProposal = { joinedYear: number | null; position: string | null };
export type ProposalItem = PlayerProposal & { playerId: string; shortName: string; fullName: string; positionName: string | null; categoryName: string | null };
/** Lo que le falta a una ficha para estar completa. */
export type MissingData = 'telefono' | 'emergencia' | 'posicion' | 'ingreso';

export type PlayerListItem = {
  id: string;
  fullName: string;
  shortName: string;
  rut: string;
  age: number;
  primaryPosition: string | null;
  status: PlayerStatus;
  categories: { name: string; role: EnrollmentRole }[];
  fee: FeeStatus;
  docsAlert: 'vencido' | 'por_vencer' | null;
  photoUrl: string | null;
  missing?: MissingData[];
};

export type RosterRow = { fullName: string; rut: string; birthDate: string; leagueRegistrationNo: string | null; shirtNumber: number | null; role: EnrollmentRole };
export type RosterResponse = { category: { id: string; name: string }; season: { id: string; name: string }; rows: RosterRow[] };

export type ImportRow = {
  rut: string;
  firstNames: string;
  lastNames: string;
  birthDate: string;
  joinedOn: string;
  phone?: string;
  email?: string;
  instagram?: string;
  primaryPosition?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelation?: string;
  /** Número de fila en el Excel de origen (para informar errores). */
  sourceRow?: number;
};
export type ImportResult = { ok: boolean; errors: { row: number; field: string; error: string }[]; created: number };

export type FeeConfig = {
  seasonId: string;
  settings: import('./fees').FeeSettings;
  rates: { categoryId: string; categoryName: string; monthlyAmount: number | null }[];
};
export type PaymentMethod = 'transferencia' | 'efectivo' | 'otro';
export type PaymentView = {
  id: string; seasonId: string; seasonName: string; paidOn: string; amount: number; method: PaymentMethod;
  note: string | null; months: number[]; source: 'manual' | 'en_linea';
  allocations: { seasonId: string; seasonName: string; month: number; amount: number; full: boolean }[];
};
export type PlayerSeasonFees = {
  seasonId: string; seasonName: string; year: number; settings: import('./fees').FeeSettings;
  monthlyAmount: number | null;
  override: { monthlyAmount: number; reason: string | null } | null;
  months: import('./fees').MonthView[] | null;
};
export type PlayerFees = { status: FeeStatus; seasons: PlayerSeasonFees[]; payments: PaymentView[]; debts: OldDebtView[]; howToPay: string | null; /** Ya entró a la app con su clave. */ hasAccess?: boolean };

export type DebtConcept = 'cuotas' | 'inscripcion' | 'indumentaria' | 'otro';
export type OldDebtPayment = { id: string; paidOn: string; amount: number; method: PaymentMethod; note: string | null };
export type OldDebtView = {
  id: string; playerId: string; year: number; amount: number; concepts: DebtConcept[]; detail: string | null; dueOn: string | null;
  paid: number; waived: number; waivedReason: string | null; balance: number;
  /** Pasó el plazo y queda saldo: no habilitado para partidos. */
  overdue: boolean;
  payments: OldDebtPayment[];
};
export type OldDebtListItem = Omit<OldDebtView, 'payments'> & { fullName: string; shortName: string; rut: string; lastPaidOn: string | null; categoryId: string | null; categoryName: string | null };
export type OldDebtList = {
  year: number;
  summary: { total: number; paid: number; waived: number; pending: number; owing: number };
  items: OldDebtListItem[];
};
export type FeeMonthRow = { playerId: string; fullName: string; shortName: string; categoryName: string; state: import('./fees').MonthState; amount: number; paid: number; due: number };
export type FeeMonthView = {
  seasonId: string; month: number; settings: import('./fees').FeeSettings;
  /** collected: lo abonado a las cuotas del mes (de cuando sea); inAdvance: la parte pagada antes de que empezara el mes. */
  summary: { collected: number; inAdvance: number; pending: number; waived: number };
  rows: FeeMonthRow[];
};

export type MatchListItem = {
  id: string; categoryId: string; categoryName: string; date: string; rival: string; kickoffTime: string | null; field: string | null;
  played: boolean; goalsFor: number | null; goalsAgainst: number | null;
  counts: { va: number; no_va: number; por_confirmar: number; fuera: number }; attended: number; yellows: number; reds: number;
  presentationTime?: string | null;
  /** Solo para el jugador: su respuesta y lo que hizo. Null si no estaba en la convocatoria. */
  mine?: MyMatch | null;
};
export type MyMatch = { status: import('./matches').CallStatus; blocked: boolean; attended: boolean; goals: number; yellow: number; red: boolean };
/** Partido jugado como lo ve el jugador: sin tarjetas ni asistencia de sus compañeros. */
export type MatchSummary = {
  match: { id: string; categoryId: string; categoryName: string; date: string; rival: string; goalsFor: number | null; goalsAgainst: number | null };
  scorers: { playerId: string; name: string; goals: number }[];
  mine: { attended: boolean; goals: number; yellow: number; red: boolean } | null;
};
export type MatchRow = import('./matches').CallRow & { attended: boolean; goals: number; yellow: number; red: boolean; redGames: number | null; yellowsAfter: number; position: string | null; positionName: string | null };
export type MatchDetail = {
  match: import('./matches').MatchInfo & { id: string; categoryId: string; categoryName: string; played: boolean; goalsFor: number | null; goalsAgainst: number | null };
  rows: MatchRow[];
  photos: { id: string; url: string }[];
};
export type PlayerSports = { seasonName: string | null; played: number; total: number; goals: number; yellow: number; red: number; suspended: boolean; suspension: import('./matches').Suspension | null };

export type PlayerStatLine = { playerId: string; name: string; goals: number; attended: number; yellow: number; red: number };
export type LeagueLine = { name: string; playerId: string | null; value: number };
export type MatchStats = { seasonName: string | null; team: import('./matches').TeamStats; players: PlayerStatLine[]; league?: { goals: LeagueLine[]; yellows: LeagueLine[] } };

/** Vista del entrenador. */
export type SquadPlayer = {
  playerId: string; name: string; nickname: string | null; position: string | null; positionName: string | null;
  injured: boolean; suspended: boolean; blocked: boolean; yellows: number; played: number; goals: number;
};
export type Squad = { total: number; players: SquadPlayer[] };
export type CoachMatchLine = { matchId: string; date: string; rival: string; goalsFor: number | null; goalsAgainst: number | null; attended: boolean; goals: number; yellow: number; red: boolean };
export type CoachEvent = { kind: 'roja' | 'amarillas' | 'liga' | 'lesion'; date: string; text: string };
export type CoachPlayer = {
  player: { id: string; firstNames: string; lastNames: string; nickname: string | null; photoUrl: string | null; age: number | null; shirtNumber: number | null; categoryId: string | null; categoryName: string | null;
    position: string | null; positionName: string | null; secondary: string[]; status: string; statusNote: string | null };
  condition: { injured: boolean; suspended: boolean; blocked: boolean; yellows: number };
  season: { name: string | null; played: number; total: number; goals: number; yellow: number; red: number; league: { goals: number; yellows: number } | null };
  next: { matchId: string; date: string; rival: string; status: import('./matches').CallStatus } | null;
  matches: CoachMatchLine[];
  events: CoachEvent[];
};
export type MatchPlan = { lines: number[]; slots: (string | null)[]; notes: string | null; updatedAt: string | null };
