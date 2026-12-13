import FileInput from './FileInput';
import { useState } from 'react';
import type { DocumentView } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { DOC_LABEL, EXPIRY_LABEL, formatDate } from '../labels';
import { Ocupado } from './Cargando';

export function DocumentsPanel({ playerId, documents, onChange }: { playerId: string; documents: DocumentView[]; onChange: () => void }) {
  const [docType, setDocType] = useState('certificado_medico');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await api.players.uploadDocument(playerId, file, docType, expiresOn || null);
      setFile(null);
      setExpiresOn('');
      (e.target as HTMLFormElement).reset();
      onChange();
    } catch (err) {
      setError(err instanceof ApiFailure ? errorText(err.code) : 'Error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, name: string) => {
    if (!window.confirm(`¿Quitar "${name}"? El archivo se borra definitivamente.`)) return;
    try {
      await api.documents.remove(id);
      onChange();
    } catch {
      setError('No se pudo quitar el documento');
    }
  };
  return (
    <section className="panel">
      <h2>Documentos</h2>
      {documents.length === 0 && <p className="muted">Sin documentos.</p>}
      <ul className="plain">
        {documents.map((d) => (
          <li key={d.id} className="doc">
            <a href={d.url} target="_blank" rel="noreferrer">{DOC_LABEL[d.docType]}: {d.fileName}</a>
            {d.expiresOn && <span className={`chip expiry-${d.expiry}`}>{EXPIRY_LABEL[d.expiry]} · {formatDate(d.expiresOn)}</span>}
            <button data-w type="button" className="link danger" onClick={() => remove(d.id, d.fileName)} aria-label={`Quitar ${d.fileName}`}>Quitar</button>
          </li>
        ))}
      </ul>
      <form data-w className="inline-form" onSubmit={upload}>
        <label>Tipo
          <select value={docType} onChange={(e) => setDocType(e.target.value)}>
            {Object.entries(DOC_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>Vence (opcional)<input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} /></label>
        <FileInput label="Archivo" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button className="btn" disabled={!file || busy}><Ocupado si={busy} texto="Subiendo…">Subir documento</Ocupado></button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
