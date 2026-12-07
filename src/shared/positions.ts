export type PositionMark = 'principal' | 'secundaria';
export type PositionMarks = Record<string, PositionMark>;

/** Un toque: principal → secundaria → sin marcar. Una nueva principal degrada la anterior. */
export function cyclePosition(marks: PositionMarks, code: string): PositionMarks {
  const next: PositionMarks = { ...marks };
  const current = marks[code];
  if (!current) {
    for (const k of Object.keys(next)) if (next[k] === 'principal') next[k] = 'secundaria';
    next[code] = 'principal';
  } else if (current === 'principal') {
    next[code] = 'secundaria';
  } else {
    delete next[code];
  }
  return next;
}

export function marksFrom(primary: string | null, secondary: string[]): PositionMarks {
  const marks: PositionMarks = {};
  for (const s of secondary) marks[s] = 'secundaria';
  if (primary) marks[primary] = 'principal';
  return marks;
}

export function marksTo(marks: PositionMarks): { primaryPosition: string | null; secondaryPositions: string[] } {
  const primary = Object.keys(marks).find((k) => marks[k] === 'principal') ?? null;
  return { primaryPosition: primary, secondaryPositions: Object.keys(marks).filter((k) => marks[k] === 'secundaria') };
}
