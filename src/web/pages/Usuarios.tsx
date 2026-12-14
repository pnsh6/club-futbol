import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PICKS_CATEGORIES, ROLE_HINT, ROLE_LABEL, type Role } from '../../shared/access';
import { formatPhone, formatPhoneInput, normalizePhone } from '../../shared/phone';
import { whatsappUrl } from '../../shared/reminder';
import { formatRut } from '../../shared/rut';
import { api, ApiFailure, errorText, type AccessCode, type UserView } from '../api';
import { CLUB } from '../club';
import { useAsync } from '../useAsync';
import { Ocupado } from '../components/Cargando';
import { EsqueletoLista, EsqueletoPagina } from '../components/Esqueleto';

type StaffRole = Exclude<Role, 'jugador'>;
const ORDER: StaffRole[] = ['admin', 'secretario', 'directorio', 'contador', 'dt', 'pf'];
const GROUP: Record<StaffRole, string> = { admin: 'Super usuario', secretario: 'Secretario', directorio: 'Directorio', contador: 'Contador', dt: 'Cuerpo técnico', pf: 'Cuerpo técnico' };

/** Mensaje de WhatsApp con el código para el primer ingreso. */
export function inviteText(name: string, code: string): string {
  const first = name.trim().split(/\s+/)[0];
  return `Hola ${first}, este es tu código para entrar a la app del ${CLUB.name}: *${code}*\n\n`
    + `Entra en ${window.location.origin}, escribe tu RUT y el código, y crea tu clave de 4 números. El código vence en 7 días.`;
}

/** Código recién creado, con el botón para enviarlo por WhatsApp. */
export function CodeCard({ c, onClose }: { c: AccessCode; onClose?: () => void }) {
  const text = inviteText(c.name, c.code);
  const href = c.phone ? whatsappUrl(c.phone, text) : `https://wa.me/?text=${encodeURIComponent(text)}`;
  return (
    <section className="panel code-card" aria-label="Código de acceso">
      <p className="muted small" style={{ margin: 0 }}>Código para {c.name}</p>
      <p className="code-big">{c.code.replace(/(\d{3})(\d{3})/, '$1 $2')}</p>
      <p className="small muted" style={{ margin: 0 }}>Sirve una vez y vence en 7 días.{c.phone ? '' : ' No tiene teléfono: elige el contacto en WhatsApp.'}</p>
      <div className="actions">
        <a className="btn" href={href} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
        {onClose && <button className="btn" onClick={onClose}>Listo</button>}
      </div>
    </section>
  );
}

const initials = (n: string) => n.trim()[0]?.toUpperCase() ?? '?';
const when = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? 'hoy' : `el ${d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })}`;
};

function subtitle(u: UserView): string {
  if (!u.active) return `${ROLE_LABEL[u.role]} · sin acceso`;
  const base = u.role === 'dt' ? 'DT · ' : u.role === 'pf' ? 'PF · ' : '';
  if (!u.hasPin) return `${base}${u.invitePending ? 'aún no entra' : 'sin código'}`;
  return `${base}${u.lastLoginAt ? `entró ${when(u.lastLoginAt)}` : formatRut(u.rut)}`;
}

