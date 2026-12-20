import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { crestFor, groupLabel, teamKey, teamLabel } from '../../shared/league';
import { matchDayLabel, timeLabel } from '../../shared/matches';
import { CLUB } from '../club';
import type { MatchListItem } from '../../shared/types';
import { api, errorText, type MatchInput } from '../api';
import { useAsync } from '../useAsync';
import { useToast } from '../toast';
import { CategoryTabs, storedCategory, useCategory } from '../components/CategoryTabs';
import { Ocupado } from '../components/Cargando';
import { EsqueletoPagina, EsqueletoPanel, EsqueletoPartido } from '../components/Esqueleto';

export { CAT_KEY } from '../components/CategoryTabs';

/** "3 – 1" y si fue ganado, empatado o perdido. */
export function scoreOf(m: { goalsFor: number | null; goalsAgainst: number | null }) {
  if (m.goalsFor === null || m.goalsAgainst === null) return null;
  const r = m.goalsFor > m.goalsAgainst ? 'G' : m.goalsFor < m.goalsAgainst ? 'P' : 'E';
  return { text: `${m.goalsFor} – ${m.goalsAgainst}`, result: r as 'G' | 'E' | 'P' };
}
export const RESULT_LABEL = { G: 'Ganado', E: 'Empatado', P: 'Perdido' } as const;
export const RESULT_CLASS = { G: 'month-pagado', E: '', P: 'month-vencido' } as const;

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const WD = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const parts = (date: string) => { const [y, m, d] = date.split('-').map(Number); return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** "Faltan 3 días" / "Mañana" / "Hoy". */
export function countdown(today: string, date: string): string {
  const n = dayDiff(today, date);
  if (n <= 0) return n === 0 ? 'Hoy' : 'Pendiente de planilla';
  return n === 1 ? 'Mañana' : `Faltan ${n} días`;
}

export function Crest({ url, name, className = 'crest' }: { url: string | null; name: string; className?: string }) {
  if (url) return <img className={className} src={url} alt="" referrerPolicy="no-referrer" loading="lazy" />;
  const ini = teamKey(name).split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  return <span className={`${className} ini`} aria-hidden="true">{ini}</span>;
}

/** Tarjeta del próximo partido. La barra cuenta solo a los que pueden ir (sin lesionados ni suspendidos). */
export function Hero({ m, today, rivalCrest, actions = true, extra }: { m: MatchListItem; today: string; rivalCrest: string | null; actions?: boolean; extra?: React.ReactNode }) {
  const p = parts(m.date);
  const total = m.counts.va + m.counts.no_va + m.counts.por_confirmar || 1;
  const w = (n: number) => `${(n / total) * 100}%`;
  return (
    <div className="hero">
      <span className="k">Próximo partido · {m.categoryName}</span>
      <div className="teams">
        <div><Crest url={CLUB.logo} name={CLUB.name} /><strong>{CLUB.short}</strong></div>
        <div className="when">{WD[p.wd]} {p.d}<small>{[m.kickoffTime && timeLabel(m.kickoffTime), m.field && `Cancha ${m.field}`].filter(Boolean).join(' · ')}</small></div>
        <div><Crest url={rivalCrest} name={m.rival} /><strong>{m.rival}</strong></div>
      </div>
      <div className="countdown">{countdown(today, m.date)}</div>
      <div className="prog" aria-hidden="true">
        <i style={{ width: w(m.counts.va), background: '#5fd38d' }} /><i style={{ width: w(m.counts.no_va), background: '#ff8a80' }} />
        <i style={{ width: w(m.counts.por_confirmar), background: 'rgba(255,255,255,.55)' }} />
      </div>
      <div className="legend2"><span><i className="dot va" aria-hidden="true" />{m.counts.va} {m.counts.va === 1 ? 'va' : 'van'}</span><span><i className="dot no_va" aria-hidden="true" />{m.counts.no_va} no {m.counts.no_va === 1 ? 'va' : 'van'}</span><span><i className="dot por_confirmar" aria-hidden="true" />{m.counts.por_confirmar} por confirmar</span></div>
      {extra}
      {actions && (
        <div className="acts">
          <Link to={`/deportivo/partidos/${m.id}`}>Convocatoria</Link>
          <Link className="ghost" to={`/deportivo/partidos/${m.id}/mensaje`}>Mensaje al DT</Link>
        </div>
      )}
    </div>
  );
}

function Standings({ categoryId, onCrests }: { categoryId: string; onCrests: (c: Record<string, string>, team: string | null) => void }) {
  const lg = useAsync(() => api.league(categoryId), [categoryId]);
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => { setPick(null); }, [categoryId]);
  useEffect(() => { if (lg.data?.configured) onCrests(lg.data.crests, lg.data.team); else onCrests({}, null); }, [lg.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (lg.loading && !lg.data) return <EsqueletoPanel lineas={6} texto="Cargando tabla de la liga…" />;
  if (lg.error) return (<><h2 className="sec">Tabla de posiciones</h2><div className="panel"><p className="muted">No se pudo leer la tabla de la liga. Intenta más tarde.</p></div></>);
  const d = lg.data;
  if (!d) return null;
  if (!d.configured) return (<><h2 className="sec">Tabla de posiciones</h2><div className="panel"><p className="muted small">Para ver la tabla, agrega la página de la liga de esta categoría en <Link to="/configuracion/liga">Configuración › Liga y partidos</Link>.</p></div></>);
  const us = d.team ? teamKey(d.team) : '';
  const groups = d.groups.filter((g) => g.rows.length > 0);
  if (groups.length === 0) return (<><h2 className="sec">Tabla de posiciones <a href={d.url} target="_blank" rel="noreferrer">Ver en la liga</a></h2><div className="panel"><p className="muted">La liga todavía no publica la tabla.</p></div></>);
  const ours = groups.findIndex((g) => g.rows.some((r) => teamKey(r.team) === us));
  const gi = pick ?? (ours >= 0 ? ours : 0);
  const g = groups[gi] ?? groups[0];
  const me = g.rows.find((r) => teamKey(r.team) === us);
  const tiedWith = me ? g.rows.filter((r) => r !== me && r.pts === me.pts).map((r) => teamLabel(r.team)) : [];
  const t = new Date(d.fetchedAt);
  return (
    <>
      <h2 className="sec">Tabla de posiciones <a href={d.url} target="_blank" rel="noreferrer">Ver en la liga</a></h2>
      <div className="panel standings">
        {groups.length > 1 && (
          <div className="phase" role="tablist">
            {groups.map((x, i) => <button key={x.name} type="button" role="tab" aria-selected={i === gi} className={i === gi ? 'on' : ''} onClick={() => setPick(i)}>{groupLabel(x.name)}</button>)}
          </div>
        )}
        {me && (
          <div className="pos-hero"><b>{me.pos}°</b><div><strong>{CLUB.short} va {me.pos === 1 ? 'primero' : `${me.pos}° de ${g.rows.length}`}</strong>
            <br /><span className="muted small">{plural(me.pts, 'punto', 'puntos')} en {plural(me.pj, 'partido', 'partidos')}{tiedWith.length ? ` · empatado en puntos con ${tiedWith.join(', ')}` : ''}</span></div></div>
        )}
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr></thead>
            <tbody>
              {g.rows.map((r) => (
                <tr key={r.team} className={teamKey(r.team) === us ? 'us' : ''}>
                  <td>{r.pos}</td>
                  <td><span className="tteam"><Crest url={r.crest} name={r.team} className="tcrest" />{teamLabel(r.team)}</span></td>
                  <td>{r.pj}</td><td>{r.pg}</td><td>{r.pe}</td><td>{r.pp}</td><td>{r.dg > 0 ? `+${r.dg}` : r.dg}</td><td><strong>{r.pts}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="muted small">Datos de liganorte.cl · leídos a las {t.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santiago' })}</span>
      </div>
    </>
  );
}

type Board = 'goals' | 'attended' | 'cards';
const BOARD_LABEL: Record<Board, string> = { goals: '⚽ Goles', attended: '📋 Asistencia', cards: '🟨 Tarjetas' };

export function Rendimiento({ categoryId }: { categoryId: string }) {
  const st = useAsync(() => api.matches.stats(categoryId), [categoryId]);
  const [board, setBoard] = useState<Board>('goals');
  const d = st.data;
  if (!d) return st.loading ? <EsqueletoPanel lineas={3} texto="Cargando rendimiento…" /> : null;
  const t = d.team;
  const title = `Rendimiento${d.seasonName ? ` ${d.seasonName}` : ''}`;
  if (t.played === 0) return (<><h2 className="sec">{title}</h2><div className="panel"><p className="muted small">Aparece cuando subas la planilla del primer partido jugado.</p></div></>);
  const val = (p: (typeof d.players)[number]) => (board === 'goals' ? p.goals : board === 'attended' ? p.attended : p.yellow + p.red);
  const top = [...d.players].filter((p) => val(p) > 0).sort((a, b) => val(b) - val(a) || a.name.localeCompare(b.name, 'es')).slice(0, 5);
  const max = top.length ? val(top[0]) : 1;
  const pct = (n: number) => `${(n / t.played) * 100}%`;
  const lgList = board === 'goals' ? d.league?.goals : board === 'cards' ? d.league?.yellows : undefined;
  const leagueLine = lgList?.length ? lgList.slice(0, 3).map((x) => `${x.name} ${x.value}${board === 'cards' ? ' 🟨' : ''}`).join(' · ') : '';
  return (
    <>
      <h2 className="sec">{title}</h2>
      <div className="panel rend">
        <h3>Equipo</h3>
        <div className="kpis">
          <div><b>{t.played}</b><span>Partidos</span></div><div><b>{t.performance}%</b><span>Rendimiento</span></div>
          <div><b>{t.goalsFor}</b><span>Goles a favor</span></div><div><b>{t.goalsAgainst}</b><span>En contra</span></div>
        </div>
        <div className="wdl" aria-hidden="true"><i className="G" style={{ width: pct(t.won) }} /><i className="E" style={{ width: pct(t.drawn) }} /><i className="P" style={{ width: pct(t.lost) }} /></div>
        <div className="wdl-legend muted"><span>{plural(t.won, 'ganado', 'ganados')}</span><span>{plural(t.drawn, 'empatado', 'empatados')}</span><span>{plural(t.lost, 'perdido', 'perdidos')}</span></div>
        <div className="last5"><span className="muted small">Últimos {t.last5.length}</span><div className="form">{t.last5.map((r, i) => <span key={i} className={r} title={RESULT_LABEL[r]}>{r}</span>)}</div></div>
        <p className="muted small">Promedio: {(t.goalsFor / t.played).toLocaleString('es-CL', { maximumFractionDigits: 1 })} goles por partido · {t.avgPlayers} jugadores por partido · {t.cleanSheets} sin recibir goles</p>
      </div>
      <div className="panel rend">
        <h3>Jugadores</h3>
        <div className="seg2" role="tablist">
          {(Object.keys(BOARD_LABEL) as Board[]).map((b) => <button key={b} type="button" role="tab" aria-selected={board === b} className={board === b ? 'on' : ''} onClick={() => setBoard(b)}>{BOARD_LABEL[b]}</button>)}
        </div>
        {top.length === 0 ? <p className="muted small">Nadie todavía.</p> : (
          <ol className="plain lead">
            {top.map((p, i) => (
              <li key={p.playerId}><span className="rk">{i + 1}</span><span className="nm">{p.name}</span><span className="bar2"><i style={{ width: `${(val(p) / max) * 100}%` }} /></span>
                <span className="v">{board === 'attended' ? `${p.attended} de ${t.played}` : board === 'cards' ? `${p.yellow ? `🟨${p.yellow}` : ''}${p.red ? ` 🟥${p.red}` : ''}` : p.goals}</span></li>
            ))}
          </ol>
        )}
        {leagueLine && <p className="muted small">Según la liga: {leagueLine}</p>}
      </div>
    </>
  );
}

/** Deportivo > Partidos: próximo partido, tabla de la liga, rendimiento y jugados de la categoría. */
export default function Partidos() {
  const cats = useAsync(() => api.categories.list(), []);
  const active = (cats.data?.items ?? []).filter((c) => c.active);
  const [categoryId, setChosen] = useCategory(active, false);
  const list = useAsync(() => (categoryId ? api.matches.list(categoryId) : Promise.resolve({ items: [] as MatchListItem[] })), [categoryId]);
  const [crests, setCrests] = useState<Record<string, string>>({});
  const today = todayInChile();

  const items = list.data?.items ?? [];
  const upcoming = items.filter((m) => !m.played);
  const played = items.filter((m) => m.played);
  const rivalCrest = (name: string) => crestFor(crests, name);

  return (
    <section className="partidos">
      <CategoryTabs cats={active} value={categoryId} onChange={setChosen} />
      {list.error && <p className="error" role="alert">No se pudieron cargar los partidos.</p>}
      {!list.error && (cats.loading || list.loading) && <EsqueletoPartido botones />}
      {!cats.loading && !list.loading && list.data && upcoming.length === 0 && (
        <div className="panel empty"><p>No hay próximo partido.</p><Link data-w className="btn" to={`/deportivo/partidos/nuevo?categoria=${categoryId}`}>＋ Nuevo partido</Link></div>
      )}
      {!list.loading && upcoming[0] && <Hero m={upcoming[0]} today={today} rivalCrest={rivalCrest(upcoming[0].rival)} />}
      {upcoming.length > 1 && (
        <>
          <h2 className="sec">Después</h2>
          <div className="panel rows">
            {upcoming.slice(1).map((m) => { const p = parts(m.date); return (
              <Link key={m.id} className="row2" to={`/deportivo/partidos/${m.id}`}>
                <span className="dateb"><small>{MONTHS[p.m - 1]}</small><b>{String(p.d).padStart(2, '0')}</b></span>
                <span className="grow"><strong><Crest url={rivalCrest(m.rival)} name={m.rival} className="rcrest" />{m.rival}</strong><span>{matchDayLabel(m.date)}{m.kickoffTime ? ` · ${timeLabel(m.kickoffTime)}` : ''} · ✅ {m.counts.va} van</span></span>
              </Link>
            ); })}
          </div>
        </>
      )}
      {categoryId && <Standings categoryId={categoryId} onCrests={(map) => setCrests(map)} />}
      {categoryId && <Rendimiento categoryId={categoryId} />}
      {played.length > 0 && (
        <>
          <h2 className="sec">Jugados</h2>
          <div className="panel rows">
            {played.map((m) => {
              const s = scoreOf(m);
              const p = parts(m.date);
              return (
                <Link key={m.id} className="row2" to={`/deportivo/partidos/${m.id}`}>
                  <span className="dateb"><small>{MONTHS[p.m - 1]}</small><b>{String(p.d).padStart(2, '0')}</b></span>
                  <span className="grow"><strong><Crest url={rivalCrest(m.rival)} name={m.rival} className="rcrest" />{m.rival}</strong><span>{m.attended} jugadores</span></span>
                  {s ? <span className={`res ${s.result}`} title={RESULT_LABEL[s.result]}>{s.text}</span> : <span className="res">Sin resultado</span>}
                </Link>
              );
            })}
          </div>
        </>
      )}
      {categoryId && <Link data-w className="fab" to={`/deportivo/partidos/nuevo?categoria=${categoryId}`} aria-label="Nuevo partido">＋</Link>}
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
        {!lockCategory && <p className="muted small">Al guardar aparecen todos los jugadores inscritos en la categoría, en «por confirmar».</p>}
        {fail && <p className="error" role="alert">{fail}</p>}
      </div>
      <div className="bar">
        <button type="button" className="btn" onClick={() => nav(-1)}>Cancelar</button>
        <button type="submit" className="btn" disabled={busy}><Ocupado si={busy} texto="Guardando…">{submitText}</Ocupado></button>
      </div>
    </form>
  );
}

const toInput = (f: FormState): MatchInput => ({
  date: f.date, rival: f.rival.trim(), presentationTime: orNull(f.presentationTime), kickoffTime: orNull(f.kickoffTime), field: orNull(f.field), phrase: orNull(f.phrase),
});

export function NuevoPartido() {
  const nav = useNavigate();
  const toast = useToast();
  const pre = new URLSearchParams(window.location.search).get('categoria') ?? storedCategory();
  return (
    <section>
      <MatchForm
        submitText="Guardar partido"
        initial={{ categoryId: pre, date: todayInChile(), rival: '', field: '', presentationTime: '', kickoffTime: '', phrase: '' }}
        onSubmit={async (f) => {
          const { id } = await api.matches.create({ categoryId: f.categoryId, ...toInput(f) });
          toast('Partido creado');
          nav(`/deportivo/partidos/${id}`, { replace: true });
        }}
      />
    </section>
  );
}

export function EditarPartido() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const d = useAsync(() => api.matches.get(id), [id]);
  if (d.error) return <p className="error" role="alert">No se pudo cargar el partido.</p>;
  if (!d.data) return <EsqueletoPagina />;
  const m = d.data.match;
  return (
    <section>
      <MatchForm
        lockCategory
        submitText="Guardar cambios"
        initial={{ categoryId: m.categoryId, date: m.date, rival: m.rival, field: m.field ?? '', presentationTime: m.presentationTime ?? '', kickoffTime: m.kickoffTime ?? '', phrase: m.phrase ?? '' }}
        onSubmit={async (f) => { await api.matches.update(id, toInput(f)); toast('Cambios guardados'); nav(`/deportivo/partidos/${id}`, { replace: true }); }}
      />
    </section>
  );
}
