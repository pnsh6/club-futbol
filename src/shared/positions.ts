/** Posiciones marcadas en orden de preferencia: la primera es la principal, el resto secundarias. */
export type PositionMarks = string[];

/** Tocar una posición libre la agrega al final; tocar una marcada la quita (las demás se renumeran). */
export function togglePosition(order: PositionMarks, code: string): PositionMarks {
  return order.includes(code) ? order.filter((c) => c !== code) : [...order, code];
}

export function marksFrom(primary: string | null, secondary: string[]): PositionMarks {
  return primary ? [primary, ...secondary.filter((s) => s !== primary)] : [...secondary];
}

export function marksTo(order: PositionMarks): { primaryPosition: string | null; secondaryPositions: string[] } {
  return { primaryPosition: order[0] ?? null, secondaryPositions: order.slice(1) };
}