export default function Usuarios() {
  const res = useAsync(() => Promise.all([api.users.list(), api.categories.list()]), []);
  if (res.loading) return <EsqueletoLista />;
  if (res.error || !res.data) return <p className="error">No se pudieron cargar los usuarios.</p>;
  const [{ items, players }, cats] = res.data;
  const catName = (id: string) => cats.items.find((c) => c.id === id)?.name ?? id;
  const groups = [...new Set(ORDER.map((r) => GROUP[r]))];
  const row = (u: UserView) => (
    <Link key={u.id} to={`/usuarios/${u.id}`} className="urow">
      <span className={`uini${u.role === 'admin' ? ' main' : ''}`}>{initials(u.name)}</span>
      <span className="ubody"><strong>{u.name}</strong><span className="small">{subtitle(u)}</span></span>
      {!u.active ? <span className="chip off">Desactivado</span>
        : PICKS_CATEGORIES(u.role) ? <span className="chip adicional">{u.categoryIds.map(catName).join(', ')}</span>
        : <span className="chip">Todas</span>}
      <span className="chev" aria-hidden="true">›</span>
    </Link>
  );
  return (
    <>
      <div className="page-head">
        <p className="muted small" style={{ margin: 0 }}>Cada persona entra con su RUT y su clave de 4 números.</p>
        <Link className="btn" to="/usuarios/nuevo">+ Nuevo usuario</Link>
      </div>
      <div className="panel ulist">
        {groups.map((g) => {
          const list = items.filter((u) => GROUP[u.role as StaffRole] === g);
          const block = (
            <div key={g}>
              <div className="ugroup">{g}</div>
              {list.length ? list.map(row) : <p className="urow muted small">Nadie todavía</p>}
            </div>
          );
          if (g !== 'Contador') return block;
          return [block, (
            <div key="jugadores">
              <div className="ugroup">Jugadores</div>
              <Link to="/usuarios/jugadores" className="urow">
                <span className="uini main">⚽</span>
                <span className="ubody"><strong>{players.withAccess} de {players.total} con acceso</strong><span className="small">Se da desde la ficha o a todos de una vez</span></span>
                <span className="chev" aria-hidden="true">›</span>
              </Link>
            </div>
          )];
        })}
      </div>
    </>
  );
}

export function UsuarioForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const res = useAsync(() => Promise.all([id ? api.users.list() : Promise.resolve(null), api.categories.list()]), [id]);
  if (res.loading) return <EsqueletoPagina />;
  if (res.error || !res.data) return <p className="error">No se pudo cargar.</p>;
  const [list, cats] = res.data;
  const user = id ? list?.items.find((u) => u.id === id) : undefined;
  if (id && !user) return <p className="error">Usuario no encontrado.</p>;
  return <UserEditor key={id ?? 'nuevo'} user={user} categories={cats.items.filter((c) => c.active)} onDone={() => nav('/usuarios')} />;
}

function UserEditor({ user, categories, onDone }: { user?: UserView; categories: { id: string; name: string }[]; onDone: () => void }) {
  const [name, setName] = useState(user?.name ?? '');
  const [rut, setRut] = useState(user ? formatRut(user.rut) : '');
  const [phone, setPhone] = useState(user?.phone ? formatPhone(user.phone) : '');
  const [role, setRole] = useState<StaffRole>((user?.role as StaffRole) ?? 'secretario');
  const [catIds, setCatIds] = useState<string[]>(user?.categoryIds ?? []);
  const [active, setActive] = useState(user?.active ?? true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<AccessCode | null>(null);
  const isSelf = user?.role === 'admin';

  const toggleCat = (c: string) => setCatIds((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  async function run(fn: () => Promise<void>) {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(errorText(e instanceof ApiFailure ? e.code : 'error')); } finally { setBusy(false); }
  }
  const body = () => ({ name, phone: phone ? normalizePhone(phone) : null, role, categoryIds: PICKS_CATEGORIES(role) ? catIds : [] });
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (user) { await api.users.update(user.id, { ...body(), active }); onDone(); }
      else setCode(await api.users.create({ ...body(), rut }));
    });
  };

  if (code) return <CodeCard c={code} onClose={onDone} />;
  const roles: StaffRole[] = isSelf ? ['admin'] : ['secretario', 'directorio', 'contador', 'dt', 'pf'];
  return (
    <form onSubmit={save}>
      <div className="panel">
        <label>Nombre<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label>RUT (con esto entra)<input value={rut} onChange={(e) => setRut(e.target.value)} disabled={Boolean(user)} required placeholder="12.345.678-9" /></label>
        <label>Teléfono<input value={phone} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} inputMode="tel" placeholder="+56 9 1234 5678" /></label>
        {!user && <p className="small muted" style={{ margin: 0 }}>Al guardar, la app crea su código de 6 números para el primer ingreso.</p>}
      </div>
      <div className="sec-label">Perfil</div>
      <div className="panel prof" role="radiogroup" aria-label="Perfil">
        {roles.map((r) => (
          <label key={r} className={`popt${role === r ? ' on' : ''}`}>
            <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} />
            <span><b>{ROLE_LABEL[r]}</b><span>{r === 'admin' ? 'Todo, más Usuarios y la configuración de la liga.' : ROLE_HINT[r as keyof typeof ROLE_HINT]}</span></span>
          </label>
        ))}
      </div>
      {PICKS_CATEGORIES(role) && (
        <>
          <div className="sec-label">Categorías que ve</div>
          <div className="panel picks">
            {categories.map((c) => (
              <button type="button" key={c.id} className={`pick${catIds.includes(c.id) ? ' on' : ''}`} aria-pressed={catIds.includes(c.id)} onClick={() => toggleCat(c.id)}>{c.name}</button>
            ))}
          </div>
        </>
      )}
      {user && !isSelf && (
        <div className="panel">
          <label className="check-row"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Puede entrar a la app</label>
          {user.active && <button type="button" className="btn" disabled={busy} onClick={() => run(async () => setCode(await api.users.newCode(user.id)))}>Enviar código nuevo</button>}
          <p className="small muted" style={{ margin: 0 }}>Un código nuevo borra su clave: sirve si la olvidó o quedó bloqueado.</p>
        </div>
      )}
      {user && isSelf && (
        <div className="panel">
          <button type="button" className="btn" disabled={busy} onClick={() => run(async () => setCode(await api.users.newCode(user.id)))}>Cambiar mi clave (código nuevo)</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions" style={{ justifyContent: 'flex-end' }}>
        <Link className="btn" to="/usuarios">Cancelar</Link>
        <button className="btn" disabled={busy || !name || (!user && !rut) || (PICKS_CATEGORIES(role) && !catIds.length)}>{user ? 'Guardar' : 'Guardar y crear código'}</button>
      </div>
    </form>
  );
}

