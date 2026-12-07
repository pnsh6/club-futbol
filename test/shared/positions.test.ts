import { expect, it } from 'vitest';
import { marksFrom, marksTo, togglePosition } from '../../src/shared/positions';

it('cada toque agrega la posición al final; tocar una marcada la quita y renumera', () => {
  expect(togglePosition([], 'DC')).toEqual(['DC']);
  expect(togglePosition(['DC'], 'EI')).toEqual(['DC', 'EI']);
  expect(togglePosition(['DC', 'EI', 'ED'], 'DC')).toEqual(['EI', 'ED']);
});

it('la 1 es la principal y el resto secundarias en orden', () => {
  expect(marksTo(['VM', 'VO', 'DC'])).toEqual({ primaryPosition: 'VM', secondaryPositions: ['VO', 'DC'] });
  expect(marksTo([])).toEqual({ primaryPosition: null, secondaryPositions: [] });
  expect(marksFrom('VM', ['VO', 'DC'])).toEqual(['VM', 'VO', 'DC']);
  expect(marksFrom(null, [])).toEqual([]);
});
