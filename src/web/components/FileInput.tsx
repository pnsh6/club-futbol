import { useState, type ChangeEvent } from 'react';

/** Selector de archivo con el botón único de la app y textos en español (en vez del control del navegador). */
export default function FileInput({ label, className, accept, onChange, disabled, text = 'Elegir archivo' }: {
  label: string;
  className?: string;
  accept?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  text?: string;
}) {
  const [name, setName] = useState<string | null>(null);
  return (
    <label className={className}>
      {label}
      <span className={`file-pick${disabled ? ' disabled' : ''}`}>
      <input
        type="file"
        aria-label={label}
        accept={accept}
        disabled={disabled}
        onChange={(e) => { setName(e.target.files?.[0]?.name ?? null); onChange(e); }}
      />
      <span className="btn" aria-hidden="true">{text}</span>
      <span className="file-name muted small">{name ?? 'Ningún archivo elegido'}</span>
      </span>
    </label>
  );
}
