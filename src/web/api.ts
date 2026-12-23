import type {
  Category, CoachPlayer, MatchPlan, Squad, FeeConfig, MatchDetail, MatchListItem, MatchStats, MatchSummary, PlayerSports, FeeMonthView, PaymentMethod, PlayerFees, OldDebtList, OldDebtView, DebtConcept, ImportResult, ImportRow, PlayerDetail, PlayerListItem, PlayerStatus, Position, ProposalItem, RosterResponse, Season,
} from '../shared/types';
import type { CallStatus } from '../shared/matches';
import type { LeagueData } from '../shared/league';
export type LeagueSettingsInput = { name: string; siteUrl: string; autoDaily: boolean; importFixture: boolean; importResults: boolean; importStats: boolean; importSanctions: boolean };
export type LeagueRun = { categoryId: string; name: string; ok: boolean; error?: string; teams?: number; created?: number; linked?: number; results?: number; names?: number; sanctions?: number };
export type LeagueConfig = {
  settings: LeagueSettingsInput & { lastRunAt: string | null; lastOk: boolean | null };
  categories: { id: string; name: string; leagueUrl: string | null; leagueTeam: string | null; lastRun: (LeagueRun & { at: string }) | null }[];
  names: { categoryId: string; categoryName: string; leagueName: string; playerId: string | null; auto: boolean; playerName: string | null; goals: number; yellows: number }[];
};
export type LeagueResponse = { configured: false } | ({ configured: true; url: string; team: string | null; fetchedAt: string } & LeagueData);
import type { Me, Role } from '../shared/access';
import type { CashSummary, ExpenseCategory, ExpenseKind, ExpenseView, IncomeKind } from '../shared/caja';

export class ApiFailure extends Error {
  constructor(public status: number, public code: string, public field?: string, public data?: any) {
    super(code);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin' };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }
  const res = await fetch(path, init);
  const data: any = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event('club:sin-sesion'));
  if (!res.ok) throw new ApiFailure(res.status, data.error ?? 'error', data.field, data);
  return data as T;
}

const fileForm = (file: File) => { const f = new FormData(); f.set('file', file); return f; };

export type ListFilters = { q?: string; categoryId?: string; seasonId?: string; status?: string; fee?: string; docs?: string; ficha?: string };

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export type UserView = {
  id: string; name: string; rut: string; phone: string | null; role: Role; categoryIds: string[]; active: boolean;
  lastLoginAt: string | null; hasPin: boolean; invitePending: boolean;
};
export type AccessCode = { code: string; name: string; phone: string | null };
export type PlayerAccess = { state: 'sin_acceso' | 'pendiente' | 'activo' | 'staff'; lastLoginAt: string | null };
export type UserInput = { name: string; rut: string; phone: string | null; role: Exclude<Role, 'jugador'>; categoryIds: string[] };

