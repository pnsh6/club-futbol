import { expect, it } from 'vitest';
import { cyclePosition } from '../../src/shared/positions';

it('cicla marcas de posición', () => {
  expect(cyclePosition({}, 'DC')).toEqual({ DC: 'principal' });
  expect(cyclePosition({ DC: 'principal' }, 'DC')).toEqual({ DC: 'secundaria' });
  expect(cyclePosition({ DC: 'secundaria' }, 'DC')).toEqual({});
  expect(cyclePosition({ DC: 'principal' }, 'EI')).toEqual({ DC: 'secundaria', EI: 'principal' });
});
