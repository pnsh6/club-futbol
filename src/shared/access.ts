/** Perfiles de usuario y qué puede usar cada uno (servidor y menú). */
export type Role = 'admin' | 'secretario' | 'directorio' | 'contador' | 'dt' | 'pf' | 'jugador';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Super usuario', secretario: 'Secretario', directorio: 'Directorio', contador: 'Contador',
  dt: 'DT', pf: 'Preparador físico', jugador: 'Jugador',
};
export const STAFF_ROLES: Role[] = ['secretario', 'directorio', 'contador', 'dt', 'pf'];
/** Perfiles que solo ven sus categorías. */
export const SCOPED_ROLES: Role[] = ['dt', 'pf', 'jugador'];
/** Perfiles que eligen categorías al crearlos (el resto ve todas). */
export const PICKS_CATEGORIES = (r: Role) => r === 'dt' || r === 'pf';
export const ROLE_HINT: Record<Exclude<Role, 'admin' | 'jugador'>, string> = {
  secretario: 'Plantel, fichas y partidos. No registra pagos.',
  directorio: 'Ve todo, no cambia nada.',
  contador: 'Finanzas completo. De los jugadores ve nombre, RUT, categoría y teléfono.',
  dt: 'Vista del entrenador de sus categorías. Planifica partidos. Nunca ve cuotas.',
  pf: 'Igual que el DT, pero solo mira.',
};

/** Claves de 4 números que se adivinan fácil: repetidas, escaleras o años. */
export function isEasyPin(pin: string): boolean {
  if (!/^\d{4}$/.test(pin)) return true;
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const d = pin.split('').map(Number);
  const step = d[1] - d[0];
  if ((step === 1 || step === -1) && d[2] - d[1] === step && d[3] - d[2] === step) return true;
  return /^(19|20)\d\d$/.test(pin);
}

type Rule = { m: 'GET' | 'W'; re: RegExp; roles: Role[] };
const ADMIN_SEC: Role[] = ['admin', 'secretario'];
const READ_ADMIN: Role[] = ['admin', 'secretario', 'directorio'];
const READ_PLAYERS: Role[] = ['admin', 'secretario', 'directorio', 'contador'];
const MONEY_READ: Role[] = ['admin', 'directorio', 'contador'];
const MONEY_WRITE: Role[] = ['admin', 'contador'];
const SPORT_READ: Role[] = ['admin', 'secretario', 'directorio', 'dt', 'pf'];
const EVERYONE: Role[] = ['admin', 'secretario', 'directorio', 'contador', 'dt', 'pf', 'jugador'];
const ID = '[^/]+';

