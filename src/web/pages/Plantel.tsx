import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { formatRut } from '../../shared/rut';
import { api, type ListFilters } from '../api';
import { FEE_LABEL, STATUS_LABEL } from '../labels';
import { AddPlayerIcon, ImportIcon, RosterIcon } from '../components/Icons';
import { useAsync } from '../useAsync';

export default function Plantel() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState<ListFilters>({});
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const catalog = useAsync(() => Promise.all([api.categories.list(), api.seasons.list(), api.positions.list()]), []);
  const list = useAsync(() => api.players.list({ ...filters, q: debounced }), [debounced, JSON.stringify(filters)]);
  const [categories, seasons, positions] = catalog.data ?? [{ items: [] }, { items: [] }, { items: [] }];
  const posName = (code: string | null) => positions.items.find((p) => p.code === code)?.name ?? '';
  const set = (k: keyof ListFilters) => (e: React.ChangeEvent<HTMLSelectElement>) => setFilters((f) => ({ ...f, [k]: e.target.value || undefined }));

  return (
    <section>
      <header className="page-head">
        <h1>Plantel</h1>
        <div className="icon-actions">
          <Link className="btn icon" to="/importar" aria-label="Importar desde Excel" title="Importar desde Excel"><ImportIcon /></Link>
          <Link className="btn icon" to="/nomina" aria-label="Nómina" title="Nómina"><RosterIcon /></Link>
          <Link className="btn icon primary" to="/jugadores/nuevo" aria-label="Nuevo jugador" title="Nuevo jugador"><AddPlayerIcon /></Link>
        </div>
      </header>
      <div className="filters">
        <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Categoría" onChange={set('categoryId')} value={filters.categoryId ?? ''}>
          <option value="">Todas las categorías</option>
          {categories.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="Temporada" onChange={set('seasonId')} value={filters.seasonId ?? ''}>
          <option value="">Temporada actual</option>
          {seasons.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Estado" onChange={set('status')} value={filters.status ?? ''}>
          <option value="">Vigentes (sin bajas)</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Cuotas" onChange={set('fee')} value={filters.fee ?? ''}>
          <option value="">Cuotas: todas</option>
          {Object.entries(FEE_LABEL).map(([k, v]) => <option key={k} value={k}>Cuotas: {v}</option>)}
        </select>
        <select aria-label="Documentos" onChange={set('docs')} value={filters.docs ?? ''}>
          <option value="">Documentos: todos</option>
          <option value="alerta">Con documentos vencidos o por vencer</option>
        </select>
      </div>
      {list.error && <p className="error">No se pudo cargar el plantel.</p>}
      {list.data && list.data.items.length === 0 && <p className="muted">No hay jugadores con esos filtros.</p>}
      <ul className="cards">
        {list.data?.items.map((p) => (
          <li key={p.id}>
            <Link to={`/jugadores/${p.id}`} className="card">
              {p.photoUrl ? <img className="avatar" src={p.photoUrl} alt="" /> : <span className="avatar placeholder" aria-hidden="true">{p.fullName[0]}</span>}
              <span className="card-body">
                <strong>{p.fullName}</strong>
                <span className="muted">{formatRut(p.rut)} · {p.age} años{p.primaryPosition ? ` · ${posName(p.primaryPosition)}` : ''}</span>
                <span className="chips">
                  {p.categories.map((c) => <span key={c.name} className={`chip ${c.role}`}>{c.name}</span>)}
                  {p.status !== 'activo' && <span className={`chip status-${p.status}`}>{STATUS_LABEL[p.status]}</span>}
                  {p.docsAlert === 'vencido' && <span className="chip danger">Docs vencidos</span>}
                  {p.docsAlert === 'por_vencer' && <span className="chip warning">Docs por vencer</span>}
                  {p.fee.status === 'atrasado' && <span className="chip danger">Cuotas atrasadas</span>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
