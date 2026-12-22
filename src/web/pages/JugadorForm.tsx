import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { isMinor, seniorityMonths, todayInChile } from '../../shared/dates';
import { marksFrom, marksTo, type PositionMarks } from '../../shared/positions';
import { formatPhone, formatPhoneInput, normalizePhone } from '../../shared/phone';
import { formatRut, formatRutInput, normalizeRut } from '../../shared/rut';
import type { Category, ClubPeriod, PlayerDetail, Position, Season } from '../../shared/types';
import { ApiFailure, api, errorText, failureText } from '../api';
import { EnrollmentsEditor, categoryState, toEnrollmentItems, type CategoryUsage, type EnrollmentDraft } from '../components/EnrollmentsEditor';
import { seasonYear } from '../../shared/eligibility';
import { CameraIcon, InstagramIcon } from '../components/Icons';
import { normalizeInstagram } from '../../shared/instagram';
import { GuardiansEditor, type GuardianDraft } from '../components/GuardiansEditor';
import { PitchSelector } from '../components/PitchSelector';
import { FOOT_LABEL, HEALTH_LABEL } from '../labels';
import { useToast } from '../toast';
import { Ocupado } from '../components/Cargando';
import { EsqueletoPagina } from '../components/Esqueleto';

type Form = Record<string, string> & { hasInsurance: string; consentHealth: string; consentImage: string };

const TEXT_FIELDS = [
  'rut', 'firstNames', 'lastNames', 'birthDate', 'joinedOn', 'nationality', 'phone', 'email', 'instagram', 'profession', 'nickname', 'address', 'leagueRegistrationNo',
  'dominantFoot', 'heightCm', 'weightKg', 'healthProvider', 'healthProviderName', 'bloodType', 'insuranceCompany', 'insurancePolicy',
  'insuranceCoverage', 'insuranceValidUntil', 'allergies', 'emergencyName', 'emergencyPhone', 'emergencyRelation', 'consentDate', 'consentSignedBy',
] as const;

const emptyForm = (): Form => ({ ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, ''])), hasInsurance: '', consentHealth: '', consentImage: '' }) as Form;

function fromDetail(d: PlayerDetail): Form {
  const p = d.player as any;
  const f = emptyForm();
  for (const k of TEXT_FIELDS) f[k] = p[k] === null || p[k] === undefined ? '' : String(p[k]);
  f.rut = formatRut(p.rut);
  f.phone = p.phone ? formatPhone(p.phone) : '';
  f.emergencyPhone = p.emergencyPhone ? formatPhone(p.emergencyPhone) : '';
  f.hasInsurance = p.hasInsurance ? '1' : '';
  f.consentHealth = p.consentHealth ? '1' : '';
  f.consentImage = p.consentImage ? '1' : '';
  return f;
}

const orNull = (s: string) => (s.trim() ? s.trim() : null);
const numOrNull = (s: string) => (s.trim() ? Number(s) : null);

