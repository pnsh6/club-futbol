import { useState } from 'react';
import type { Category, CategoryKind, Position } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { KIND_LABEL } from '../labels';
import { describeRule, seasonYear } from '../../shared/eligibility';
import { useAsync } from '../useAsync';
import { EsqueletoPagina } from '../components/Esqueleto';
import { useToast } from '../toast';
import { useMe } from '../auth';
import { NameRow, runSummary } from './DeportivoConfig';
import type { LeagueConfig } from '../api';
import { Ocupado } from '../components/Cargando';

type Liga = { cfg: LeagueConfig; isCurrent: boolean; reload: () => void } | null;

function CategoryRow({ c, season, seasonId, seasonName, liga, onSaved }: { c: Category; season: number | null; seasonId: string; seasonName: string; liga: Liga; onSaved: () => void }) {
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  const [f, setF] = useState({
    name: c.name, kind: c.kind as CategoryKind, active: c.active,
    minAge: num(c.minAge), maxAge: num(c.maxAge), exceptionSlots: num(c.exceptionSlots ?? 0),
    senioritySlots: num(c.senioritySlots ?? 0), seniorityYears: num(c.seniorityYears ?? 3), maxPlayers: num(c.maxPlayers),
    leagueUrl: c.leagueUrl ?? '', leagueTeam: c.leagueTeam ?? '',
  });
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const toNum = (v: string) => (v.trim() === '' ? null : Number(v));
  const rule = {
    minAge: toNum(f.minAge), maxAge: toNum(f.maxAge), exceptionSlots: toNum(f.exceptionSlots) ?? 0,
    senioritySlots: toNum(f.senioritySlots) ?? 0, seniorityYears: toNum(f.seniorityYears) ?? 3,
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const ageError = rule.minAge !== null && rule.maxAge !== null && rule.maxAge < rule.minAge
    ? `La edad máxima no puede ser menor que la mínima (${rule.minAge})` : '';
  const save = async () => {
    if (!f.name.trim()) { setError('Escribe el nombre'); return; }
    if (ageError) { setError(ageError); return; }
    try {
      await api.categories.update(c.id, { name: f.name, kind: f.kind, seasonId, active: f.active,
        ...(liga ? { leagueUrl: f.leagueUrl, leagueTeam: f.leagueTeam } : {}),
        birthYearFrom: c.birthYearFrom, birthYearTo: c.birthYearTo, ...rule, maxPlayers: toNum(f.maxPlayers) });
      setError('');
      toast(`${f.name.trim()} guardada`);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiFailure ? (e.code === 'datos_invalidos' ? 'La página de la liga debe ser de liganorte.cl (https://liganorte.cl/...)' : errorText(e.code)) : 'Error');
    }
  };
  const run = liga?.isCurrent ? liga.cfg.categories.find((x) => x.id === c.id)?.lastRun ?? null : null;
  const names = liga?.isCurrent ? liga.cfg.names.filter((n) => n.categoryId === c.id) : [];
  const readNow = async () => {
    setReading(true);
    try { const r = await api.leagueConfig.sync(c.id); const mine = r.items.find((x) => x.categoryId === c.id); toast(mine ? `${c.name}: ${runSummary(mine)}` : 'Falta la página o el equipo de la liga', { tone: mine && !mine.ok ? 'bad' : 'ok' }); liga?.reload(); }
    catch { toast('No se pudo leer la liga. Intenta de nuevo.', { tone: 'bad' }); }
    setReading(false);
  };
  const born = (age: number | null) => (season && age !== null ? season - age : null);
  const resumen = [
    rule.minAge !== null ? `${rule.minAge}+ años` : rule.maxAge !== null ? null : 'Sin límite de edad',
    rule.maxAge !== null ? `hasta ${rule.maxAge} años` : null,
    toNum(f.maxPlayers) ? `máx. ${toNum(f.maxPlayers)} jugadores` : null,
  ].filter(Boolean).join(' · ');
  const exYear = born(rule.minAge) !== null ? born(rule.minAge)! + 1 : null;
  return (
    <li>
      <details className="form-section catform">
        <summary>
          <div className="cat-sum">
            <h2>{c.name}</h2>
            <span className="muted small">{resumen}</span>
          </div>
          {!c.active && <span className="chip">No juega en {seasonName}</span>}
        </summary>
        <div className="fields">
          <label className="check full"><input type="checkbox" checked={f.active} onChange={set('active')} /> Juega en {seasonName}</label>

          <h3 className="full">Datos</h3>
          <label>Nombre<input value={f.name} onChange={set('name')} /></label>
          <label>Tipo<select value={f.kind} onChange={set('kind')}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>

          <h3 className="full">Edad para jugar</h3>
          <label>Edad mínima<input type="number" inputMode="numeric" value={f.minAge} onChange={set('minAge')} placeholder="Sin mínimo" />
            <small className="muted">{born(rule.minAge) !== null ? `Nacidos en ${born(rule.minAge)} o antes` : 'Vacío = sin mínimo'}</small></label>
          <label>Edad máxima<input type="number" inputMode="numeric" value={f.maxAge} onChange={set('maxAge')} placeholder="Sin máximo" />
            {ageError ? <small className="field-error">{ageError}</small> : <small className="muted">{born(rule.maxAge) !== null ? `Nacidos en ${born(rule.maxAge)} o después` : 'Vacío = sin máximo'}</small>}</label>

          <h3 className="full">Cupos</h3>
          <label>Máximo de jugadores inscritos<input type="number" inputMode="numeric" value={f.maxPlayers} onChange={set('maxPlayers')} placeholder="Sin máximo" /></label>
          {rule.minAge !== null && <>
            <label>Cupos para 1 año menor<input type="number" inputMode="numeric" value={f.exceptionSlots} onChange={set('exceptionSlots')} />
              <small className="muted">{exYear ? `Jugadores nacidos en ${exYear}` : 'Jugadores un año más jóvenes que la edad mínima'}</small></label>
            {rule.exceptionSlots > 0 && <>
              <label>De esos, para 2 años menor con antigüedad<input type="number" inputMode="numeric" value={f.senioritySlots} onChange={set('senioritySlots')} />
                <small className="muted">{exYear ? `Nacidos en ${exYear + 1}, si llevan tiempo en el club` : 'Dos años más jóvenes, si llevan tiempo en el club'}</small></label>
              {rule.senioritySlots > 0 && (
                <label>Años en el club para la antigüedad<input type="number" inputMode="numeric" value={f.seniorityYears} onChange={set('seniorityYears')} /></label>
              )}
            </>}
          </>}

          {liga && f.active && <>
            <h3 className="full">Liga</h3>
            <label>Página de la serie en liganorte.cl<input value={f.leagueUrl} onChange={set('leagueUrl')} inputMode="url" placeholder="https://liganorte.cl/homepage/dorados-a/" />
              <small className="muted">Si la serie sube o baja, cambia la página solo en esa temporada.</small></label>
            <label>Nombre del equipo en la liga<input value={f.leagueTeam} onChange={set('leagueTeam')} placeholder="Ej: AGUILAS DORADOS" /></label>
            {liga.isCurrent && c.leagueUrl && c.leagueTeam && (
              <div className="liga-box full">
                <div className="kv"><span>Última lectura</span>{run ? <span className={run.ok ? 'ok' : 'warn'}>{runSummary(run)}</span> : <span className="muted">Sin leer</span>}</div>
                <button type="button" className="btn" onClick={readNow} disabled={reading}><Ocupado si={reading} texto="Leyendo la liga…">Leer la liga ahora</Ocupado></button>
                <h4 className="muted small">Jugadores en la liga</h4>
                <p className="muted small">La liga escribe los nombres a su manera (ej. "EDUARDO MANZO R"). Vincúlalos una vez con el jugador y así se cargan sus goles, tarjetas y castigos.</p>
                {names.length === 0 ? <p className="muted small">Aparecen después de leer la liga.</p>
                  : <ul className="plain">{names.map((n) => <NameRow key={n.leagueName} n={n} onChange={liga.reload} />)}</ul>}
              </div>
            )}
          </>}

          <p className="hint full"><strong>Quién puede jugar{season ? ` en ${season}` : ''}:</strong> {describeRule(rule, season)}{toNum(f.maxPlayers) ? ` · máx. ${toNum(f.maxPlayers)}` : ''}</p>
          {error && <p className="error full" role="alert">{error}</p>}
          <div className="save full" data-w><button type="button" className="btn primary" onClick={save}>Guardar cambios</button></div>
        </div>
      </details>
    </li>
  );
}

