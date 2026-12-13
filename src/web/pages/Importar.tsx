import FileInput from '../components/FileInput';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { ImportResult, ImportRow } from '../../shared/types';
import { api, errorText } from '../api';
import { downloadTemplate, readImportFile } from '../lib/xlsx';
import { useAsync } from '../useAsync';
import { Cargando, Ocupado } from '../components/Cargando';

const FIELD_LABEL: Record<string, string> = {
  rut: 'RUT', firstNames: 'Nombres', lastNames: 'Apellidos', birthDate: 'Fecha de nacimiento', joinedOn: 'Fecha de ingreso',
  guardians: 'Apoderado', primaryPosition: 'Posición', email: 'Correo', phone: 'Teléfono',
};

export default function Importar() {
  const navigate = useNavigate();
  const positions = useAsync(() => api.positions.list(), []);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [check, setCheck] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      const parsed = await readImportFile(file, positions.data?.items ?? []);
      setRows(parsed);
      setCheck(await api.import.run(parsed, true));
    } catch {
      setMessage('No se pudo leer el archivo. Usa la plantilla en formato .xlsx.');
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    setBusy(true);
    setMessage('');
    try {
      const r = await api.import.run(rows, false);
      if (r.ok) navigate('/plantel');
      else setCheck(r);
    } catch {
      setMessage('No se pudo importar. Revisa el archivo e intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <header className="page-head"><h1>Importar plantel desde Excel</h1></header>
      <div className="panel">
        <p>Descarga la plantilla, completa una fila por jugador y súbela. Antes de guardar se revisa todo; si una fila tiene errores, no se importa nada.</p>
        <div className="actions"><button type="button" className="btn" onClick={() => downloadTemplate()}>Descargar plantilla</button></div>
        <FileInput label="Archivo Excel" accept=".xlsx" onChange={onFile} disabled={busy} />
        {busy && !check && <Cargando chico texto="Revisando el archivo…" />}
        {message && <p className="error">{message}</p>}
      </div>
      {check && (
        <div className="panel">
          <h2>{rows.length} filas leídas</h2>
          {check.errors.length === 0 ? <p>Todo correcto.</p> : (
            <ul className="plain">
              {check.errors.map((e, i) => (
                <li key={i} className="error">Fila {e.row} del Excel · {FIELD_LABEL[e.field] ?? e.field}: {errorText(e.error)}</li>
              ))}
            </ul>
          )}
          <table>
            <thead><tr><th>Fila</th><th>RUT</th><th>Nombre</th><th>Nacimiento</th><th>Ingreso</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{r.sourceRow ?? i + 2}</td><td>{r.rut}</td><td>{r.firstNames} {r.lastNames}</td><td>{r.birthDate}</td><td>{r.joinedOn}</td></tr>)}</tbody>
          </table>
          <div className="actions">
            <button type="button" className="btn primary" disabled={busy || check.errors.length > 0 || rows.length === 0} onClick={doImport}><Ocupado si={busy} texto="Importando…">Importar {rows.length} jugadores</Ocupado></button>
          </div>
        </div>
      )}
    </section>
  );
}
