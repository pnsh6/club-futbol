import { useState } from 'react';
import { api, ApiFailure, errorText, type AccessCode } from '../api';
import { CodeCard } from '../pages/Usuarios';
import { useAsync } from '../useAsync';

const STATE_TEXT = {
  sin_acceso: 'Sin acceso a la app.',
  pendiente: 'Tiene código, pero aún no entra.',
  activo: 'Entra con su RUT y su clave.',
  staff: 'Entra a la app con su perfil de staff.',
} as const;

/** Ficha (solo super usuario): dar, reenviar o quitar el acceso del jugador a la app. */
export default function AccessPanel({ playerId, inactive }: { playerId: string; inactive: boolean }) {
  const res = useAsync(() => api.users.playerAccess(playerId), [playerId]);
  const [code, setCode] = useState<AccessCode | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); res.reload(); } catch (e) { setError(errorText(e instanceof ApiFailure ? e.code : 'error')); } finally { setBusy(false); }
  };
  const s = res.data?.state;
  return (
    <section className="panel" aria-label="Acceso a la app">
      <h2 style={{ margin: 0 }}>Acceso a la app</h2>
      {s && <p className="muted" style={{ margin: 0 }}>{STATE_TEXT[s]}</p>}
      {code && <CodeCard c={code} onClose={() => setCode(null)} />}
      {!code && s && s !== 'staff' && !inactive && (
        <div className="actions">
          <button className="btn" disabled={busy} onClick={() => run(async () => setCode(await api.users.grantPlayer(playerId)))}>
            {s === 'sin_acceso' ? 'Dar acceso a la app' : 'Enviar código nuevo'}
          </button>
          {s !== 'sin_acceso' && <button className="btn" disabled={busy} onClick={() => run(() => api.users.revokePlayer(playerId).then(() => undefined))}>Quitar acceso</button>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