function NuevaCategoria({ seasonId, seasonName, onCreated }: { seasonId?: string; seasonName?: string; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', kind: 'adulta' as CategoryKind });
  const [error, setError] = useState('');
  const toast = useToast();
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.categories.create({ ...f, seasonId });
      toast(`${f.name.trim()} creada${seasonName ? `, juega en ${seasonName}` : ''}`);
      setF({ name: '', kind: 'adulta' }); setError(''); setOpen(false); onCreated();
    } catch (err) {
      setError(err instanceof ApiFailure ? errorText(err.code) : 'Error');
    }
  };
  if (!open) return <div className="save"><button type="button" className="btn" onClick={() => setOpen(true)}>+ Nueva categoría</button></div>;
  return (
    <form data-w className="form-section catform nueva" onSubmit={create}>
      <div className="fields">
        <h3 className="full">Nueva categoría</h3>
        <label>Nombre<input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ej: Sub-17" /></label>
        <label>Tipo<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as CategoryKind })}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <p className="muted small full">Después de crearla, ábrela para poner la edad y los cupos.</p>
        {error && <p className="error full" role="alert">{error}</p>}
        <div className="save two full"><button type="button" className="btn" onClick={() => setOpen(false)}>Cancelar</button><button className="btn primary" disabled={!f.name.trim()}>Crear</button></div>
      </div>
    </form>
  );
}

