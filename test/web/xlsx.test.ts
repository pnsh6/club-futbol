import { describe, expect, it } from 'vitest';
import { TEMPLATE_HEADERS, rosterToSheet, sheetToImportRows } from '../../src/web/lib/xlsx';
import { POSITIONS } from './mock-api';

describe('Excel', () => {
  it('lee filas de la plantilla con distintos formatos de fecha y posición', () => {
    const data = [
      TEMPLATE_HEADERS,
      ['12.345.678-5', 'Juan', 'Pérez', 39423, '01-03-2024', 912345678, 'j@x.cl', 'Delantero centro', null, null, null],
      ['11.111.111-1', 'Ana', 'Soto', '07-12-2007', new Date(Date.UTC(2024, 2, 1)), '', '', 'EI', 'María', '+569', 'Madre'],
      [null, null, null, null, null, null, null, null, null, null, null],
    ];
    const rows = sheetToImportRows(data as unknown[][], POSITIONS);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ rut: '12.345.678-5', firstNames: 'Juan', birthDate: '2007-12-07', joinedOn: '2024-03-01', phone: '912345678', primaryPosition: 'DC' });
    expect(rows[0].sourceRow).toBe(2);
    expect(rows[1].sourceRow).toBe(3);
    expect(rows[1]).toMatchObject({ birthDate: '2007-12-07', joinedOn: '2024-03-01', primaryPosition: 'EI', guardianName: 'María', guardianRelation: 'Madre' });
  });

  it('acepta columnas en otro orden según el encabezado', () => {
    const rows = sheetToImportRows([['Apellidos', 'Nombres', 'RUT', 'Fecha de nacimiento', 'Fecha de ingreso'], ['Pérez', 'Juan', '12345678-5', '2007-12-07', '2024-03-01']], POSITIONS);
    expect(rows[0]).toMatchObject({ lastNames: 'Pérez', firstNames: 'Juan', rut: '12345678-5' });
  });

  it('arma la hoja de nómina', () => {
    const sheet = rosterToSheet({
      category: { id: 'c', name: 'Primera adulta' }, season: { id: 's', name: '2027' },
      rows: [{ fullName: 'Ana Zapata', rut: '12345678-5', birthDate: '1998-04-10', leagueRegistrationNo: 'A-1', shirtNumber: 9, role: 'principal' }],
    });
    expect(sheet[0][0]).toBe('Nómina Primera adulta · Temporada 2027');
    expect(sheet[2]).toEqual(['Dorsal', 'Nombre', 'RUT', 'Fecha de nacimiento', 'N° inscripción', 'Tipo']);
    expect(sheet[3]).toEqual([9, 'Ana Zapata', '12.345.678-5', '10-04-1998', 'A-1', 'Principal']);
  });
});
