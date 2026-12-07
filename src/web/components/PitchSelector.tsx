import { togglePosition, type PositionMarks } from '../../shared/positions';
import type { Position } from '../../shared/types';
import { Pitch } from './PitchView';

type Props = { positions: Position[]; value: PositionMarks; onChange: (v: PositionMarks) => void };

export function PitchSelector({ positions, value, onChange }: Props) {
  return (
    <div className="pitch-selector">
      <Pitch positions={positions} marks={value} onTap={(code) => onChange(togglePosition(value, code))} />
      <p className="legend">Toca las posiciones en orden de preferencia: 1 = principal, 2, 3… secundarias. Toca de nuevo para quitar.</p>
    </div>
  );
}
