import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { matchDayLabel, timeLabel } from '../../shared/matches';
import type { MatchListItem } from '../../shared/types';
import { api, errorText, type MatchInput } from '../api';
import { useAsync } from '../useAsync';

const CAT_KEY = 'deportivo.categoryId';

/** "3 – 1" y si fue ganado, empatado o perdido. */
export function scoreOf(m: { goalsFor: number | null; goalsAgainst: number | null }) {
  if (m.goalsFor === null || m.goalsAgainst === null) return null;
  const r = m.goalsFor > m.goalsAgainst ? 'G' : m.goalsFor < m.goalsAgainst ? 'P' : 'E';
  return { text: `${m.goalsFor} – ${m.goalsAgainst}`, result: r as 'G' | 'E' | 'P' };
}
export const RESULT_LABEL = { G: 'Ganado', E: 'Empatado', P: 'Perdido' } as const;
export const RESULT_CLASS = { G: 'month-pagado', E: '', P: 'month-vencido' } as const;

function NextCard({ m }: { m: MatchListItem }) {
  return (
    <Link className="match-card" to={`/deportivo/partidos/${m.id}`}>
      <span className="when">{[matchDayLabel(m.date), m.kickoffTime && `${timeLabel(m.kickoffTime)} hrs`, m.field && `Cancha N° ${m.field}`].filter(Boolean).join(' · ')}</span>
      <span className="vs">🆚 <span>{m.rival}</span></span>
      <span className="muted small">{m.categoryName}</span>
      <span className="tally">
        <span className="chip month-pagado">✅ {m.counts.va} van</span>
        <span className="chip month-vencido">❌ {m.counts.no_va} no van</span>
        <span className="chip">🔜 {m.counts.por_confirmar} por confirmar</span>
        {m.counts.fuera > 0 && <span className="chip status-lesionado">♿⚒️🟥 {m.counts.fuera}</span>}
      </span>
    </Link>
  );
}

