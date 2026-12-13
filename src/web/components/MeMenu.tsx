import { useState } from 'react';
import { Link } from 'react-router';
import { ROLE_LABEL, isEasyPin } from '../../shared/access';
import { ApiFailure, api, failureText } from '../api';
import { useLogout, useMe } from '../auth';
import { useToast } from '../toast';
import { LockIcon, LogoutIcon, UsersIcon } from './Icons';
import { Sheet } from './Sheet';
import { Ocupado } from './Cargando';

const only4 = (v: string) => v.replace(/\D/g, '').slice(0, 4);

function ChangePin({ onDone }: { onDone: () => void }) {
  const me = useMe();
  const toast = useToast();
  const [cur, setCur] = useState('');
  const [pin, setPin] = useState('');
  const [rep, setRep] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin !== rep) return setError('Las claves nuevas no coinciden.');
    if (me.role !== 'jugador' && isEasyPin(pin)) return setError('Esa clave es muy fácil de adivinar. Elige otra.');
    setBusy(true);
    try {
      await api.auth.changePin(cur, pin);
      toast('Clave cambiada');
      onDone();
    } catch (err) {
      setError(err instanceof ApiFailure ? failureText(err) : 'Error');
      setBusy(false);
    }
  };
  const field = (label: string, v: string, set: (s: string) => void, auto = false) => (
    <label>{label}<input type="password" inputMode="numeric" pattern="\d*" maxLength={4} autoComplete={auto ? 'current-password' : 'new-password'} value={v} onChange={(e) => set(only4(e.target.value))} autoFocus={auto} /></label>
  );
  return (
    <form className="pin-form" onSubmit={submit}>
      {field('Clave actual', cur, setCur, true)}
      {field('Clave nueva (4 números)', pin, setPin)}
      {field('Repite la clave nueva', rep, setRep)}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn wide" disabled={busy || cur.length < 4 || pin.length < 4 || rep.length < 4}><Ocupado si={busy} texto="Cambiando…">Cambiar clave</Ocupado></button>
    </form>
  );
}

/** Círculo con la inicial (arriba a la derecha): abre el menú personal con cambiar clave, usuarios y salir. */
export function MeButton() {
  const me = useMe();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState(false);
  const close = () => { setOpen(false); setPin(false); };
  return (
    <>
      <button type="button" className="me-btn" aria-label={`Menú de ${me.name}`} onClick={() => setOpen(true)}>{me.name.trim()[0]?.toUpperCase() ?? '?'}</button>
      {open && (
        <Sheet title={pin ? 'Cambiar mi clave' : me.name} onClose={close}>
          {pin ? <ChangePin onDone={close} /> : (
            <>
              <p className="muted me-role">{ROLE_LABEL[me.role]}</p>
              <ul className="plain menu-list">
                <li><button type="button" onClick={() => setPin(true)}><span className="mi"><LockIcon /></span><span>Cambiar mi clave</span></button></li>
                {me.role === 'admin' && <li><Link to="/usuarios" onClick={close}><span className="mi"><UsersIcon /></span><span>Usuarios y accesos</span></Link></li>}
                <li><button type="button" className="danger" onClick={() => { close(); logout(); }}><span className="mi"><LogoutIcon /></span><span>Salir</span></button></li>
              </ul>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
