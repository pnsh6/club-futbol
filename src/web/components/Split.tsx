import { useEffect, useState, type ReactNode } from 'react';

const WIDE = '(min-width: 1100px)';

/** true en pantallas anchas (computador). */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia(WIDE);
    const on = () => setWide(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return wide;
}

/** En el computador: lista a la izquierda y detalle a la derecha. En el celular: solo el detalle (o la lista). */
export function Split({ list, children, empty }: { list: ReactNode; children?: ReactNode; empty?: string }) {
  const wide = useWide();
  if (!wide) return <>{children ?? list}</>;
  return (
    <div className="split">
      <aside className="split-list">{list}</aside>
      <div className="split-detail">{children ?? <div className="panel split-empty"><p className="muted">{empty}</p></div>}</div>
    </div>
  );
}