export const api = {
  auth: {
    me: () => call<{ me: Me; needsPin: boolean }>('GET', '/api/me'),
    login: (rut: string, secret: string, remember: boolean) => call<{ needsPin: boolean; me: Me }>('POST', '/api/auth/login', { rut, secret, remember }),
    setPin: (pin: string, remember: boolean) => call<{ me: Me }>('POST', '/api/auth/pin', { pin, remember }),
    logout: () => call<{ ok: true }>('POST', '/api/auth/logout'),
    changePin: (current: string, pin: string) => call<{ ok: true }>('POST', '/api/auth/cambiar-clave', { current, pin }),
  },
  users: {
    list: () => call<{ items: UserView[]; players: { total: number; withAccess: number } }>('GET', '/api/users'),
    create: (b: UserInput) => call<AccessCode & { id: string }>('POST', '/api/users', b),
    update: (id: string, b: Omit<UserInput, 'rut'> & { active: boolean }) => call<{ ok: true }>('PUT', `/api/users/${id}`, b),
    newCode: (id: string) => call<AccessCode>('POST', `/api/users/${id}/code`),
    playerAccess: (playerId: string) => call<PlayerAccess>('GET', `/api/players/${playerId}/access`),
    grantPlayer: (playerId: string) => call<AccessCode>('POST', `/api/players/${playerId}/access`),
    revokePlayer: (playerId: string) => call<{ ok: true }>('DELETE', `/api/players/${playerId}/access`),
    grantAll: () => call<{ items: (AccessCode & { playerId: string })[] }>('POST', '/api/players/access/bulk'),
  },
  players: {
    list: (f: ListFilters = {}) => call<{ items: PlayerListItem[] }>('GET', `/api/players${qs(f)}`),
    get: (id: string) => call<PlayerDetail>('GET', `/api/players/${id}`),
    create: (body: unknown) => call<{ id: string }>('POST', '/api/players', body),
    update: (id: string, body: unknown) => call<{ ok: true }>('PUT', `/api/players/${id}`, body),
    setStatus: (id: string, body: { status: PlayerStatus; date: string; note?: string | null; leaveReason?: string | null }) =>
      call<{ ok: true }>('POST', `/api/players/${id}/status`, body),
    setEnrollments: (id: string, body: { seasonId: string; items: { categoryId: string; role: 'principal' | 'adicional'; shirtNumber?: number | null }[] }) =>
      call<{ ok: true }>('PUT', `/api/players/${id}/enrollments`, body),
    uploadPhoto: (id: string, file: File) => {
      const f = new FormData();
      f.set('file', file);
      return call<{ photoUrl: string }>('PUT', `/api/players/${id}/photo`, f);
    },
    /** Datos que edita el propio jugador. */
    saveSelf: (id: string, body: SelfInput) => call<{ ok: true }>('PUT', `/api/players/${id}/self`, body),
    uploadSelfPhoto: (id: string, file: File) => call<{ photoUrl: string }>('PUT', `/api/players/${id}/self-photo`, fileForm(file)),
    setJoinedOn: (id: string, joinedOn: string) => call<{ ok: true }>('PUT', `/api/players/${id}/joined-on`, { joinedOn }),
    proposals: () => call<{ items: ProposalItem[] }>('GET', '/api/proposals'),
    reviewProposal: (id: string, accept: boolean) => call<{ ok: true }>('POST', `/api/players/${id}/proposal`, { accept }),
    uploadDocument: (id: string, file: File, docType: string, expiresOn: string | null) => {
      const f = new FormData();
      f.set('file', file);
      f.set('docType', docType);
      if (expiresOn) f.set('expiresOn', expiresOn);
      return call<{ id: string }>('POST', `/api/players/${id}/documents`, f);
    },
  },
  documents: { remove: (id: string) => call<{ ok: true }>('DELETE', `/api/documents/${id}`) },
  categories: {
    list: (seasonId?: string) => call<{ items: Category[] }>('GET', `/api/categories${qs({ seasonId })}`),
    create: (body: unknown) => call<{ id: string }>('POST', '/api/categories', body),
    update: (id: string, body: unknown) => call<{ ok: true }>('PUT', `/api/categories/${id}`, body),
    usage: (seasonId: string, excludePlayerId?: string) =>
      call<{ items: Record<string, { total: number; exceptions: number; seniority: number }> }>('GET', `/api/categories/usage${qs({ seasonId, excludePlayerId })}`),
  },
  seasons: {
    list: () => call<{ items: Season[] }>('GET', '/api/seasons'),
    create: (name: string) => call<{ id: string }>('POST', '/api/seasons', { name }),
    makeCurrent: (id: string) => call<{ ok: true }>('POST', `/api/seasons/${id}/current`),
  },
  positions: {
    list: () => call<{ items: Position[] }>('GET', '/api/positions'),
    update: (code: string, body: unknown) => call<{ ok: true }>('PUT', `/api/positions/${code}`, body),
  },
  rosters: { get: (categoryId: string, seasonId?: string) => call<RosterResponse>('GET', `/api/rosters${qs({ categoryId, seasonId })}`) },
  fees: {
    config: (seasonId: string) => call<FeeConfig>('GET', `/api/fees/config${qs({ seasonId })}`),
    saveConfig: (body: { seasonId: string; settings: FeeConfig['settings']; rates: { categoryId: string; monthlyAmount: number | null }[] }) =>
      call<FeeConfig>('PUT', '/api/fees/config', body),
    setOverride: (playerId: string, body: { seasonId: string; monthlyAmount: number; reason: string | null }) =>
      call<void>('PUT', `/api/players/${playerId}/fee-override`, body),
    clearOverride: (playerId: string, seasonId: string) => call<void>('DELETE', `/api/players/${playerId}/fee-override${qs({ seasonId })}`),
    playerFees: (playerId: string) => call<PlayerFees>('GET', `/api/players/${playerId}/fees`),
    pay: (playerId: string, body: { seasonId?: string; months?: number[]; paidOn: string; amount: number; method: PaymentMethod; note: string | null }) =>
      call<{ id: string }>('POST', `/api/players/${playerId}/payments`, body),
    deletePayment: (id: string) => call<void>('DELETE', `/api/payments/${id}`),
    waive: (playerId: string, body: { seasonId: string; month: number; reason: string }) => call<void>('PUT', `/api/players/${playerId}/waivers`, body),
    unwaive: (playerId: string, seasonId: string, month: number) =>
      call<void>('DELETE', `/api/players/${playerId}/waivers${qs({ seasonId, month: String(month) })}`),
    month: (seasonId: string, month: number, categoryId?: string) =>
      call<FeeMonthView>('GET', `/api/fees/month${qs({ seasonId, month: String(month), categoryId })}`),
  },
  debts: {
    list: (year: number) => call<OldDebtList>('GET', `/api/debts${qs({ year: String(year) })}`),
    create: (body: { year: number; playerId?: string | null; newPlayer?: { rut: string; firstNames: string; lastNames: string; birthDate: string; phone: string | null } | null; amount: number; concepts: DebtConcept[]; detail: string | null; dueOn: string | null }) =>
      call<{ id: string; playerId: string }>('POST', '/api/debts', body),
    update: (id: string, body: { amount: number; concepts: DebtConcept[]; detail: string | null; dueOn: string | null }) => call<OldDebtView>('PUT', `/api/debts/${id}`, body),
    remove: (id: string) => call<void>('DELETE', `/api/debts/${id}`),
    pay: (id: string, body: { paidOn: string; amount: number; method: PaymentMethod; note: string | null }) => call<{ id: string }>('POST', `/api/debts/${id}/payments`, body),
    deletePayment: (id: string) => call<void>('DELETE', `/api/debt-payments/${id}`),
    waive: (id: string, body: { amount: number; reason: string | null }) => call<OldDebtView>('PUT', `/api/debts/${id}/waive`, body),
    howToPay: () => call<{ text: string | null }>('GET', '/api/fees/how-to-pay'),
    saveHowToPay: (text: string | null) => call<{ text: string | null }>('PUT', '/api/fees/how-to-pay', { text }),
  },
  caja: {
    summary: (month?: string) => call<CashSummary>('GET', `/api/caja/summary${qs({ month })}`),
    createExpense: (body: { description: string; categoryId: string; kind: ExpenseKind; amount: number; installments?: number; firstDue: string; paidOn?: string | null; paidCount?: number; note?: string | null }) =>
      call<{ id: string }>('POST', '/api/caja/expenses', body),
    expense: (id: string) => call<ExpenseView>('GET', `/api/caja/expenses/${id}`),
    deleteExpense: (id: string) => call<{ ok: true }>('DELETE', `/api/caja/expenses/${id}`),
    endExpense: (id: string, endedOn: string | null) => call<ExpenseView>('PUT', `/api/caja/expenses/${id}/end`, { endedOn }),
    payItem: (id: string, seq: number, paidOn: string) => call<ExpenseView>('POST', `/api/caja/expenses/${id}/payments/${seq}`, { paidOn }),
    unpayItem: (id: string, seq: number) => call<ExpenseView>('DELETE', `/api/caja/expenses/${id}/payments/${seq}`),
    uploadDocument: (id: string, file: File) => call<{ url: string }>('PUT', `/api/caja/expenses/${id}/document`, fileForm(file)),
    uploadReceipt: (id: string, seq: number, file: File) => call<{ url: string }>('PUT', `/api/caja/expenses/${id}/payments/${seq}/receipt`, fileForm(file)),
    createIncome: (body: { receivedOn: string; amount: number; kind: IncomeKind; description: string }) => call<{ id: string }>('POST', '/api/caja/incomes', body),
    deleteIncome: (id: string) => call<{ ok: true }>('DELETE', `/api/caja/incomes/${id}`),
    uploadIncomeReceipt: (id: string, file: File) => call<{ url: string }>('PUT', `/api/caja/incomes/${id}/receipt`, fileForm(file)),
    opening: () => call<{ opening: { amount: number; asOf: string } | null }>('GET', '/api/caja/opening'),
    saveOpening: (body: { amount: number; asOf: string }) => call<{ opening: { amount: number; asOf: string } }>('PUT', '/api/caja/opening', body),
    categories: () => call<{ items: ExpenseCategory[] }>('GET', '/api/caja/categories'),
    addCategory: (name: string) => call<{ items: ExpenseCategory[] }>('POST', '/api/caja/categories', { name }),
    renameCategory: (id: string, name: string) => call<{ items: ExpenseCategory[] }>('PUT', `/api/caja/categories/${id}`, { name }),
  },
  import: { run: (rows: ImportRow[], dryRun: boolean) => call<ImportResult>('POST', `/api/import?dryRun=${dryRun ? 1 : 0}`, { rows }) },
  league: (categoryId: string) => call<LeagueResponse>('GET', `/api/league${qs({ categoryId })}`),
  leagueConfig: {
    get: () => call<LeagueConfig>('GET', '/api/league/settings'),
    save: (body: LeagueSettingsInput) => call<{ ok: true }>('PUT', '/api/league/settings', body),
    series: (categoryId: string, body: { leagueUrl: string; leagueTeam: string }) => call<{ ok: true }>('PUT', `/api/league/series/${categoryId}`, body),
    link: (body: { categoryId: string; leagueName: string; playerId: string | null }) => call<{ ok: true }>('PUT', '/api/league/names', body),
    sync: (categoryId?: string) => call<{ items: LeagueRun[] }>('POST', `/api/league/sync${qs({ categoryId })}`),
  },
  coach: {
    squad: (categoryId: string) => call<Squad>('GET', `/api/coach/squad${qs({ categoryId })}`),
    player: (id: string) => call<CoachPlayer>('GET', `/api/coach/players/${id}`),
    plan: (matchId: string) => call<{ plan: MatchPlan | null }>('GET', `/api/matches/${matchId}/plan`),
    savePlan: (matchId: string, body: { lines: number[]; slots: (string | null)[]; notes: string | null }) => call<{ ok: true }>('PUT', `/api/matches/${matchId}/plan`, body),
    formations: () => call<{ items: { id: string; lines: number[] }[] }>('GET', '/api/formations'),
    addFormation: (lines: number[]) => call<{ id: string }>('POST', '/api/formations', { lines }),
    removeFormation: (id: string) => call<{ ok: true }>('DELETE', `/api/formations/${id}`),
  },
  matches: {
    list: (categoryId?: string) => call<{ items: MatchListItem[] }>('GET', `/api/matches${qs({ categoryId })}`),
    get: (id: string) => call<MatchDetail>('GET', `/api/matches/${id}`),
    stats: (categoryId: string) => call<MatchStats>('GET', `/api/matches/stats${qs({ categoryId })}`),
    create: (body: MatchInput & { categoryId: string }) => call<{ id: string }>('POST', '/api/matches', body),
    update: (id: string, body: MatchInput) => call<{ ok: true }>('PUT', `/api/matches/${id}`, body),
    remove: (id: string) => call<{ ok: true }>('DELETE', `/api/matches/${id}`),
    support: () => call<{ items: MatchListItem[] }>('GET', '/api/matches/apoyo'),
    summary: (id: string) => call<MatchSummary>('GET', `/api/matches/${id}/resumen`),
    mine: (id: string) => call<{ status: CallStatus; open: boolean; blocked: 'suspendido' | 'lesionado' | null }>('GET', `/api/matches/${id}/yo`),
    answer: (id: string, status: 'va' | 'no_va' | 'trabajo') => call<{ ok: true; status: CallStatus }>('PUT', `/api/matches/${id}/yo`, { status }),
    setCall: (id: string, playerId: string, body: { status?: CallStatus; note?: string | null }) => call<{ ok: true }>('PUT', `/api/matches/${id}/players/${playerId}`, body),
    addSupport: (id: string, playerId: string, note: string | null) => call<{ ok: true }>('POST', `/api/matches/${id}/support`, { playerId, note }),
    removePlayer: (id: string, playerId: string) => call<{ ok: true }>('DELETE', `/api/matches/${id}/players/${playerId}`),
    saveSheet: (id: string, body: SheetInput) => call<{ ok: true }>('PUT', `/api/matches/${id}/sheet`, body),
    uploadPhoto: (id: string, file: File) => call<{ id: string; url: string }>('POST', `/api/matches/${id}/photos`, fileForm(file)),
    removePhoto: (photoId: string) => call<{ ok: true }>('DELETE', `/api/match-photos/${photoId}`),
    sports: (playerId: string) => call<PlayerSports>('GET', `/api/players/${playerId}/sports`),
  },
};

