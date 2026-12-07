import { cyclePosition, type PositionMarks } from '../../shared/positions';
import type { Position } from '../../shared/types';
import { Pitch } from './PitchView';

type Props = { positions: Position[]; value: PositionMarks; onChange: (v: PositionMarks) => void };

export function PitchSelector({ positions, value, onChange }: Props) {
  return (
    <div className="pitch-selector">
      <Pitch positions={positions} marks={value} onTap={(code) => onChange(cyclePosition(value, code))} />
      <p className="legend">1 toque: principal · 2 toques: secundaria · 3 toques: se quita</p>
    </div>
  );
}
