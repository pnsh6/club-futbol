import { useState } from 'react';
import type { Category, CategoryKind, Position } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { KIND_LABEL } from '../labels';
import { useAsync } from '../useAsync';

function CategoryRow({ c, onSaved }: { c: Category; onSaved: () => void }) {
  const [name, setName] = useState(c.name);
  const [kind, setKind] = useState<CategoryKind>(c.kind);
  const [from, setFrom] = useState(c.birthYearFrom?.toString() ?? '');
  const [to, setTo] = useState(c.birthYearTo?.toString() ?? '');
  const [active, setActive] = useState(c.active);
  const [error, setError] = useState('');
  const save = async () => {
    try {
      await api.categories.update(c.id, { name, kind, birthYearFrom: from ? Number(from) : null, birthYearTo: to ? Number(to) : null, active });
      setError('');
      onSaved();
    } catch (e) {
      setError(e instanceof ApiFailure ? errorText(e.code) : 'Error');
    }
  };
  return (
    <tr>
      <td><input aria-label="Nombre" value={name} onChange={(e) => setName(e.target.value)} /></td>
      <td><select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as CategoryKind)}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
      <td><input aria-label="Desde año" type="number" value={from} onChange={(e) => setFrom(e.target.value)} /></td>
      <td><input aria-label="Hasta año" type="number" value={to} onChange={(e) => setTo(e.target.value)} /></td>
      <td><input aria-label="Activa" type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /></td>
      <td><button type="button" className="btn" onClick={save}>Guardar</button>{error && <span className="field-error">{error}</span>}</td>
    </tr>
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
      <td><button type="button" className="btn" onClick={async () => { await api.positions.update(p.code, { name, active }); onSaved(); }}>Guardar</button></td>
    </tr>
  );
}

export default function Catalogo() {
  const data = useAsync(() => Promise.all([api.categories.list(), api.seasons.list(), api.positions.list()]), []);
  const [newCat, setNewCat] = useState({ name: '', kind: 'serie' as CategoryKind });
  const [newSeason, setNewSeason] = useState('');
  const [error, setError] = useState('');
  if (!data.data) return <p className="muted">Cargando…</p>;
  const [categories, seasons, positions] = data.data;
  const guard = async (fn: () => Promise<unknown>) => {
    try { await fn(); setError(''); data.reload(); } catch (e) { setError(e instanceof ApiFailure ? errorText(e.code) : 'Error'); }
  };

  return (
    <section>
      <header className="page-head"><h1>Categorías, temporadas y posiciones</h1></header>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="panel">
        <h2>Categorías</h2>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Nombre</th><th>Tipo</th><th>Desde año</th><th>Hasta año</th><th>Activa</th><th></th></tr></thead>
            <tbody>{categories.items.map((c) => <CategoryRow key={c.id} c={c} onSaved={data.reload} />)}</tbody>
          </table>
        </div>
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); guard(() => api.categories.create(newCat)).then(() => setNewCat({ name: '', kind: 'serie' })); }}>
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
              {s.isCurrent ? <span className="chip principal">Actual</span> : <button type="button" className="link" onClick={() => guard(() => api.seasons.makeCurrent(s.id))}>Marcar como actual</button>}
            </li>
          ))}
        </ul>
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); guard(() => api.seasons.create(newSeason)).then(() => setNewSeason('')); }}>
          <label>Nueva temporada<input value={newSeason} onChange={(e) => setNewSeason(e.target.value)} placeholder="2028" /></label>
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
