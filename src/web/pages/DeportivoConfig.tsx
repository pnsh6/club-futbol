import { useEffect, useState } from 'react';
import { ApiFailure, api, errorText, type LeagueConfig, type LeagueRun, type LeagueSettingsInput } from '../api';
import { useAsync } from '../useAsync';
import { Ocupado } from '../components/Cargando';
import { EsqueletoPagina } from '../components/Esqueleto';

const when = (iso: string) =>
  new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santiago' });

/** "2 partidos nuevos · 1 resultado · 3 nombres" para la última lectura de una serie. */
export function runSummary(r: LeagueRun): string {
  if (!r.ok) return r.error ? `No se pudo leer: ${r.error}` : 'No se pudo leer';
  const parts = [
    r.teams ? `${r.teams} equipos` : null,
    r.created ? `${r.created} ${r.created === 1 ? 'partido nuevo' : 'partidos nuevos'}` : null,
    r.linked ? `${r.linked} ${r.linked === 1 ? 'partido vinculado' : 'partidos vinculados'}` : null,
    r.results ? `${r.results} ${r.results === 1 ? 'resultado' : 'resultados'}` : null,
    r.sanctions ? `${r.sanctions} ${r.sanctions === 1 ? 'castigo' : 'castigos'}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Sin cambios';
}

const IMPORTS: { key: keyof LeagueSettingsInput; label: string }[] = [
  { key: 'importFixture', label: 'Partidos del fixture (se crean solos, con hora y cancha)' },
  { key: 'importResults', label: 'Resultados de nuestros partidos' },
  { key: 'importStats', label: 'Goles y amarillas de nuestros jugadores' },
  { key: 'importSanctions', label: 'Expulsados: castigo en fechas' },
];

function LigaPanel({ cfg, onChange }: { cfg: LeagueConfig; onChange: () => void }) {
  const [f, setF] = useState<LeagueSettingsInput>(cfg.settings);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [runs, setRuns] = useState<LeagueRun[] | null>(null);
  useEffect(() => setF(cfg.settings), [cfg.settings]);
  const save = async (next: LeagueSettingsInput) => {
    setF(next); setMsg(null);
    try { await api.leagueConfig.save(next); onChange(); } catch (e) { setMsg(e instanceof ApiFailure ? errorText(e.code) : 'Error'); }
  };
  const sync = async () => {
    setBusy(true); setMsg(null);
    try { const r = await api.leagueConfig.sync(); setRuns(r.items); onChange(); } catch { setMsg('No se pudo leer la liga. Intenta de nuevo.'); }
    setBusy(false);
  };
  const s = cfg.settings;
  return (
    <div className="panel">
      <h3>Liga</h3>
      <label>Nombre<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onBlur={() => f.name.trim() && f.name !== s.name && save(f)} /></label>
      <label>Sitio<input value={f.siteUrl} inputMode="url" onChange={(e) => setF({ ...f, siteUrl: e.target.value })} onBlur={() => f.siteUrl !== s.siteUrl && save(f)} /></label>
      <label className="check"><input type="checkbox" checked={f.autoDaily} onChange={(e) => save({ ...f, autoDaily: e.target.checked })} /> Leer la liga todos los días a las 7:00</label>
      <div className="kv"><span>Última lectura</span>
        {s.lastRunAt ? <span className={s.lastOk ? 'ok' : 'warn'}>{when(s.lastRunAt)} · {s.lastOk ? 'sin problemas' : 'con problemas'}</span> : <span className="muted">Nunca</span>}
      </div>
      <button type="button" className="btn" onClick={sync} disabled={busy}><Ocupado si={busy} texto="Leyendo la liga…">Leer la liga ahora</Ocupado></button>
      {runs && (
        <ul className="plain small" aria-label="Resultado de la lectura">
          {runs.length === 0 ? <li className="muted">Ninguna categoría tiene su página de la liga.</li> : runs.map((r) => <li key={r.categoryId}><strong>{r.name}:</strong> {runSummary(r)}</li>)}
        </ul>
      )}
      {msg && <p className="error" role="alert">{msg}</p>}
      <h3 className="sub">Qué se trae de la liga</h3>
      {IMPORTS.map((x) => (
        <label key={x.key} className="check"><input type="checkbox" checked={Boolean(f[x.key])} onChange={(e) => save({ ...f, [x.key]: e.target.checked })} /> {x.label}</label>
      ))}
      <p className="muted small">La tabla de posiciones y los escudos se leen siempre. La planilla (foto) y la asistencia se siguen marcando a mano.</p>
    </div>
  );
}

function SerieRow({ c, onChange }: { c: LeagueConfig['categories'][number]; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(c.leagueUrl ?? '');
  const [team, setTeam] = useState(c.leagueTeam ?? '');
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    try { await api.leagueConfig.series(c.id, { leagueUrl: url, leagueTeam: team }); setOpen(false); onChange(); }
    catch (e) { setErr(e instanceof ApiFailure && e.code === 'datos_invalidos' ? 'La página debe ser de liganorte.cl (https://liganorte.cl/...)' : 'Error'); }
  };
  const configured = Boolean(c.leagueUrl && c.leagueTeam);
  return (
    <li className="serie">
      <div className="top">
        <strong>{c.name}</strong>
        {configured
          ? <span className={`pill ${c.lastRun && !c.lastRun.ok ? 'w' : 'g'}`}>{c.lastRun ? (c.lastRun.ok ? 'Leída' : 'Con problemas') : 'Sin leer'}</span>
          : <span className="pill n">Sin configurar</span>}
      </div>
      {configured && !open && (
        <>
          <a className="url" href={c.leagueUrl!} target="_blank" rel="noreferrer">{c.leagueUrl!.replace(/^https:\/\//, '')}</a>
          <div className="kv"><span>Equipo en la liga</span><span>{c.leagueTeam}</span></div>
          {c.lastRun && <span className="muted small">{when(c.lastRun.at)} · {runSummary(c.lastRun)}</span>}
        </>
      )}
      {open ? (
        <div className="fields">
          <label>Página de la serie en liganorte.cl<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://liganorte.cl/homepage/super-sr-a/" inputMode="url" /></label>
          <label>Nombre del equipo en la liga<input value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Ej: AGUILAS SSR" /></label>
          {err && <p className="error" role="alert">{err}</p>}
          <div className="bar"><button type="button" className="btn" onClick={() => setOpen(false)}>Cancelar</button><button type="button" className="btn" onClick={save}>Guardar</button></div>
        </div>
      ) : (
        <button type="button" className="btn mini" onClick={() => setOpen(true)}>{configured ? 'Cambiar' : 'Agregar página de la liga'}</button>
      )}
    </li>
  );
}

function NameRow({ n, onChange }: { n: LeagueConfig['names'][number]; onChange: () => void }) {
  const [pick, setPick] = useState(false);
  const players = useAsync(() => (pick ? api.players.list({ categoryId: n.categoryId }) : Promise.resolve({ items: [] })), [pick, n.categoryId]);
  const link = async (playerId: string | null) => { await api.leagueConfig.link({ categoryId: n.categoryId, leagueName: n.leagueName, playerId }); setPick(false); onChange(); };
  const extra = [n.goals ? `⚽ ${n.goals}` : '', n.yellows ? `🟨 ${n.yellows}` : ''].filter(Boolean).join(' ');
  return (
    <li className="lnk">
      <span><code>{n.leagueName}</code>{extra && <small className="muted"> {extra}</small>}</span>
      {pick ? (
        <select aria-label={`Jugador para ${n.leagueName}`} defaultValue="" onChange={(e) => e.target.value && link(e.target.value)}>
          <option value="">Elige el jugador…</option>
          {(players.data?.items ?? []).map((p) => <option key={p.id} value={p.id}>{p.shortName}</option>)}
        </select>
      ) : n.playerId ? (
        <span className="linked">{n.playerName} <span className="ok" aria-label="vinculado">✓</span>
          <button type="button" className="link-btn" onClick={() => link(null)} aria-label={`Desvincular ${n.leagueName}`}>Quitar</button></span>
      ) : (
        <button type="button" className="btn mini" onClick={() => setPick(true)}>Vincular</button>
      )}
    </li>
  );
}

/** Deportivo > Configuración: conexión con la liga. */
export default function DeportivoConfig() {
  const cfg = useAsync(() => api.leagueConfig.get(), []);
  if (cfg.error) return <p className="error" role="alert">No se pudo cargar la configuración.</p>;
  if (!cfg.data) return <EsqueletoPagina />;
  const d = cfg.data;
  const reload = () => cfg.reload();
  const byCat = new Map<string, LeagueConfig['names']>();
  for (const n of d.names) byCat.set(n.categoryName, [...(byCat.get(n.categoryName) ?? []), n]);
  return (
    <section className="cfg">
      <LigaPanel cfg={d} onChange={reload} />
      <div className="panel">
        <h3>Serie de cada categoría</h3>
        <ul className="plain">{d.categories.map((c) => <SerieRow key={c.id} c={c} onChange={reload} />)}</ul>
      </div>
      <div className="panel">
        <h3>Nombres en la liga</h3>
        <p className="muted small">La liga escribe los nombres a su manera (ej. "EDUARDO MANZO R"). Se vinculan una vez con el jugador y la app los recuerda.</p>
        {d.names.length === 0 ? <p className="muted small">Aparecen después de leer la liga.</p> : [...byCat].map(([cat, ns]) => (
          <div key={cat}>
            {byCat.size > 1 && <h4 className="muted small">{cat}</h4>}
            <ul className="plain">{ns.map((n) => <NameRow key={n.categoryId + n.leagueName} n={n} onChange={reload} />)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}
