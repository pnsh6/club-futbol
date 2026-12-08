import { useEffect, useState } from 'react';
import { MONTH_LONG } from '../../shared/fees';
import { ApiFailure, api, errorText } from '../api';
import { useAsync } from '../useAsync';

const MONTHS = MONTH_LONG.slice(1).map((name, i) => ({ value: i + 1, name: name[0].toUpperCase() + name.slice(1) }));

type Form = { startMonth: string; endMonth: string; dueDay: string; rates: Record<string, string> };

/** Calendario de cuotas y monto mensual por categoría de una temporada. */
export default function FeeConfigPanel({ seasonId, seasonName }: { seasonId: string; seasonName: string }) {
  const data = useAsync(() => api.fees.config(seasonId), [seasonId]);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const c = data.data;
    if (!c) return;
    setForm({
      startMonth: String(c.settings.startMonth), endMonth: String(c.settings.endMonth), dueDay: String(c.settings.dueDay),
      rates: Object.fromEntries(c.rates.map((r) => [r.categoryId, r.monthlyAmount === null ? '' : String(r.monthlyAmount)])),
    });
  }, [data.data]);

  if (!data.data || !form) return <p className="muted">Cargando…</p>;
  const config = data.data;
  const set = (patch: Partial<Form>) => { setForm({ ...form, ...patch }); setSaved(false); };

  const save = async () => {
    try {
      await api.fees.saveConfig({
        seasonId,
        settings: { startMonth: Number(form.startMonth), endMonth: Number(form.endMonth), dueDay: Number(form.dueDay) },
        rates: config.rates.map((r) => {
          const v = form.rates[r.categoryId] ?? '';
          return { categoryId: r.categoryId, monthlyAmount: v === '' ? null : Number(v) };
        }),
      });
      setError('');
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiFailure ? errorText(e.code) : 'Error');
    }
  };

  return (
    <div className="panel fee-config">
      <h2>Cuotas {seasonName}</h2>
      <p className="muted small">Cuota mensual por categoría. Un mes queda atrasado al día siguiente del plazo.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="fee-calendar">
        <label>Desde
          <select value={form.startMonth} onChange={(e) => set({ startMonth: e.target.value })}>
            {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.name}</option>)}
          </select>
        </label>
        <label>Hasta
          <select value={form.endMonth} onChange={(e) => set({ endMonth: e.target.value })}>
            {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.name}</option>)}
          </select>
        </label>
        <label>Plazo hasta el día
          <input type="number" min={1} max={28} inputMode="numeric" value={form.dueDay} onChange={(e) => set({ dueDay: e.target.value })} />
        </label>
      </div>
      <ul className="plain fee-rates">
        {config.rates.map((r) => (
          <li key={r.categoryId}>
            <span>{r.categoryName}</span>
            <span className="money-input">
              <span aria-hidden="true">$</span>
              <input
                aria-label={r.categoryName}
                inputMode="numeric"
                placeholder="Sin monto"
                value={form.rates[r.categoryId] ?? ''}
                onChange={(e) => set({ rates: { ...form.rates, [r.categoryId]: e.target.value.replace(/\D/g, '') } })}
              />
            </span>
          </li>
        ))}
      </ul>
      <div className="actions">
        {saved && <span className="muted small">Guardado</span>}
        <button type="button" className="btn primary" onClick={save}>Guardar cuotas</button>
      </div>
    </div>
  );
}
