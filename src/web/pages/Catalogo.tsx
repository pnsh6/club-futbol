import { useState } from 'react';
import type { Category, CategoryKind, Position } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { KIND_LABEL } from '../labels';
import { describeRule, seasonYear } from '../../shared/eligibility';
import { useAsync } from '../useAsync';
import { EsqueletoPagina } from '../components/Esqueleto';

function CategoryRow({ c, season, seasonId, seasonName, onSaved }: { c: Category; season: number | null; seasonId: string; seasonName: string; onSaved: () => void }) {
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  const [f, setF] = useState({
    name: c.name, kind: c.kind as CategoryKind, active: c.active,
    minAge: num(c.minAge), maxAge: num(c.maxAge), exceptionSlots: num(c.exceptionSlots ?? 0),
    senioritySlots: num(c.senioritySlots ?? 0), seniorityYears: num(c.seniorityYears ?? 3), maxPlayers: num(c.maxPlayers),
    leagueUrl: c.leagueUrl ?? '', leagueTeam: c.leagueTeam ?? '',
  });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const toNum = (v: string) => (v.trim() === '' ? null : Number(v));
  const rule = {
    minAge: toNum(f.minAge), maxAge: toNum(f.maxAge), exceptionSlots: toNum(f.exceptionSlots) ?? 0,
    senioritySlots: toNum(f.senioritySlots) ?? 0, seniorityYears: toNum(f.seniorityYears) ?? 3,
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => {
    try {
      await api.categories.update(c.id, { name: f.name, kind: f.kind, seasonId, active: f.active, leagueUrl: f.leagueUrl, leagueTeam: f.leagueTeam,
        birthYearFrom: c.birthYearFrom, birthYearTo: c.birthYearTo, ...rule, maxPlayers: toNum(f.maxPlayers) });
      setError('');
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiFailure ? (e.code === 'datos_invalidos' ? 'La página de la liga debe ser de liganorte.cl (https://liganorte.cl/...)' : errorText(e.code)) : 'Error');
    }
  };
  // "https://liganorte.cl/homepage/super-sr-b/" → "Super Sr B"
  const serie = c.leagueUrl ? (c.leagueUrl.replace(/\/+$/, '').split('/').pop() ?? '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : null;
  const estado = c.active ? (serie ? `Serie ${serie}` : null) : `No juega en ${seasonName}`;
  return (
    <li>
      <details className="form-section">
        <summary>
          <h2>{c.name}</h2>
          <span className="muted small">{estado && <strong>{estado} · </strong>}{describeRule(rule, season)}{c.maxPlayers ? ` · máx. ${c.maxPlayers}` : ''}</span>
        </summary>
        <div className="fields">
          <label className="check full"><input type="checkbox" checked={f.active} onChange={set('active')} /> Juega en {seasonName}</label>
          {f.active && <>
            <label>Página de la serie en liganorte.cl ({seasonName})<input value={f.leagueUrl} onChange={set('leagueUrl')} inputMode="url" placeholder="https://liganorte.cl/homepage/super-sr-a/" /></label>
            <label>Nombre del equipo en la liga ({seasonName})<input value={f.leagueTeam} onChange={set('leagueTeam')} placeholder="Ej: AGUILAS SSR" /></label>
          </>}
          <label>Nombre<input value={f.name} onChange={set('name')} /></label>
          <label>Tipo<select value={f.kind} onChange={set('kind')}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Edad base (años o más)<input type="number" inputMode="numeric" value={f.minAge} onChange={set('minAge')} placeholder="Sin mínimo" /></label>
          <label>Edad máxima<input type="number" inputMode="numeric" value={f.maxAge} onChange={set('maxAge')} placeholder="Sin máximo" /></label>
          <label>Cupos de excepción (1 año menor)<input type="number" inputMode="numeric" value={f.exceptionSlots} onChange={set('exceptionSlots')} /></label>
          <label>De ellos, por antigüedad (2 años menor)<input type="number" inputMode="numeric" value={f.senioritySlots} onChange={set('senioritySlots')} /></label>
          <label>Años en el club para la antigüedad<input type="number" inputMode="numeric" value={f.seniorityYears} onChange={set('seniorityYears')} /></label>
          <label>Máximo de inscritos<input type="number" inputMode="numeric" value={f.maxPlayers} onChange={set('maxPlayers')} placeholder="Sin máximo" /></label>
          <div className="actions full" data-w><button type="button" className="btn primary" onClick={save}>Guardar</button>{saved && !error && <span className="muted small">Guardado</span>}{error && <span className="field-error">{error}</span>}</div>
        </div>
      </details>
    </li>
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
  const data = useAsync(() => Promise.all([api.categories.list(seasonId), api.seasons.list(), api.positions.list(), Promise.resolve(seasonId)]), [seasonId]);
  const [newCat, setNewCat] = useState({ name: '', kind: 'serie' as CategoryKind });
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
        <p className="muted small">Marca qué categorías juegan en {shown?.name ?? 'la temporada'} y en qué serie de la liga (una serie puede subir o bajar de un año a otro). Las reglas de edad valen para todas las temporadas y se calculan con el año de la temporada actual{season ? ` (${season})` : ''}.</p>
        {shown
          ? <ul className="plain">{categories.items.map((c) => <CategoryRow key={`${shown.id}-${c.id}`} c={c} season={season} seasonId={shown.id} seasonName={shown.name} onSaved={data.reload} />)}</ul>
          : <p className="muted">Crea una temporada para elegir sus categorías.</p>}
        <form data-w className="inline-form" onSubmit={(e) => { e.preventDefault(); guard(() => api.categories.create({ ...newCat, seasonId: shown?.id })).then(() => setNewCat({ name: '', kind: 'serie' })); }}>
          <label>Nueva categoría<input value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} placeholder="Sub-17, Escuela…" /></label>
          <label>Tipo<select value={newCat.kind} onChange={(e) => setNewCat({ ...newCat, kind: e.target.value as CategoryKind })}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <span />
          <button className="btn primary" disabled={!newCat.name.trim()}>Agregar</button>
        </form>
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
          <label>Nueva temporada (parte con las categorías y series de la actual)<input value={newSeason} onChange={(e) => setNewSeason(e.target.value)} placeholder="2028" /></label>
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