export default function JugadorForm() {
  const toast = useToast();
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const today = todayInChile();
  const [form, setForm] = useState<Form>(emptyForm);
  const [marks, setMarks] = useState<PositionMarks>([]);
  const [guardians, setGuardians] = useState<GuardianDraft[]>([]);
  const [enrollment, setEnrollment] = useState<EnrollmentDraft>({ principal: '', additional: [], shirts: {} });
  const [photo, setPhoto] = useState<File | null>(null);
  const [catalog, setCatalog] = useState<{ positions: Position[]; categories: Category[]; seasons: Season[] } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [usage, setUsage] = useState<CategoryUsage>({});
  const [periods, setPeriods] = useState<ClubPeriod[]>([]);
  const [joinedEstimated, setJoinedEstimated] = useState(false);

  useEffect(() => {
    Promise.all([api.positions.list(), api.categories.list(), api.seasons.list(), editing ? api.players.get(id!) : Promise.resolve(null)]).then(
      ([p, c, s, d]) => {
        setCatalog({ positions: p.items, categories: c.items, seasons: s.items });
        const cur = s.items.find((x) => x.isCurrent);
        if (cur) api.categories.usage(cur.id, editing ? id! : undefined).then((u) => setUsage(u.items)).catch(() => setUsage({}));
        if (d) {
          const open = d.periods.find((x) => !x.leftOn);
          setForm({ ...fromDetail(d), joinedOn: d.joinedEstimated ? '' : open?.joinedOn ?? '' });
          setPeriods(d.periods);
          setJoinedEstimated(!!d.joinedEstimated);
          setMarks(marksFrom(d.player.primaryPosition, d.player.secondaryPositions));
          setGuardians(d.guardians.map((g) => ({ name: g.name, rut: g.rut ?? '', phone: formatPhone(g.phone), email: g.email ?? '', relation: g.relation, isPrimary: g.isPrimary })));
          const cur = d.enrollments.current;
          setEnrollment({
            principal: cur.find((e) => e.role === 'principal')?.categoryId ?? '',
            additional: cur.filter((e) => e.role === 'adicional').map((e) => e.categoryId),
            shirts: Object.fromEntries(cur.filter((e) => e.shirtNumber !== null).map((e) => [e.categoryId, String(e.shirtNumber)])),
          });
        }
      },
    );
  }, [id, editing]);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
  };
  const setPhone = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: formatPhoneInput(e.target.value) }));
  const openPeriod = periods.find((x) => !x.leftOn);
  const yearsInClub = Math.floor(seniorityMonths(editing
    ? periods.map((x) => (x === openPeriod && form.joinedOn ? { ...x, joinedOn: form.joinedOn } : x))
    : form.joinedOn ? [{ joinedOn: form.joinedOn, leftOn: null }] : [], today) / 12);
  const season = seasonYear(catalog?.seasons.find((s) => s.isCurrent)?.name);
  const minor = !!form.birthDate && isMinor(form.birthDate, today);
  // Consentimiento: firmante y fecha se prellenan con lo ingresado (jugador o apoderado principal) y el día en curso.
  const [touched, setTouched] = useState<{ signedBy?: boolean; consentDate?: boolean }>({});
  const autoSigner = minor
    ? (guardians.find((g) => g.isPrimary) ?? guardians[0])?.name.trim() ?? ''
    : `${form.firstNames.trim()} ${form.lastNames.trim()}`.trim();
  const signedBy = touched.signedBy || form.consentSignedBy ? form.consentSignedBy : autoSigner;
  const consentDate = touched.consentDate || form.consentDate ? form.consentDate : today;
  const has = (...keys: string[]) => keys.some((k) => !!form[k]);
  const photoPreview = useMemo(() => { try { return photo ? URL.createObjectURL(photo) : null; } catch { return null; } }, [photo]);
  const err = (k: string) => (errors[k] ? <span className="field-error">{errors[k]}</span> : null);

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!normalizeRut(form.rut)) e.rut = form.rut ? 'RUT inválido' : 'Campo obligatorio';
    if (!form.firstNames.trim()) e.firstNames = 'Campo obligatorio';
    if (!form.lastNames.trim()) e.lastNames = 'Campo obligatorio';
    if (form.instagram.trim() && !normalizeInstagram(form.instagram)) e.instagram = 'Usuario de Instagram no válido';
    if (!form.birthDate) e.birthDate = 'Campo obligatorio';
    if (!editing && !form.joinedOn) e.joinedOn = 'Campo obligatorio';
    if (minor && guardians.length === 0) e.guardians = 'Agrega al menos un apoderado';
    const badPhone = (v: string) => !!v.trim() && !normalizePhone(v);
    if (badPhone(form.phone)) e.phone = 'Ingresa +56 9 y 8 dígitos';
    if (badPhone(form.emergencyPhone)) e.emergencyPhone = 'Ingresa +56 9 y 8 dígitos';
    if (minor && guardians.some((g) => badPhone(g.phone))) e.guardians = 'El teléfono del apoderado debe ser +56 9 y 8 dígitos';
    if (minor && guardians.some((g) => !g.name.trim() || !g.phone.trim() || !g.relation.trim())) e.guardians = 'Completa nombre, parentesco y teléfono de cada apoderado';
    const chosen = [enrollment.principal, ...enrollment.additional].filter(Boolean);
    const blocked = chosen
      .map((cid) => catalog?.categories.find((c) => c.id === cid))
      .filter((c): c is Category => !!c && !categoryState(c, form.birthDate, season, yearsInClub, usage).enabled);
    if (blocked.length) e.categories = `${blocked.map((c) => c.name).join(', ')}: no cumple las reglas de la categoría`;
    if (Object.values(enrollment.shirts).some((v) => v !== '' && !/^\d{1,3}$/.test(v))) e.shirts = 'El N° de camiseta debe ser un número entero entre 0 y 999';
    if (photo && photo.size > 5 * 1024 * 1024) e.photo = 'La foto no puede superar 5 MB';
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    const { primaryPosition, secondaryPositions } = marksTo(marks);
    const body = {
      rut: form.rut,
      firstNames: form.firstNames.trim(),
      lastNames: form.lastNames.trim(),
      birthDate: form.birthDate,
      ...(editing ? {} : { joinedOn: form.joinedOn }),
      nationality: orNull(form.nationality), phone: normalizePhone(form.phone), email: orNull(form.email), instagram: orNull(form.instagram), profession: orNull(form.profession), nickname: orNull(form.nickname), address: orNull(form.address),
      leagueRegistrationNo: orNull(form.leagueRegistrationNo), primaryPosition, secondaryPositions,
      dominantFoot: orNull(form.dominantFoot), heightCm: numOrNull(form.heightCm), weightKg: numOrNull(form.weightKg),
      healthProvider: orNull(form.healthProvider), healthProviderName: orNull(form.healthProviderName), bloodType: null,
      hasInsurance: !!form.hasInsurance, insuranceCompany: null, insurancePolicy: null, insuranceCoverage: null, insuranceValidUntil: null,
      allergies: null, emergencyName: orNull(form.emergencyName), emergencyPhone: normalizePhone(form.emergencyPhone),
      emergencyRelation: orNull(form.emergencyRelation), consentHealth: false, consentImage: !!form.consentImage,
      consentDate: form.consentImage ? orNull(consentDate) : null, consentSignedBy: form.consentImage ? orNull(signedBy) : null,
      guardians: guardians.map((g) => ({ name: g.name, rut: orNull(g.rut), phone: normalizePhone(g.phone) ?? g.phone, email: orNull(g.email), relation: g.relation, isPrimary: g.isPrimary })),
    };
    setSaving(true);
    let createdId: string | null = null;
    let stage: 'datos' | 'categorias' | 'foto' = 'datos';
    try {
      const playerId = editing ? id! : (createdId = (await api.players.create(body)).id);
      if (editing) await api.players.update(playerId, body);
      const season = catalog?.seasons.find((s) => s.isCurrent);
      if (editing && form.joinedOn && openPeriod && (joinedEstimated || form.joinedOn !== openPeriod.joinedOn)) await api.players.setJoinedOn(playerId, form.joinedOn);
      stage = 'categorias';
      if (season) await api.players.setEnrollments(playerId, { seasonId: season.id, items: toEnrollmentItems(enrollment) });
      stage = 'foto';
      if (photo) await api.players.uploadPhoto(playerId, photo);
      toast(editing ? 'Cambios guardados' : 'Jugador agregado');
      navigate(`/jugadores/${playerId}`);
    } catch (x) {
      if (createdId) {
        // El jugador ya quedó creado: seguir en modo edición para no duplicarlo.
        navigate(`/jugadores/${createdId}/editar`, { replace: true, state: { notice: stage === 'foto'
          ? `El jugador se creó con sus categorías, pero no se pudo subir la foto${x instanceof ApiFailure && x.code === 'almacenamiento_no_configurado' ? ' (falta activar el almacenamiento de archivos)' : ''}.`
          : 'El jugador se creó, pero no se guardaron sus categorías. Revísalas y guarda de nuevo.' } });
        return;
      }
      if (x instanceof ApiFailure) setErrors({ [x.field ?? 'general']: failureText(x), general: failureText(x) });
      else setErrors({ general: 'Ocurrió un error, intenta de nuevo' });
    } finally {
      setSaving(false);
    }
  }

  if (!catalog) return <EsqueletoPagina paneles={3} />;
  const current = catalog.seasons.find((s) => s.isCurrent);

  return (
    <form onSubmit={submit} noValidate>
      <header className="page-head"><h1>{editing ? 'Editar jugador' : 'Nuevo jugador'}</h1></header>
      {notice && <p className="error" role="status">{notice}</p>}

      <details className="form-section" open>
        <summary><h2>Identidad</h2></summary>
        <div className="fields">
          <div className="full avatar-row">
            <label className="avatar-picker" title="Cambiar foto">
              {photoPreview ? <img src={photoPreview} alt="" /> : <CameraIcon />}
              <span className="sr-only">Foto</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </label>
            <span className="muted small">{photo ? photo.name : 'Toca para agregar foto (opcional)'}</span>
            {err('photo')}
          </div>
          <label>RUT *<input value={form.rut} onChange={(e) => setForm((f) => ({ ...f, rut: formatRutInput(e.target.value) }))} inputMode="text" autoCapitalize="characters" onBlur={() => setErrors((e) => ({ ...e, rut: form.rut && !normalizeRut(form.rut) ? 'RUT inválido' : '' }))} placeholder="12.345.678-5" />{err('rut')}</label>
          <label>Nombres *<input value={form.firstNames} onChange={set('firstNames')} />{err('firstNames')}</label>
          <label>Apellidos *<input value={form.lastNames} onChange={set('lastNames')} />{err('lastNames')}</label>
          <label>Apodo<input value={form.nickname} onChange={set('nickname')} placeholder="Como lo conocen en el equipo" maxLength={40} /></label>
          <label>Fecha de nacimiento *<input type="date" value={form.birthDate} onChange={set('birthDate')} max={today} />{err('birthDate')}</label>
          {(!editing || openPeriod) && <label>Fecha de ingreso al club{editing ? '' : ' *'}<input type="date" value={form.joinedOn} max={editing ? today : undefined} onChange={set('joinedOn')} />{joinedEstimated && !form.joinedOn && <span className="small">Por confirmar: nadie la ha indicado todavía.</span>}{err('joinedOn')}</label>}
          <label>Teléfono<input type="tel" inputMode="tel" value={form.phone} onChange={setPhone('phone')} placeholder="+56 9 12345678" />{err('phone')}</label>
          <label>Instagram
            <span className="input-icon"><InstagramIcon /><input value={form.instagram} onChange={set('instagram')} placeholder="usuario" autoCapitalize="none" autoCorrect="off" /></span>
            {err('instagram')}
          </label>
          <label>Profesión u oficio<input value={form.profession} onChange={set('profession')} placeholder="Ej: profesor, electricista" autoCapitalize="sentences" /></label>
        </div>
      </details>

      <details className="form-section" open>
        <summary><h2>Deportivo</h2></summary>
        <div className="fields">
          <div className="full"><PitchSelector positions={catalog.positions} value={marks} onChange={setMarks} /></div>
          <label>Pie hábil
            <select value={form.dominantFoot} onChange={set('dominantFoot')}>
              <option value="">—</option>
              {Object.entries(FOOT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
      </details>

      <details className="form-section" open>
        <summary><h2>Categorías {current ? `temporada ${current.name}` : ''}</h2></summary>
        <div className="fields">
          {current ? <EnrollmentsEditor categories={catalog.categories} value={enrollment} onChange={setEnrollment} birthDate={form.birthDate} season={season} yearsInClub={yearsInClub} usage={usage} /> : <p className="muted full">No hay temporada actual. Créala en Categorías.</p>}
          {err('categories')}
          {err('shirts')}
        </div>
      </details>

      <details className="form-section" open={has('nationality', 'email', 'address')}>
        <summary><h2>Más datos de contacto</h2><span className="muted small">opcional</span></summary>
        <div className="fields">
          <label>Correo<input type="email" value={form.email} onChange={set('email')} /></label>
          <label>Nacionalidad<input value={form.nationality} onChange={set('nationality')} /></label>
          <label className="full">Dirección<input value={form.address} onChange={set('address')} /></label>
        </div>
      </details>

      <details className="form-section" open={has('heightCm', 'weightKg', 'healthProvider', 'hasInsurance', 'emergencyName')}>
        <summary><h2>Físico y salud</h2><span className="muted small">seguro, previsión, emergencia</span></summary>
        <div className="fields">
          <label>Estatura (cm)<input type="number" inputMode="numeric" value={form.heightCm} onChange={set('heightCm')} /></label>
          <label>Peso (kg)<input type="number" inputMode="decimal" step="0.1" value={form.weightKg} onChange={set('weightKg')} /></label>
          <label>Previsión
            <select value={form.healthProvider} onChange={set('healthProvider')}>
              <option value="">—</option>
              {Object.entries(HEALTH_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {form.healthProvider && form.healthProvider !== 'fonasa' && <label>Nombre de Isapre u otra<input value={form.healthProviderName} onChange={set('healthProviderName')} /></label>}
          <label className="check full"><input type="checkbox" checked={!!form.hasInsurance} onChange={set('hasInsurance')} aria-label="Tiene seguro" /> Tiene seguro</label>
          <label>Contacto de emergencia<input value={form.emergencyName} onChange={set('emergencyName')} /></label>
          <label>Teléfono de emergencia<input type="tel" inputMode="tel" value={form.emergencyPhone} onChange={setPhone('emergencyPhone')} placeholder="+56 9 12345678" />{err('emergencyPhone')}</label>
          <label>Parentesco<input value={form.emergencyRelation} onChange={set('emergencyRelation')} /></label>
        </div>
      </details>

      {minor && (
        <details className="form-section" open>
          <summary><h2>Apoderados (obligatorio)</h2></summary>
          <div className="fields">
            <GuardiansEditor value={guardians} onChange={setGuardians} />
            {err('guardians')}
          </div>
        </details>
      )}

      <details className="form-section" open={has('consentImage', 'consentSignedBy')}>
        <summary><h2>Consentimiento</h2><span className="muted small">{form.consentImage ? 'registrado' : 'pendiente'}</span></summary>
        <div className="fields">
          <label className="check full"><input type="checkbox" checked={!!form.consentImage} onChange={set('consentImage')} /> Autoriza el uso de su imagen</label>
          <label>Firmado por<input value={signedBy} onChange={(e) => { setTouched((t) => ({ ...t, signedBy: true })); setForm((f) => ({ ...f, consentSignedBy: e.target.value })); }} placeholder={minor ? 'Nombre del apoderado' : 'Nombre del jugador'} /></label>
          <label>Fecha<input type="date" value={consentDate} max={today} onChange={(e) => { setTouched((t) => ({ ...t, consentDate: true })); setForm((f) => ({ ...f, consentDate: e.target.value })); }} /></label>
        </div>
      </details>

      {errors.general && <p className="error" role="alert">{errors.general}</p>}
      <div className="sticky-actions">
        <button type="button" className="btn" onClick={() => navigate(-1)}>Cancelar</button>
        <button className="btn primary" disabled={saving}><Ocupado si={saving} texto="Guardando…">Guardar</Ocupado></button>
      </div>
    </form>
  );
}
