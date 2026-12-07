import type { PositionMarks } from '../../shared/positions';
import type { Position } from '../../shared/types';

export const MARK_LABEL = { principal: 'principal', secundaria: 'secundaria' } as const;

type Props = { positions: Position[]; marks: PositionMarks; onTap?: (code: string) => void };

/** Cancha vertical (arco rival arriba). Con onTap cada posición es un botón. */
export function Pitch({ positions, marks, onTap }: Props) {
  return (
    <div className="pitch">
      <svg viewBox="0 0 100 140" className="pitch-lines" aria-hidden="true">
        <rect x="1" y="1" width="98" height="138" rx="2" />
        <line x1="1" y1="70" x2="99" y2="70" />
        <circle cx="50" cy="70" r="11" />
        <rect x="25" y="1" width="50" height="20" />
        <rect x="25" y="119" width="50" height="20" />
      </svg>
      {positions.filter((p) => p.active).map((p) => {
        const mark = marks[p.code];
        const state = mark ? MARK_LABEL[mark] : 'sin marcar';
        const style = { left: `${p.x}%`, top: `${p.y}%` };
        const content = (
          <>
            <span className={`dot ${mark ?? 'none'}`} />
            <span className="dot-label">{p.name}</span>
          </>
        );
        return onTap ? (
          <button key={p.code} type="button" className="pos" style={style} aria-label={`${p.name}: ${state}`} aria-pressed={!!mark} onClick={() => onTap(p.code)}>
            {content}
          </button>
        ) : (
          <span key={p.code} className="pos" style={style} role="img" aria-label={`${p.name}: ${state}`}>
            {content}
          </span>
        );
      })}
    </div>
  );
}

export function PitchView({ positions, marks }: { positions: Position[]; marks: PositionMarks }) {
  return <Pitch positions={positions} marks={marks} />;
}
