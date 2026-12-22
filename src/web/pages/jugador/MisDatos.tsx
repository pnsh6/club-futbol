import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { todayInChile } from '../../../shared/dates';
import { normalizeInstagram } from '../../../shared/instagram';
import { formatPhone, formatPhoneInput, normalizePhone } from '../../../shared/phone';
import type { PlayerDetail, Position } from '../../../shared/types';
import { ApiFailure, api, failureText } from '../../api';
import { useLogout, useMe } from '../../auth';
import { CLUB } from '../../club';
import { Cargando, Ocupado } from '../../components/Cargando';
import { CameraIcon, InstagramIcon } from '../../components/Icons';
import { HEALTH_LABEL } from '../../labels';
import { shrinkPhoto } from '../../lib/photo';
import { useToast } from '../../toast';
import { useAsync } from '../../useAsync';

/** Le falta lo mínimo: su teléfono o a quién avisar en una emergencia. */
export const needsData = (d: PlayerDetail) => !d.player.phone || !d.player.emergencyName || !d.player.emergencyPhone;

const orNull = (s: string) => (s.trim() ? s.trim() : null);

/** Datos que el jugador edita de su propia ficha. Nombre, RUT, nacimiento y categoría los cambia el club. */
export function SelfForm({ detail, positions, submitLabel, onDone, cancel }: {
  detail: PlayerDetail; positions: Position[]; submitLabel: string; onDone: () => void; cancel?: ReactNode;
}) {
  const p = detail.player;
  const toast = useToast();
  const year = Number(todayInChile().slice(0, 4));
  const [f, setF] = useState({
    phone: p.phone ? formatPhone(p.phone) : '', emergencyName: p.emergencyName ?? '', emergencyPhone: p.emergencyPhone ? formatPhone(p.emergencyPhone) : '',
    emergencyRelation: p.emergencyRelation ?? '', email: p.email ?? '', instagram: p.instagram ?? '', nickname: p.nickname ?? '', address: p.address ?? '',
    profession: p.profession ?? '', healthProvider: p.healthProvider ?? '', healthProviderName: p.healthProviderName ?? '',
    joinedYear: detail.proposal?.joinedYear ? String(detail.proposal.joinedYear) : '', position: detail.proposal?.position ?? '',
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => { try { return photo ? URL.createObjectURL(photo) : p.photoUrl; } catch { return p.photoUrl; } }, [photo, p.photoUrl]);
  // Al corregir un campo se borra su error.
  const put = (k: keyof typeof f, v: string) => { setF((x) => ({ ...x, [k]: v })); setErrors(({ [k]: _k, general: _g, ...rest }) => rest); };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => put(k, e.target.value);
  const setPhone = (k: 'phone' | 'emergencyPhone') => (e: { target: { value: string } }) => put(k, formatPhoneInput(e.target.value));
  const err = (k: string) => (errors[k] ? <span className="field-error" role="alert">{errors[k]}</span> : null);
  const asksYear = !!detail.joinedEstimated;
  const asksPosition = !p.primaryPosition;

  function validate() {
    const e: Record<string, string> = {};
    const phone = normalizePhone(f.phone), other = normalizePhone(f.emergencyPhone);
    if (!phone) e.phone = 'Ingresa +56 9 y 8 dígitos';
    if (!f.emergencyName.trim()) e.emergencyName = 'Campo obligatorio';
    if (!other) e.emergencyPhone = 'Ingresa +56 9 y 8 dígitos';
    else if (other === phone) e.emergencyPhone = 'Tiene que ser distinto de tu teléfono';
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Correo no válido';
    if (f.instagram.trim() && !normalizeInstagram(f.instagram)) e.instagram = 'Usuario de Instagram no válido';
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.players.saveSelf(p.id, {
        phone: normalizePhone(f.phone)!, emergencyName: f.emergencyName.trim(), emergencyPhone: normalizePhone(f.emergencyPhone)!, emergencyRelation: orNull(f.emergencyRelation),
        email: orNull(f.email), instagram: orNull(f.instagram), nickname: orNull(f.nickname), address: orNull(f.address), profession: orNull(f.profession),
        healthProvider: orNull(f.healthProvider), healthProviderName: orNull(f.healthProviderName),
        joinedYear: asksYear && f.joinedYear ? Number(f.joinedYear) : null, position: asksPosition ? orNull(f.position) : null,
      });
      // Los datos ya quedaron: si la foto falla, se avisa y se puede subir después.
      let photoOk = true;
      if (photo) await shrinkPhoto(photo).then((x) => api.players.uploadSelfPhoto(p.id, x)).catch(() => { photoOk = false; });
      toast(photoOk ? 'Datos guardados' : 'Tus datos se guardaron, pero la foto no se pudo subir', photoOk ? undefined : { tone: 'bad' });
      onDone();
    } catch (x) {
      setErrors(x instanceof ApiFailure ? { [x.field ?? 'general']: failureText(x), general: failureText(x) } : { general: 'No se pudo guardar. Revisa la señal e intenta de nuevo.' });
      setBusy(false);
    }
  }

  const firstYear = Math.max(Number(p.birthDate.slice(0, 4)) + 1, 1950);
  return (
    <form className="self-form" onSubmit={submit} noValidate>
      <section className="panel">
        <h2>Contacto</h2>
        <div className="avatar-row">
          <label className="avatar-picker">
            {preview ? <img src={preview} alt="" /> : <CameraIcon />}
            <span className="sr-only">Foto</span>
            <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
          <span className="muted small">{photo ? 'Foto lista para guardar' : preview ? 'Toca para cambiar tu foto' : 'Toca para agregar tu foto (opcional)'}</span>
        </div>
        <label>Teléfono *<input type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={setPhone('phone')} placeholder="+56 9 12345678" />{err('phone')}</label>
        <label>Correo<input type="email" autoComplete="email" value={f.email} onChange={set('email')} />{err('email')}</label>
        <label>Instagram<span className="input-icon"><InstagramIcon /><input value={f.instagram} onChange={set('instagram')} placeholder="usuario" autoCapitalize="none" autoCorrect="off" /></span>{err('instagram')}</label>
      </section>

      <section className="panel">
        <h2>En una emergencia</h2>
        <p className="muted small">A quién avisamos si te pasa algo en la cancha.</p>
        <label>Nombre *<input value={f.emergencyName} onChange={set('emergencyName')} />{err('emergencyName')}</label>
        <label>Teléfono de esa persona *<input type="tel" inputMode="tel" value={f.emergencyPhone} onChange={setPhone('emergencyPhone')} placeholder="+56 9 12345678" />{err('emergencyPhone')}</label>
        <label>Parentesco<input value={f.emergencyRelation} onChange={set('emergencyRelation')} placeholder="Ej: pareja, hermano" /></label>
        <label>Previsión de salud
          <select value={f.healthProvider} onChange={set('healthProvider')}>
            <option value="">Sin indicar</option>
            {Object.entries(HEALTH_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {f.healthProvider && f.healthProvider !== 'fonasa' && <label>¿Cuál?<input value={f.healthProviderName} onChange={set('healthProviderName')} /></label>}
      </section>

      {(asksYear || asksPosition) && (
        <section className="panel">
          <h2>En el club</h2>
          <p className="muted small">El club lo revisa antes de dejarlo en tu ficha.</p>
          {asksYear && (
            <label>¿Desde qué año estás en el club?
              <select value={f.joinedYear} onChange={set('joinedYear')}>
                <option value="">Elige un año</option>
                {Array.from({ length: year - firstYear + 1 }, (_, i) => year - i).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              {err('joinedYear')}
            </label>
          )}
          {asksPosition && (
            <label>¿En qué posición juegas?
              <select value={f.position} onChange={set('position')}>
                <option value="">Elige una posición</option>
                {positions.filter((x) => x.active !== false).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
              </select>
              {err('position')}
            </label>
          )}
        </section>
      )}

      <section className="panel">
        <h2>Más datos</h2>
        <label>Apodo<input value={f.nickname} onChange={set('nickname')} maxLength={40} placeholder="Como te conocen en el equipo" /></label>
        <label>Dirección<input autoComplete="street-address" value={f.address} onChange={set('address')} /></label>
        <label>Profesión u oficio<input value={f.profession} onChange={set('profession')} /></label>
      </section>

      {Object.keys(errors).length > 0 && <p className="error" role="alert">{errors.general ?? 'Revisa los campos marcados.'}</p>}
      <div className="actions">
        {cancel}
        <button className="btn primary" disabled={busy}><Ocupado si={busy} texto="Guardando…">{submitLabel}</Ocupado></button>
      </div>
    </form>
  );
}

const loadMine = (id: string) => Promise.all([api.players.get(id), api.positions.list()]);

/** Mi perfil › Editar mis datos. */
export default function MisDatos() {
  const id = useMe().playerId ?? '';
  const nav = useNavigate();
  const res = useAsync(() => loadMine(id), [id]);
  if (res.error) return <p className="error">No se pudieron cargar tus datos.</p>;
  if (!res.data) return <Cargando />;
  const back = () => nav('/mi-perfil');
  return (
    <section>
      <header className="page-head"><h1>Mis datos</h1></header>
      <SelfForm detail={res.data[0]} positions={res.data[1].items} submitLabel="Guardar" onDone={back} cancel={<button type="button" className="btn" onClick={back}>Cancelar</button>} />
    </section>
  );
}

/** Antes de entrar, el jugador completa lo mínimo si le falta. Si no se puede revisar, no le corta el paso. */
export function CompletarDatos({ children }: { children: ReactNode }) {
  const me = useMe();
  const logout = useLogout();
  const id = me.role === 'jugador' ? me.playerId : null;
  const res = useAsync(() => (id ? loadMine(id) : Promise.resolve(null)), [id]);
  const [done, setDone] = useState(false);
  if (!id || done || res.error) return <>{children}</>;
  if (!res.data) return <main><Cargando /></main>;
  const [detail, positions] = res.data;
  if (!needsData(detail)) return <>{children}</>;
  return (
    <main className="completar">
      <img className="login-logo" src={CLUB.logo} alt={`Escudo de ${CLUB.name}`} />
      <h1>Hola, {detail.player.firstNames.split(' ')[0]}</h1>
      <p className="muted">Completa tus datos para entrar. Los marcados con * son obligatorios y puedes cambiarlos cuando quieras.</p>
      <SelfForm detail={detail} positions={positions.items} submitLabel="Guardar y entrar" onDone={() => setDone(true)} />
      <p className="muted small">Nombre, RUT y fecha de nacimiento los cambia el club. <button type="button" className="link" onClick={logout}>Salir</button></p>
    </main>
  );
}
