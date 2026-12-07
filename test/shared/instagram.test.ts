import { describe, expect, it } from 'vitest';
import { instagramUrl, normalizeInstagram } from '../../src/shared/instagram';

describe('instagram', () => {
  it('acepta usuario, @usuario o enlace y guarda solo el usuario', () => {
    expect(normalizeInstagram('juan.perez')).toBe('juan.perez');
    expect(normalizeInstagram(' @Juan_Perez9 ')).toBe('Juan_Perez9');
    expect(normalizeInstagram('https://www.instagram.com/juan.perez/?hl=es')).toBe('juan.perez');
    expect(normalizeInstagram('instagram.com/juan.perez')).toBe('juan.perez');
  });
  it('rechaza lo que no es un usuario válido', () => {
    expect(normalizeInstagram('juan perez')).toBeNull();
    expect(normalizeInstagram('a'.repeat(31))).toBeNull();
    expect(normalizeInstagram('')).toBeNull();
  });
  it('arma el enlace al perfil', () => {
    expect(instagramUrl('juan.perez')).toBe('https://www.instagram.com/juan.perez/');
  });
});
