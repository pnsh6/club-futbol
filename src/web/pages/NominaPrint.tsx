import { useEffect, useState } from 'react';
import { formatRut } from '../../shared/rut';
import type { RosterResponse } from '../../shared/types';
import { api } from '../api';
import { formatDate } from '../labels';
import { downloadRoster } from '../lib/xlsx';
import { useAsync } from '../useAsync';
import { EsqueletoLista } from '../components/Esqueleto';

export default function Nomina() {
  const catalog = useAsync(() => Promise.all([api.categories.list(), api.seasons.list()]), []);
  const [categoryId, setCategoryId] = useState('');
  const [seasonId, setSeasonId] = useState('');
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, seasons] = catalog.data ?? [{ items: [] }, { items: [] }];

  useEffect(() => {
    if (!categoryId && categories.items[0]) setCategoryId(categories.items[0].id);
  }, [categories.items, categoryId]);
  useEffect(() => {
    if (!categoryId) return;
    setLoading(true);
    api.rosters.get(categoryId, seasonId || undefined).then(setRoster, () => setRoster(null)).finally(() => setLoading(false));
  }, [categoryId, seasonId]);

  return (
    <section>
      <header className="page-head no-print">
        <h1>Nómina</h1>
        <div className="actions">
          <button type="button" className="btn" disabled={!roster} onClick={() => roster && downloadRoster(roster)}>Descargar Excel</button>
          <button type="button" className="btn primary" disabled={!roster} onClick={() => window.print()}>PDF / Imprimir</button>
        </div>
      </header>
      <div className="filters no-print" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <select aria-label="Categoría" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="Temporada" value={seasonId} onChange={(e) => setSeasonId(e.target.value)}>
          <option value="">Temporada actual</option>
          {seasons.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      {(catalog.loading || (categoryId && loading)) && !roster && <EsqueletoLista foto={false} texto="Cargando nómina…" />}
      {roster && (
        <div className="panel">
          <h2>Nómina {roster.category.name} · Temporada {roster.season.name}</h2>
          {roster.rows.length === 0 ? <p className="muted">No hay jugadores habilitados en esta categoría.</p> : (
            <table>
              <thead><tr><th>N° inscripción</th><th>Nombre</th><th>RUT</th><th>Nacimiento</th><th>Tipo</th></tr></thead>
              <tbody>
                {roster.rows.map((r) => (
                  <tr key={r.rut}><td>{r.shirtNumber ?? ''}</td><td>{r.fullName}</td><td>{formatRut(r.rut)}</td><td>{formatDate(r.birthDate)}</td><td>{r.role === 'principal' ? 'Principal' : 'Adicional'}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
