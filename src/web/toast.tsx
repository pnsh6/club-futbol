import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type Toast = { id: number; text: string; tone: 'ok' | 'bad'; undo?: () => Promise<unknown> | void };
type Show = (text: string, opts?: { tone?: 'ok' | 'bad'; undo?: () => Promise<unknown> | void }) => void;

const ToastContext = createContext<Show>(() => {});

/** Aviso corto abajo de la pantalla después de guardar: "Pago registrado", con "Deshacer" cuando se puede. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback<Show>((text, opts) => {
    clearTimeout(timer.current);
    setT({ id: Date.now(), text, tone: opts?.tone ?? 'ok', undo: opts?.undo });
  }, []);
  useEffect(() => {
    if (!t) return;
    timer.current = setTimeout(() => setT(null), t.undo ? 6000 : 4000);
    return () => clearTimeout(timer.current);
  }, [t]);
  const undo = async () => {
    const fn = t?.undo;
    setT(null);
    try { await fn?.(); show('Listo, se deshizo.'); } catch { show('No se pudo deshacer.', { tone: 'bad' }); }
  };
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-zone" aria-live="polite">
        {t && (
          <div key={t.id} className={`toast ${t.tone}`} role="status">
            <span className="tdot" aria-hidden="true">{t.tone === 'ok' ? '✓' : '!'}</span>
            <span className="ttext">{t.text}</span>
            {t.undo && <button type="button" onClick={undo}>Deshacer</button>}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