export type SelfInput = {
  phone: string; emergencyName: string; emergencyPhone: string; emergencyRelation: string | null; email: string | null; instagram: string | null;
  nickname: string | null; address: string | null; profession: string | null; healthProvider: string | null; healthProviderName: string | null;
  joinedYear: number | null; position: string | null;
};
export type MatchInput = { date: string; rival: string; presentationTime: string | null; kickoffTime: string | null; field: string | null; phrase: string | null };
export type SheetInput = { goalsFor: number | null; goalsAgainst: number | null; players: { playerId: string; goals: number; yellow: number; red: boolean; redGames: number | null }[] };

export const ERROR_TEXT: Record<string, string> = {
  rut_invalido: 'RUT inválido',
  telefono_invalido: 'Ingresa +56 9 y 8 dígitos',
  telefono_repetido: 'Tiene que ser distinto de tu teléfono',
  anio_invalido: 'Año no válido',
  sin_periodo_vigente: 'El jugador está dado de baja: no tiene un ingreso vigente',
  rut_duplicado: 'Ya existe un jugador con ese RUT',
  deuda_duplicada: 'Esa persona ya tiene una deuda registrada para ese año. Edítala desde sus pagos.',
  monto_menor_que_pagado: 'El monto no puede ser menor que lo ya pagado y condonado',
  credenciales: 'RUT o clave incorrectos',
  usuario_duplicado: 'Ya existe un usuario con ese RUT',
  bloqueado_temporal: 'Muchos intentos fallidos. Espera 15 minutos e intenta de nuevo.',
  bloqueado: 'Tu acceso quedó bloqueado. Pide un código nuevo al secretario o a Fran.',
  clave_facil: 'Esa clave es muy fácil de adivinar. Elige otra.',
  clave_actual: 'La clave actual no es correcta.',
  respuesta_cerrada: 'Ya no se puede cambiar la respuesta de este partido.',
  no_convocado: 'No estás en la lista de este partido.',
  clave_igual: 'La clave nueva es igual a la actual.',
  falta_clave: 'Primero crea tu clave',
  sin_permiso: 'No tienes permiso para esto',
  categoria_requerida: 'Elige al menos una categoría',
  rut_es_jugador: 'Ese RUT es de un jugador con acceso. Quítale el acceso desde su ficha primero.',
  ya_es_usuario: 'Ya entra a la app con otro perfil (staff)',
  jugador_de_baja: 'El jugador está dado de baja',
  usuario_inactivo: 'El usuario está desactivado',
  no_a_ti_mismo: 'No puedes desactivarte ni quitarte el perfil de super usuario',
  apoderado_requerido: 'Agrega al menos un apoderado',
  posicion_repetida: 'Una posición secundaria repite la principal',
  posicion_invalida: 'Posición desconocida',
  una_principal: 'Elige exactamente una categoría principal',
  motivo_requerido: 'Indica el motivo de salida',
  fecha_invalida: 'Fecha inválida',
  datos_invalidos: 'Revisa los datos ingresados',
  liga_no_disponible: 'No se pudo leer la página de la liga',
  tipo_no_permitido: 'Tipo de archivo no permitido',
  archivo_muy_grande: 'El archivo es demasiado grande',
  categoria_no_permitida: 'El jugador no cumple la edad de una de las categorías',
  cupo_lleno: 'La categoría ya tiene el máximo de inscritos',
  cupo_excepcion_lleno: 'No quedan cupos de excepción en la categoría',
  cupo_antiguedad_lleno: 'Ya se usó el cupo por antigüedad de la categoría',
  cuota_ya_pagada: 'Esa cuota ya está pagada',
  categoria_repetida: 'Ya existe una categoría con ese nombre',
  categoria_invalida: 'Elige una categoría',
  almacenamiento_no_configurado: 'Fotos y documentos aún no están activados',
  nombre_duplicado: 'Ese nombre ya existe',
  requerido: 'Campo obligatorio',
  dato_invalido: 'Dato inválido',
  no_autorizado: 'Tu sesión expiró, vuelve a entrar',
  mes_ya_pagado: 'Ese mes ya está pagado',
  mes_no_cobrable: 'Ese mes no corresponde cobrarlo',
  mes_sin_cobro: 'Ese mes está marcado sin cobro',
  deuda_pendiente: 'Tiene cuotas impagas de temporadas anteriores',
  temporada_invalida: 'Temporada no encontrada',
  sin_monto: 'La categoría no tiene monto de cuota configurado',
  monto_excede: 'El monto es mayor a lo que se debe',
  sin_meses_pendientes: 'No hay cuotas pendientes de pago',
  mes_con_abono: 'Ese mes tiene un abono: anula el pago antes de marcarlo sin cobro',
};
export const errorText = (code: string) => ERROR_TEXT[code] ?? 'Ocurrió un error, intenta de nuevo';
/** Como errorText, pero agrega el detalle que trae la respuesta (p. ej. el monto adeudado). */
export const failureText = (e: ApiFailure) =>
  e.code === 'monto_excede' && typeof e.data?.max === 'number'
    ? `El monto es mayor a lo que se debe (máximo $${e.data.max.toLocaleString('es-CL')}).`
    : e.code === 'deuda_pendiente' && typeof e.data?.amount === 'number'
    ? `Tiene cuotas impagas de temporadas anteriores ($${e.data.amount.toLocaleString('es-CL')}). Regístralas o márcalas sin cobro antes de inscribirlo.`
    : errorText(e.code);
