import { Children, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Partidos que se deslizan de lado. Parte centrado en `start`; `mark` es el punto que queda señalado (el próximo). */
export function Carrusel({ start, mark, children, className = '' }: { start: number; mark: number; children: ReactNode; className?: string }) {
  const count = Children.count(children);
  const [at, setAt] = useState(start);
  const ref = useRef<HTMLDivElement>(null);
  const go = (i: number, smooth = true) => {
    const c = ref.current;
    const k = c?.children[i] as HTMLElement | undefined;
    if (c && k) c.scrollTo?.({ left: k.offsetLeft - c.offsetLeft - (c.clientWidth - k.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
    setAt(i);
  };
  useLayoutEffect(() => { go(start, false); }, [start, count]); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const c = ref.current; if (!c) return;
    const mid = c.scrollLeft + c.clientWidth / 2;
    let best = 0, dist = Infinity;
    (Array.from(c.children) as HTMLElement[]).forEach((k, i) => { const d = Math.abs(k.offsetLeft - c.offsetLeft + k.clientWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
    setAt(best);
  };
  return (
    <div className={`mcar-wrap ${className}`}>
      <div className="mcar" ref={ref} onScroll={onScroll}>{children}</div>
      {count > 1 && (
        <div className="mcar-nav">
          <button type="button" className="link" aria-label="Partido anterior" disabled={at <= 0} onClick={() => go(at - 1)}>‹</button>
          <div className="dots" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} className={i === at ? 'on' : i === mark ? 'nx' : ''} />)}</div>
          <button type="button" className="link" aria-label="Partido siguiente" disabled={at >= count - 1} onClick={() => go(at + 1)}>›</button>
        </div>
      )}
    </div>
  );
}
