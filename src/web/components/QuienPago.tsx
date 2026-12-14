import { useState } from 'react';
import { useNavigate } from 'react-router';
import { searchKey } from '../../shared/search';
import { api } from '../api';
import { clp } from '../labels';
import { useAsync } from '../useAsync';
import { Sheet } from './Sheet';
import { EsqueletoLista } from './Esqueleto';

/** "¿Quién pagó?": buscador con los que deben primero; al elegir abre sus pagos con la hoja de pago lista. */
export function QuienPago({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const list = useAsync(() => api.players.list({ status: 'todos' }), []);
  const needle = searchKey(q);
  const items = (list.data?.items ?? [])
    .filter((p) => p.status !== 'baja' || p.fee.status === 'atrasado')
    .filter((p) => !needle || searchKey(`${p.fullName} ${p.rut}`).includes(needle))
    .sort((a, b) => (b.fee.amountDue ?? 0) - (a.fee.amountDue ?? 0) || a.fullName.localeCompare(b.fullName, 'es'));
  const debt = items.filter((p) => p.fee.status === 'atrasado');
  const rest = items.filter((p) => p.fee.status !== 'atrasado');
  const pick = (id: string) => { onClose(); nav(`/finanzas/jugadores/${id}?pagar=1`); };
  const row = (p: (typeof items)[number]) => {
    const cat = p.categories.find((c) => c.role === 'principal') ?? p.categories[0];
    return (
      <li key={p.id}>
        <button type="button" className="pick-row" onClick={() => pick(p.id)}>
          {p.photoUrl ? <img className="avatar sm" src={p.photoUrl} alt="" /> : <span className="avatar sm placeholder" aria-hidden="true">{p.fullName[0]}</span>}
          <span className="grow"><b>{p.shortName}</b><span className="muted small">{cat?.name ?? 'Sin categoría'}</span></span>
          {p.fee.status === 'atrasado' ? <span className="chip danger">Debe {clp(p.fee.amountDue ?? 0)}</span> : p.fee.status === 'al_dia' ? <span className="chip fee-al_dia">Al día</span> : null}
        </button>
      </li>
    );
  };
  return (
    <Sheet title="¿Quién pagó?" onClose={onClose}>
      <input type="search" aria-label="Buscar jugador" placeholder="Nombre o RUT" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="pick-list">
        {!list.data && <EsqueletoLista filas={5} />}
        {debt.length > 0 && <><h3 className="sec">Deben</h3><ul className="plain">{debt.map(row)}</ul></>}
        {rest.length > 0 && <><h3 className="sec">Al día</h3><ul className="plain">{rest.slice(0, q ? 30 : 8).map(row)}</ul></>}
        {list.data && !items.length && <p className="muted">Nadie con ese nombre o RUT.</p>}
      </div>
    </Sheet>
  );
}
