import { describe, expect, it } from 'vitest';
import { availabilityOpen, formationName, mondayOf, parseLines, planMessage, resizeSlots, slotPositions, validLines } from '../../src/shared/formations';

describe('formaciones', () => {
  it('lee y valida líneas personalizadas', () => {
    expect(parseLines('1-3-2-1-2-2')).toEqual([1, 3, 2, 1, 2, 2]);
    expect(parseLines('2-4-4')).toBeNull();
    expect(parseLines('1-6-6')).toBeNull();
    expect(validLines([1, 4, 4, 2])).toBe(true);
    expect(validLines([1])).toBe(false);
  });
  it('nombre corto para presets', () => {
    expect(formationName([1, 4, 4, 2])).toBe('4-4-2');
    expect(formationName([1, 3, 2, 1, 2, 2])).toBe('1-3-2-1-2-2');
  });
  it('reparte puestos por línea, arquero abajo y delanteros arriba', () => {
    const s = slotPositions([1, 3, 2, 1, 2, 2]);
    expect(s).toHaveLength(11);
    expect(s[0]).toEqual({ x: 50, y: 88, line: 0 });
    expect(s.slice(1, 4).map((p) => p.x)).toEqual([25, 50, 75]);
    expect(s[10].y).toBe(14);
    expect(new Set(s.map((p) => p.y)).size).toBe(6);
  });
  it('al cambiar de formación conserva el orden y suelta los que sobran', () => {
    expect(resizeSlots(['a', 'b', null, 'c'], 2)).toEqual({ slots: ['a', 'b'], dropped: ['c'] });
    expect(resizeSlots(['a'], 3)).toEqual({ slots: ['a', null, null], dropped: [] });
  });
  it('mensaje por línea y banca, sin estrategia', () => {
    const names: Record<string, string> = { g: 'Barraza', d: 'Rojas', f: 'Núñez', b: 'Leiva' };
    const m = planMessage({ rival: 'Judiciales', date: '2026-12-12', lines: [1, 2, 1], slots: ['g', 'd', null, 'f'], bench: ['b'], nameOf: (id) => names[id] });
    expect(m).toBe('⚽ Formación 1-2-1 vs Judiciales (12/12)\n\n🥅 Barraza\n1. Rojas · —\n2. Núñez\n\nBanca: Leiva');
  });
  it('disponibilidad desde el lunes de la semana del partido', () => {
    expect(mondayOf('2026-12-12')).toBe('2026-12-07');
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(availabilityOpen('2026-12-10', '2026-12-19')).toBe(false);
    expect(availabilityOpen('2026-12-14', '2026-12-19')).toBe(true);
  });
});

import { tableWindow } from '../../src/shared/league';
it('ventana de 5 equipos alrededor del nuestro', () => {
  const r = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  expect(tableWindow(r, 0)).toEqual([1, 2, 3, 4, 5]);
  expect(tableWindow(r, 1)).toEqual([1, 2, 3, 4, 5]);
  expect(tableWindow(r, 5)).toEqual([4, 5, 6, 7, 8]);
  expect(tableWindow(r, 11)).toEqual([8, 9, 10, 11, 12]);
  expect(tableWindow([1, 2, 3], 2)).toEqual([1, 2, 3]);
});
