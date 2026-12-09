import { describe, expect, it } from 'vitest';
import { displayName, shortName } from '../../src/shared/names';

describe('shortName', () => {
  it('usa primer nombre y primer apellido', () => {
    expect(shortName('Maximiliano Alejandro', 'Fernández Contreras')).toBe('Maximiliano Fernández');
  });
  it('tolera espacios y valores vacíos', () => {
    expect(shortName('  Juan ', ' Pérez  ')).toBe('Juan Pérez');
    expect(shortName('Ana', null)).toBe('Ana');
  });
});

describe('displayName', () => {
  it('usa el apodo si existe', () => {
    expect(displayName('JP', 'Juan Pablo', 'Pérez Soto')).toBe('JP');
  });
  it('sin apodo: primer nombre + inicial del primer apellido', () => {
    expect(displayName(null, 'David Ignacio', 'Araya López')).toBe('David A.');
    expect(displayName('  ', 'Iván', '')).toBe('Iván');
  });
});

describe('initialName', () => {
  it('inicial del primer nombre + primer apellido', async () => {
    const { initialName } = await import('../../src/shared/names');
    expect(initialName('Gonzalo Andrés', 'Núñez Soto')).toBe('G. Núñez');
    expect(initialName('pedro', 'Herrera')).toBe('P. Herrera');
    expect(initialName('Pedro', '')).toBe('Pedro');
  });
});
