import { describe, expect, it } from 'vitest';
import { shortName } from '../../src/shared/names';

describe('shortName', () => {
  it('usa primer nombre y primer apellido', () => {
    expect(shortName('Maximiliano Alejandro', 'Fernández Contreras')).toBe('Maximiliano Fernández');
  });
  it('tolera espacios y valores vacíos', () => {
    expect(shortName('  Juan ', ' Pérez  ')).toBe('Juan Pérez');
    expect(shortName('Ana', null)).toBe('Ana');
  });
});
