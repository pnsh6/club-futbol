import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { api, type ListFilters } from '../api';
import { AddPlayerIcon, FilterIcon, ImportIcon, RosterIcon } from '../components/Icons';
import { FEE_LABEL, STATUS_LABEL, missingText } from '../labels';
import { useAsync } from '../useAsync';
import { CategoryTabs, useCategory } from '../components/CategoryTabs';
import { EsqueletoLista } from '../components/Esqueleto';

export default function Plantel() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [params] = useSearchParams();
  const path = useLocation().pathname;
  const [filters, setFilters] = useState<ListFilters>(() => ({ ...(params.get('docs') === 'alerta' ? { docs: 'alerta' } : {}), ...(params.get('ficha') === 'incompleta' ? { ficha: 'incompleta' } : {}) }));
  const [showFilters, setShowFilters] = useState(() => params.get('docs') === 'alerta' || params.get('ficha') === 'incompleta');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const catalog = useAsync(() => Promise.all([api.categories.list(), api.seasons.list(), api.positions.list()]), []);
  const [categoryId, setCategoryId] = useCategory((catalog.data?.[0].items ?? []).filter((c) => c.active), true);
  const list = useAsync(() => api.players.list({ ...filters, categoryId: categoryId || undefined, q: debounced }), [debounced, JSON.stringify(filters), categoryId]);
  const [categories, seasons, positions] = catalog.data ?? [{ items: [] }, { items: [] }, { items: [] }];
  const posName = (code: string | null) => positions.items.find((p) => p.code === code)?.name ?? '';
  const set = (k: keyof ListFilters, v: string) => setFilters((f) => ({ ...f, [k]: v || undefined }));
  const extraCount = (['seasonId', 'status', 'fee', 'docs', 'ficha'] as const).filter((k) => filters[k]).length;
  const activeCats = categories.items.filter((c) => c.active);
  const count = list.data?.items.length;

  return (
    <section>
      <header className="page-head">
        <h1>{count === undefined ? 'Jugadores' : count === 1 ? '1 jugador' : `${count} jugadores`}</h1>
        <div className="icon-actions">
          <Link data-w className="btn icon" to="/importar" aria-label="Importar desde Excel" title="Importar desde Excel"><ImportIcon /></Link>
          <Link className="btn icon" to="/nomina" aria-label="Nómina" title="Nómina"><RosterIcon /></Link>
          <Link data-w className="btn icon primary" to="/jugadores/nuevo" aria-label="Nuevo jugador" title="Nuevo jugador"><AddPlayerIcon /></Link>
        </div>
      </header>

      <div className="search-row">
        <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className={`btn icon${showFilters || extraCount ? ' on' : ''}`} aria-label="Filtros" aria-expanded={showFilters} title="Filtros" onClick={() => setShowFilters((v) => !v)}>
          <FilterIcon />
          {extraCount > 0 && <span className="badge">{extraCount}</span>}
        </button>
      </div>

      <CategoryTabs cats={activeCats} value={categoryId} onChange={setCategoryId} allowAll />

      {showFilters && (
        <div className="panel filter-panel">
          <label>Temporada
            <select value={filters.seasonId ?? ''} onChange={(e) => set('seasonId', e.target.value)}>
              <option value="">Actual</option>
              {seasons.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label>Estado
            <select value={filters.status ?? ''} onChange={(e) => set('status', e.target.value)}>
              <option value="">Vigentes (sin bajas)</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Cuotas
            <select value={filters.fee ?? ''} onChange={(e) => set('fee', e.target.value)}>
              <option value="">Todas</option>
              {Object.entries(FEE_LABEL).map(([k, v]) => <option key={k} value={k}>{v[0].toUpperCase() + v.slice(1)}</option>)}
            </select>
          </label>
          <label>Documentos
            <select value={filters.docs ?? ''} onChange={(e) => set('docs', e.target.value)}>
              <option value="">Todos</option>
              <option value="alerta">Vencidos o por vencer</option>
            </select>
          </label>
          <label>Ficha
            <select value={filters.ficha ?? ''} onChange={(e) => set('ficha', e.target.value)}>
              <option value="">Todas</option>
              <option value="incompleta">Incompletas</option>
            </select>
          </label>
          {extraCount > 0 && <button type="button" className="link" onClick={() => setFilters({})}>Limpiar filtros</button>}
        </div>
      )}

      {list.error && <p className="error">No se pudo cargar el plantel.</p>}
      {!list.data && !list.error && <EsqueletoLista texto="Cargando jugadores…" />}
      {list.data && list.data.items.length === 0 && (
        <div className="empty">
          <p>{debounced || extraCount || categoryId ? 'No hay jugadores con esos filtros.' : 'Aún no hay jugadores.'}</p>
          {!debounced && !extraCount && !categoryId && <Link data-w className="btn primary" to="/jugadores/nuevo">Agregar el primero</Link>}
        </div>
      )}
      <ul className="cards">
        {list.data?.items.map((p) => {
          const principal = p.categories.find((c) => c.role === 'principal');
          const extra = p.categories.length - (principal ? 1 : 0);
          return (
            <li key={p.id}>
              <Link to={`/jugadores/${p.id}`} className={`card${path.startsWith(`/jugadores/${p.id}`) ? ' current' : ''}`}>
                {p.photoUrl ? <img className="avatar" src={p.photoUrl} alt="" /> : <span className="avatar placeholder" aria-hidden="true">{p.fullName[0]}</span>}
                <span className="card-body">
                  <strong title={p.fullName}>{p.shortName}</strong>
                  <span className="muted small">{[posName(p.primaryPosition), `${p.age} años`, principal && `${principal.name}${extra ? ` +${extra}` : ''}`].filter(Boolean).join(' · ')}</span>
                  {filters.ficha && !!p.missing?.length && <span className="muted small">Falta {missingText(p.missing)}</span>}
                </span>
                <span className="card-flags">
                  {p.status !== 'activo' && <span className={`chip status-${p.status}`}>{STATUS_LABEL[p.status]}</span>}
                  {p.docsAlert === 'vencido' && <span className="chip danger">Docs vencidos</span>}
                  {p.docsAlert === 'por_vencer' && <span className="chip warning">Docs por vencer</span>}
                  {p.fee.status === 'atrasado' && <span className="chip danger">Cuota atrasada</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