/** Deportivo > Partidos: el próximo partido de la categoría y los ya jugados. */
export default function Partidos() {
  const cats = useAsync(() => api.categories.list(), []);
  const [categoryId, setCategoryId] = useState(() => localStorage.getItem(CAT_KEY) ?? '');
  const list = useAsync(() => api.matches.list(categoryId || undefined), [categoryId]);
  useEffect(() => { if (categoryId) localStorage.setItem(CAT_KEY, categoryId); else localStorage.removeItem(CAT_KEY); }, [categoryId]);

  const items = list.data?.items ?? [];
  const upcoming = items.filter((m) => !m.played);
  const played = items.filter((m) => m.played);

  return (
    <section className="partidos">
      <div className="page-head partidos-head">
        <label>Categoría
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Todas</option>
            {(cats.data?.items ?? []).filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <Link className="btn" to={`/deportivo/partidos/nuevo${categoryId ? `?categoria=${categoryId}` : ''}`}>＋ Nuevo partido</Link>
      </div>
      {list.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {list.data && items.length === 0 && <div className="panel empty"><p>Todavía no hay partidos. Crea el próximo con “Nuevo partido”.</p></div>}
      {upcoming.length > 0 && (
        <>
          <h2 className="sec-title">{upcoming.length === 1 ? 'Próximo' : 'Próximos'}</h2>
          <div className="match-list">{upcoming.map((m) => <NextCard key={m.id} m={m} />)}</div>
        </>
      )}
      {played.length > 0 && (
        <>
          <h2 className="sec-title">Jugados</h2>
          <div className="panel">
            <ul className="plain past">
              {played.map((m) => {
                const s = scoreOf(m);
                return (
                  <li key={m.id}>
                    <Link to={`/deportivo/partidos/${m.id}`}>
                      <span><strong>🆚 <span>{m.rival}</span></strong><br /><small>{matchDayLabel(m.date)}{!categoryId ? ` · ${m.categoryName}` : ''} · {m.attended} jugadores</small></span>
                      {s ? <span className={`chip score ${RESULT_CLASS[s.result]}`}><span>{s.text}</span> {s.result}</span> : <span className="chip">Sin resultado</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

type FormState = { categoryId: string; date: string; rival: string; field: string; presentationTime: string; kickoffTime: string; phrase: string };
const orNull = (s: string) => (s.trim() ? s.trim() : null);

function MatchForm({ initial, lockCategory, onSubmit, submitText }: {
  initial: FormState; lockCategory?: boolean; submitText: string;
  onSubmit: (f: FormState) => Promise<void>;
}) {
  const cats = useAsync(() => api.categories.list(), []);
  const nav = useNavigate();
  const [f, setF] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.categoryId) errs.categoryId = 'Elige la categoría';
    if (!f.rival.trim()) errs.rival = 'Escribe el rival';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) errs.date = 'Elige la fecha';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setFail(null);
    try { await onSubmit(f); } catch (err: any) { setFail(errorText(err?.code ?? 'error')); setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="panel">
        <div className="pick-group">
          <span id="match-cat" className="muted small">Categoría *</span>
          <div role="radiogroup" aria-labelledby="match-cat" className="picks">
            {(cats.data?.items ?? []).filter((c) => c.active).map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={f.categoryId === c.id} disabled={lockCategory && f.categoryId !== c.id}
                className={`pick${f.categoryId === c.id ? ' on' : ''}`} onClick={() => setF((x) => ({ ...x, categoryId: c.id }))}>{c.name}</button>
            ))}
          </div>
          {errors.categoryId && <span className="field-error">{errors.categoryId}</span>}
        </div>
        <div className="field"><label>Rival *<input value={f.rival} onChange={set('rival')} placeholder="Ej: Judiciales" maxLength={80} /></label>{errors.rival && <span className="field-error">{errors.rival}</span>}</div>
        <div className="grid2">
          <div className="field"><label>Fecha *<input type="date" value={f.date} onChange={set('date')} /></label>{errors.date && <span className="field-error">{errors.date}</span>}</div>
          <label>Cancha<input value={f.field} onChange={set('field')} placeholder="N°" maxLength={20} inputMode="numeric" /></label>
        </div>
        <div className="grid2">
          <label>Presentación<input type="time" value={f.presentationTime} onChange={set('presentationTime')} /></label>
          <label>Partido<input type="time" value={f.kickoffTime} onChange={set('kickoffTime')} /></label>
        </div>
        <label>Frase para el mensaje<textarea rows={2} value={f.phrase} onChange={set('phrase')} maxLength={200} placeholder="Opcional" /></label>
        {!lockCategory && <p className="muted small">Al guardar aparecen todos los jugadores inscritos en la categoría, en 🔜 por confirmar.</p>}
        {fail && <p className="error" role="alert">{fail}</p>}
      </div>
      <div className="bar">
        <button type="button" className="btn" onClick={() => nav(-1)}>Cancelar</button>
        <button type="submit" className="btn" disabled={busy}>{submitText}</button>
      </div>
    </form>
  );
}

const toInput = (f: FormState): MatchInput => ({
  date: f.date, rival: f.rival.trim(), presentationTime: orNull(f.presentationTime), kickoffTime: orNull(f.kickoffTime), field: orNull(f.field), phrase: orNull(f.phrase),
});

export function NuevoPartido() {
  const nav = useNavigate();
  const pre = new URLSearchParams(window.location.search).get('categoria') ?? localStorage.getItem(CAT_KEY) ?? '';
  return (
    <section>
      <MatchForm
        submitText="Guardar partido"
        initial={{ categoryId: pre, date: todayInChile(), rival: '', field: '', presentationTime: '', kickoffTime: '', phrase: '' }}
        onSubmit={async (f) => {
          const { id } = await api.matches.create({ categoryId: f.categoryId, ...toInput(f) });
          nav(`/deportivo/partidos/${id}`, { replace: true });
        }}
      />
    </section>
  );
}

export function EditarPartido() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const d = useAsync(() => api.matches.get(id), [id]);
  if (d.error) return <p className="error" role="alert">No se pudo cargar el partido.</p>;
  if (!d.data) return <p className="muted">Cargando…</p>;
  const m = d.data.match;
  return (
    <section>
      <MatchForm
        lockCategory
        submitText="Guardar cambios"
        initial={{ categoryId: m.categoryId, date: m.date, rival: m.rival, field: m.field ?? '', presentationTime: m.presentationTime ?? '', kickoffTime: m.kickoffTime ?? '', phrase: m.phrase ?? '' }}
        onSubmit={async (f) => { await api.matches.update(id, toInput(f)); nav(`/deportivo/partidos/${id}`, { replace: true }); }}
      />
    </section>
  );
}
