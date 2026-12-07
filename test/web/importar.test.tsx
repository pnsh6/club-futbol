import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import * as xlsx from '../../src/web/lib/xlsx';
import Importar from '../../src/web/pages/Importar';
import { POSITIONS, mockApi, renderAt } from './mock-api';

it('muestra errores por fila y bloquea importar', async () => {
  vi.spyOn(xlsx, 'readImportFile').mockResolvedValue([
    { rut: '12345678-5', firstNames: 'Juan', lastNames: 'Pérez', birthDate: '1998-01-01', joinedOn: '2024-01-01' },
    { rut: 'malo', firstNames: 'Ana', lastNames: 'Soto', birthDate: '1998-01-01', joinedOn: '2024-01-01' },
  ]);
  const fetch = mockApi({
    'GET /api/positions': { items: POSITIONS },
    'POST /api/import': { ok: false, errors: [{ row: 2, field: 'rut', error: 'rut_invalido' }], created: 0 },
  });
  renderAt('/importar', '/importar', <Importar />);
  const input = await screen.findByLabelText('Archivo Excel');
  await userEvent.upload(input, new File(['x'], 'plantel.xlsx'));
  expect(await screen.findByText(/Fila 2/)).toHaveTextContent('RUT inválido');
  expect(screen.getByRole('button', { name: 'Importar 2 jugadores' })).toBeDisabled();
  expect(String(fetch.mock.calls.find((c) => String(c[0]).startsWith('/api/import'))?.[0])).toContain('dryRun=1');
});
