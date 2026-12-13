import { useRef, useState, type FormEvent } from 'react';
import type { Me } from '../../shared/access';
import { formatRut } from '../../shared/rut';
import { api, ApiFailure, errorText } from '../api';
import { CLUB } from '../club';
import { Ocupado } from '../components/Cargando';

/** Casillas de dígitos (clave de 4 o código de 6) sobre un solo input numérico. */
function DigitBoxes({ value, onChange, length, max = length, label, autoFocus }: { value: string; onChange: (v: string) => void; length: number; max?: number; label: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className="digits" onClick={() => ref.current?.focus()}>
      {label}
      <input ref={ref} className="digits-input" inputMode="numeric" autoComplete="one-time-code" pattern="\d*" maxLength={max}
        aria-label={label} value={value} autoFocus={autoFocus} type="password"
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, max))} />
      <span className="codebox" style={{ gridTemplateColumns: `repeat(${length}, 1fr)` }} aria-hidden="true">
        {Array.from({ length }, (_, i) => <span key={i} className={i === value.length ? 'cur' : undefined}>{value[i] ? '•' : ''}</span>)}
      </span>
    </label>
  );
}

/** Formatea el RUT mientras se escribe (12.345.678-9). */
function typeRut(v: string): string {
  const clean = v.replace(/[^\dkK]/g, '').toUpperCase().slice(0, 9);
  if (clean.length < 2) return clean;
  return formatRut(`${clean.slice(0, -1)}-${clean.slice(-1)}`);
}

export default function Ingresar({ onDone }: { onDone: (needsPin: boolean, me: Me) => void }) {
  const [rut, setRut] = useState('');
  const [secret, setSecret] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const firstTime = secret.length > 4;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api.auth.login(rut, secret, remember);
      onDone(r.needsPin, r.me);
    } catch (err) {
      setError(errorText(err instanceof ApiFailure ? err.code : 'error'));
      setSecret('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <img className="login-logo" src={CLUB.logo} alt={`Escudo de ${CLUB.name}`} />
      <h1>{CLUB.name}</h1>
      <p className="sub muted">Entra con tu RUT y tu clave</p>
      <form className="panel" onSubmit={submit}>
        <label>RUT<input value={rut} onChange={(e) => setRut(typeRut(e.target.value))} autoComplete="username" inputMode="text" placeholder="12.345.678-9" autoFocus /></label>
        <DigitBoxes label={firstTime ? 'Código de 6 números' : 'Clave'} value={secret} onChange={setSecret} length={firstTime ? 6 : 4} max={6} />
        <label className="check-row"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Recordarme en este teléfono</label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn wide" disabled={busy || !rut || (secret.length !== 4 && secret.length !== 6)}><Ocupado si={busy} texto="Entrando…">Entrar</Ocupado></button>
      </form>
      <p className="login-help muted">¿Primera vez? Entra con el código que te llegó por WhatsApp.<br />¿Olvidaste tu clave? Pide un código nuevo al secretario o a Fran.</p>
    </main>
  );
}

export function CrearClave({ me, onDone }: { me: Me; onDone: (me: Me) => void }) {
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const first = me.name.split(' ')[0];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pin !== again) { setError('Las claves no son iguales'); return; }
    setBusy(true);
    setError('');
    try {
      onDone((await api.auth.setPin(pin, true)).me);
    } catch (err) {
      setError(errorText(err instanceof ApiFailure ? err.code : 'error'));
      setPin(''); setAgain('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <img className="login-logo" src={CLUB.logo} alt={`Escudo de ${CLUB.name}`} />
      <h1>Hola, {first}</h1>
      <p className="sub muted">Es tu primera vez. Crea tu clave de 4 números: es la que usarás siempre para entrar.</p>
      <form className="panel" onSubmit={submit}>
        <DigitBoxes label="Tu clave" value={pin} onChange={setPin} length={4} autoFocus />
        <DigitBoxes label="Repítela" value={again} onChange={setAgain} length={4} />
        {me.role !== 'jugador' && <p className="small muted">No sirven claves fáciles como 1234, 0000 o 1111.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn wide" disabled={busy || pin.length !== 4 || again.length !== 4}><Ocupado si={busy} texto="Guardando…">Guardar y entrar</Ocupado></button>
      </form>
    </main>
  );
}
