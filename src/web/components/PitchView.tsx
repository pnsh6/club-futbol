import type { PositionMarks } from '../../shared/positions';
import type { Position } from '../../shared/types';

type Props = { positions: Position[]; marks: PositionMarks; onTap?: (code: string) => void };

/** Cancha vertical (arco rival arriba). Cada posición marcada muestra su número de preferencia (1 = principal). */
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
        const n = marks.indexOf(p.code) + 1;
        const state = n === 0 ? 'sin marcar' : n === 1 ? '1, principal' : String(n);
        const style = { left: `${p.x}%`, top: `${p.y}%` };
        const content = (
          <>
            <span className={`dot ${n === 1 ? 'principal' : n > 1 ? 'secundaria' : 'none'}`} aria-hidden="true">{n > 0 ? n : ''}</span>
            <span className="dot-label" aria-hidden="true">{p.name}</span>
          </>
        );
        return onTap ? (
          <button key={p.code} type="button" className="pos" style={style} aria-label={`${p.name}: ${state}`} aria-pressed={n > 0} onClick={() => onTap(p.code)}>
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
