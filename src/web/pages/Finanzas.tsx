import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { todayInChile } from '../../shared/dates';
import { api } from '../api';
import FeeConfigPanel from '../components/FeeConfigPanel';
import FeesCard from '../components/FeesCard';
import { clp } from '../labels';
import { useAsync } from '../useAsync';

/** Finanzas > Jugadores: condición de cuotas de cada jugador, con acceso a sus pagos. */
export function FinanzasJugadores() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const list = useAsync(() => api.players.list({ q: debounced, fee: onlyDebtors ? 'atrasado' : undefined }), [debounced, onlyDebtors]);
  const items = list.data?.items ?? [];

  return (
    <section>
      <div className="search-row">
        <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="panel">
        <label className="check"><input type="checkbox" checked={onlyDebtors} onChange={(e) => setOnlyDebtors(e.target.checked)} /> Solo deudores</label>
        {list.data && items.length === 0 ? (
          <p className="muted">{onlyDebtors ? 'Nadie tiene cuotas atrasadas.' : 'No hay jugadores.'}</p>
        ) : (
          <ul className="plain fee-rows" aria-label="Jugadores">
            {items.map((p) => {
              const principal = p.categories.find((c) => c.role === 'principal') ?? p.categories[0];
              return (
                <li key={p.id}>
                  <Link to={`/finanzas/jugadores/${p.id}`}>
                    <strong>{p.fullName}</strong>
                    <span className="muted small">{principal?.name ?? 'Sin categoría'}</span>
                  </Link>
                  {p.fee.status === 'atrasado' ? <span className="chip danger">Debe {clp(p.fee.amountDue ?? 0)}</span>
                    : p.fee.status === 'al_dia' ? <span className="chip fee-al_dia">Al día</span>
                    : <span className="chip">Sin información</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Finanzas > pagos de un jugador: meses, registrar pago, sin cobro, monto diferenciado. */
export function FinanzasJugador() {
  const { id = '' } = useParams();
  const detail = useAsync(() => api.players.get(id), [id]);
  const p = detail.data?.player;
  const principal = detail.data?.enrollments.current.find((e) => e.role === 'principal');
  return (
    <section>
      <header className="page-head">
        <div>
          <h1>{p ? `${p.firstNames} ${p.lastNames}` : 'Jugador'}</h1>
          {principal && <p className="muted small">{principal.categoryName}</p>}
        </div>
        <Link className="btn" to="/finanzas/jugadores">Volver</Link>
      </header>
      <FeesCard playerId={id} today={todayInChile()} />
    </section>
  );
}

/** Finanzas > Configuración: calendario y montos de la temporada vigente. */
export function FinanzasConfiguracion() {
  const seasons = useAsync(() => api.seasons.list(), []);
  if (!seasons.data) return <p className="muted">Cargando…</p>;
  const current = seasons.data.items.find((s) => s.isCurrent);
  if (!current) return <p className="muted">No hay una temporada actual. Márcala en Administración &gt; Categorías.</p>;
  return <FeeConfigPanel seasonId={current.id} seasonName={current.name} />;
}