const RULES: Rule[] = [
  // Catálogo
  { m: 'GET', re: /^\/(categories|positions|seasons)$/, roles: EVERYONE },
  { m: 'W', re: new RegExp(`^/(categories|positions|seasons)(/${ID})?(/current)?$`), roles: ADMIN_SEC },
  { m: 'GET', re: /^\/(categories\/usage|rosters)$/, roles: READ_ADMIN },
  // Jugadores
  { m: 'GET', re: new RegExp(`^/players(/${ID})?$`), roles: READ_PLAYERS },
  { m: 'W', re: new RegExp(`^/players(/${ID}(/(status|enrollments|photo|documents))?)?$`), roles: ADMIN_SEC },
  { m: 'W', re: new RegExp(`^/players/${ID}/(joined-on|proposal)$`), roles: ADMIN_SEC },
  { m: 'GET', re: /^\/proposals$/, roles: READ_ADMIN },
  { m: 'W', re: new RegExp(`^/documents/${ID}$`), roles: ADMIN_SEC },
  { m: 'W', re: /^\/import$/, roles: ADMIN_SEC },
  { m: 'GET', re: new RegExp(`^/players/${ID}/sports$`), roles: READ_ADMIN },
  // Cuotas
  { m: 'GET', re: new RegExp(`^/players/${ID}/fees$`), roles: READ_PLAYERS },
  { m: 'GET', re: /^\/fees\/(config|month)$/, roles: MONEY_READ },
  { m: 'W', re: /^\/fees\/config$/, roles: MONEY_WRITE },
  { m: 'W', re: new RegExp(`^/players/${ID}/(payments|fee-override|waivers)$`), roles: MONEY_WRITE },
  { m: 'W', re: new RegExp(`^/payments/${ID}$`), roles: MONEY_WRITE },
  // Deudas de temporadas anteriores (monto total por persona)
  { m: 'GET', re: /^\/(debts|fees\/how-to-pay)$/, roles: MONEY_READ },
  { m: 'W', re: new RegExp(`^/(debts(/${ID}(/(payments|waive))?)?|debt-payments/${ID}|fees/how-to-pay)$`), roles: MONEY_WRITE },
  // Caja
  { m: 'GET', re: /^\/caja\//, roles: MONEY_READ },
  { m: 'W', re: /^\/caja\//, roles: MONEY_WRITE },
  // Partidos
  { m: 'GET', re: /^\/matches(\/stats)?$/, roles: EVERYONE },
  { m: 'GET', re: new RegExp(`^/matches/${ID}$`), roles: SPORT_READ },
  { m: 'W', re: new RegExp(`^/matches(/${ID}(/(players/${ID}|sheet|photos|support))?)?$`), roles: ADMIN_SEC },
  { m: 'W', re: new RegExp(`^/match-photos/${ID}$`), roles: ADMIN_SEC },
  { m: 'GET', re: /^\/league$/, roles: EVERYONE },
  // El jugador responde si va a un partido de su categoría.
  { m: 'GET', re: /^\/matches\/apoyo$/, roles: ['jugador'] },
  { m: 'GET', re: new RegExp(`^/matches/${ID}/resumen$`), roles: ['jugador'] },
  { m: 'GET', re: new RegExp(`^/matches/${ID}/yo$`), roles: ['jugador'] },
  { m: 'W', re: new RegExp(`^/matches/${ID}/yo$`), roles: ['jugador'] },
  // Entrenador
  { m: 'GET', re: new RegExp(`^/(coach/squad|coach/players/${ID}|formations|matches/${ID}/plan)$`), roles: SPORT_READ },
  { m: 'W', re: new RegExp(`^/(matches/${ID}/plan|formations(/${ID})?)$`), roles: ['admin', 'dt'] },
  // Archivos según carpeta
  { m: 'GET', re: /^\/files\/photos\//, roles: EVERYONE },
  { m: 'GET', re: /^\/files\/planillas\//, roles: SPORT_READ },
  { m: 'GET', re: /^\/files\/documents\//, roles: READ_ADMIN },
  { m: 'GET', re: /^\/files\/caja\//, roles: MONEY_READ },
  // Propio
  { m: 'GET', re: /^\/me$/, roles: EVERYONE },
];

/** ¿Puede este perfil usar la ruta? `path` sin el prefijo /api. El super usuario puede todo. */
export function canUse(role: Role, method: string, path: string): boolean {
  if (role === 'admin') return true;
  const m = method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD' ? 'GET' : 'W';
  return RULES.some((r) => r.m === m && r.re.test(path) && r.roles.includes(role));
}

/** Página de inicio de cada perfil. */
export function homeFor(role: Role): string {
  if (role === 'dt' || role === 'pf') return '/deportivo/entrenador';
  if (role === 'jugador') return '/club';
  return '/';
}

export type Area = 'Plantel' | 'Finanzas' | 'Deportivo';
/** Áreas del menú superior por perfil (DT, PF y jugador no tienen menú de áreas). */
export function areasFor(role: Role): Area[] {
  switch (role) {
    case 'admin': case 'directorio': return ['Plantel', 'Finanzas', 'Deportivo'];
    case 'secretario': return ['Plantel', 'Deportivo'];
    case 'contador': return ['Finanzas'];
    default: return [];
  }
}

export type Me = { id: string; name: string; role: Role; categoryIds: string[] | null; playerId: string | null };
