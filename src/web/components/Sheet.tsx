import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Hoja que sube desde abajo sobre la pantalla (en computador, centrada). Se cierra tocando fuera o con Escape. */
export function Sheet({ title, onClose, children, top = false }: { title: string; onClose: () => void; children: ReactNode; top?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [onClose]);
  // En el body: la cabecera de vidrio (backdrop-filter) atraparía una capa fija dentro de ella.
  return createPortal(
    <div className="sheet-wrap" onClick={onClose}>
      <div className={`sheet${top ? ' top' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        {!top && <div className="grab" aria-hidden="true" />}
        <div className="sheet-head"><h2>{title}</h2><button type="button" className="link" onClick={onClose} aria-label="Cerrar">✕</button></div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