/** Dar acceso a todos los jugadores que aún no lo tienen; luego se envía cada WhatsApp. */
export function AccesoJugadores() {
  const res = useAsync(() => api.users.list(), []);
  const [codes, setCodes] = useState<(AccessCode & { playerId: string })[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const p = res.data?.players;
  async function grant() {
    setBusy(true); setError('');
    try { setCodes((await api.users.grantAll()).items); res.reload(); } catch (e) { setError(errorText(e instanceof ApiFailure ? e.code : 'error')); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="panel">
        <h2 style={{ margin: 0 }}>Acceso de jugadores</h2>
        {p && <p style={{ margin: 0 }}><b>{p.withAccess} de {p.total}</b> jugadores activos tienen acceso.</p>}
        <p className="small muted" style={{ margin: 0 }}>Cada jugador ve las estadísticas de su categoría y su propio perfil. También puedes dar acceso uno por uno desde su ficha.</p>
        {!codes && p && p.withAccess < p.total && <button className="btn" disabled={busy} onClick={grant}><Ocupado si={busy} texto="Dando acceso…">Dar acceso a los {p.total - p.withAccess} que faltan</Ocupado></button>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      {codes && (
        <div className="panel ulist">
          <div className="ugroup">Códigos creados · envía cada uno</div>
          {codes.length === 0 && <p className="urow muted">No quedaban jugadores sin acceso.</p>}
          {codes.map((c) => (
            <div key={c.playerId} className="urow">
              <span className="ubody"><strong>{c.name}</strong><span className="small">Código {c.code}{c.phone ? '' : ' · sin teléfono'}</span></span>
              <a className={`btn${sent.has(c.playerId) ? ' done' : ''}`} target="_blank" rel="noreferrer"
                href={c.phone ? whatsappUrl(c.phone, inviteText(c.name, c.code)) : `https://wa.me/?text=${encodeURIComponent(inviteText(c.name, c.code))}`}
                onClick={() => setSent((s) => new Set(s).add(c.playerId))}>{sent.has(c.playerId) ? 'Enviado ✓' : 'WhatsApp'}</a>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