function PositionRow({ p, onSaved }: { p: Position; onSaved: () => void }) {
  const [name, setName] = useState(p.name);
  const [active, setActive] = useState(p.active);
  return (
    <tr>
      <td>{p.code}</td>
      <td><input aria-label={`Nombre de ${p.code}`} value={name} onChange={(e) => setName(e.target.value)} /></td>
      <td><input aria-label={`Activa ${p.code}`} type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /></td>
      <td><button data-w type="button" className="btn" onClick={async () => { await api.positions.update(p.code, { name, active }); onSaved(); }}>Guardar</button></td>
    </tr>
  );
}

export default function Catalogo() {
  const [seasonId, setSeasonId] = useState<string | undefined>(undefined);
  const isAdmin = useMe().role === 'admin';
  const league = useAsync(() => (isAdmin ? api.leagueConfig.get() : Promise.resolve(null)), [isAdmin]);
  const data = useAsync(() => Promise.all([api.categories.list(seasonId), api.seasons.list(), api.positions.list(), Promise.resolve(seasonId)]), [seasonId]);
  const [newSeason, setNewSeason] = useState('');
  const [error, setError] = useState('');
  if (!data.data) return <EsqueletoPagina />;
  const [categories, seasons, positions, loadedSeasonId] = data.data;
  const current = seasons.items.find((s) => s.isCurrent);
  const season = seasonYear(current?.name);
  // La temporada de las categorías ya cargadas (no la recién elegida, que aún carga).
  const shown = seasons.items.find((s) => s.id === loadedSeasonId) ?? current;
  const guard = async (fn: () => Promise<unknown>) => {
    try { await fn(); setError(''); data.reload(); } catch (e) { setError(e instanceof ApiFailure ? errorText(e.code) : 'Error'); }
  };

  return (
    <section>
      <header className="page-head"><h1>Categorías, temporadas y posiciones</h1></header>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="panel">
        <h2>Categorías</h2>
        {seasons.items.length > 1 && (
          <div className="segmented tabs" role="tablist" aria-label="Temporada">
            {seasons.items.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={s.id === (seasonId ?? shown?.id)} className={s.id === (seasonId ?? shown?.id) ? 'on' : ''} onClick={() => setSeasonId(s.id)}>{s.name}</button>
            ))}
          </div>
        )}
        <p className="muted small">Toca una categoría para editarla. Marca cuáles juegan en {shown?.name ?? 'la temporada'}.</p>
        {shown
          ? <ul className="plain">{categories.items.map((c) => <CategoryRow key={`${shown.id}-${c.id}-${c.leagueUrl ?? ''}`} c={c} season={season} seasonId={shown.id} seasonName={shown.name}
            liga={league.data ? { cfg: league.data, isCurrent: shown.isCurrent, reload: () => { league.reload(); data.reload(); } } : null}
            onSaved={() => { data.reload(); league.reload(); }} />)}</ul>
          : <p className="muted">Crea una temporada para elegir sus categorías.</p>}
        <NuevaCategoria seasonId={shown?.id} seasonName={shown?.name} onCreated={data.reload} />
      </div>

      <div className="panel">
        <h2>Temporadas</h2>
        <ul className="plain">
          {seasons.items.map((s) => (
            <li key={s.id} className="doc">
              <strong>{s.name}</strong>
              {s.isCurrent ? <span className="chip principal">Actual</span> : <button data-w type="button" className="link" onClick={() => guard(() => api.seasons.makeCurrent(s.id))}>Marcar como actual</button>}
            </li>
          ))}
        </ul>
        <form data-w className="inline-form" onSubmit={(e) => { e.preventDefault(); guard(() => api.seasons.create(newSeason)).then(() => setNewSeason('')); }}>
          <label>Nueva temporada (parte con las mismas categorías que la actual)<input value={newSeason} onChange={(e) => setNewSeason(e.target.value)} placeholder="2028" /></label>
          <span /><span />
          <button className="btn primary" disabled={!newSeason.trim()}>Agregar</button>
        </form>
      </div>

      <div className="panel">
        <h2>Posiciones</h2>
        <table>
          <thead><tr><th>Código</th><th>Nombre</th><th>Activa</th><th></th></tr></thead>
          <tbody>{positions.items.map((p) => <PositionRow key={p.code} p={p} onSaved={data.reload} />)}</tbody>
        </table>
      </div>
    </section>
  );
}
