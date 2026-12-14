import { useState } from 'react';
import { Link } from 'react-router';
import { searchKey } from '../../shared/search';
import { api } from '../api';
import { pageAllowed, useMe } from '../auth';
import { clp, STATUS_LABEL } from '../labels';
import { useAsync } from '../useAsync';
import { SearchIcon } from './Icons';
import { Sheet } from './Sheet';
import { EsqueletoLista } from './Esqueleto';

/** Buscador de jugadores desde cualquier pantalla: lleva a la ficha o a los pagos, según lo que el perfil puede ver. */
export function Buscador({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const [q, setQ] = useState('');
  const list = useAsync(() => api.players.list({ status: 'todos' }), []);
  const ficha = pageAllowed(me.role, '/jugadores/x');
  const pagos = pageAllowed(me.role, '/finanzas/jugadores/x');
  const needle = searchKey(q);
  const items = needle
    ? (list.data?.items ?? []).filter((p) => searchKey(`${p.fullName} ${p.rut} ${p.rut.replace(/\D/g, '')}`).includes(needle)).slice(0, 30)
    : [];
  return (
    <Sheet title="Buscar jugador" onClose={onClose} top>
      <label className="search-box">
        <SearchIcon />
        <input type="search" aria-label="Buscar jugador" placeholder="Nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </label>
      <div className="pick-list">
        {!list.data && !list.error && <EsqueletoLista filas={4} />}
        {list.error && <p className="error" role="alert">No se pudo cargar el plantel.</p>}
        {list.data && needle && items.length === 0 && <p className="muted">Nadie con «{q}».</p>}
        {list.data && !needle && <p className="muted small">Escribe parte del nombre o del RUT.</p>}
        <ul className="plain">
          {items.map((p) => {
            const cat = p.categories.find((c) => c.role === 'principal') ?? p.categories[0];
            const extra = pagos && p.fee.status === 'atrasado' ? `Debe ${clp(p.fee.amountDue ?? 0)}` : p.status !== 'activo' ? STATUS_LABEL[p.status] : p.rut;
            return (
              <li key={p.id} className="find-row">
                {p.photoUrl ? <img className="avatar sm" src={p.photoUrl} alt="" /> : <span className="avatar sm placeholder" aria-hidden="true">{p.fullName[0]}</span>}
                <span className="grow"><b>{p.shortName}</b><span className="muted small">{[cat?.name ?? 'Sin categoría', extra].join(' · ')}</span></span>
                {ficha && <Link className="btn sm" to={`/jugadores/${p.id}`} onClick={onClose} aria-label={`Ficha de ${p.shortName}`}>Ficha</Link>}
                {pagos && <Link className="btn sm" to={`/finanzas/jugadores/${p.id}`} onClick={onClose} aria-label={`Pagos de ${p.shortName}`}>Pagos</Link>}
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}
