import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import Catalogo from '../../src/web/pages/Catalogo';
import { POSITIONS, mockApi, renderAt } from './mock-api';

it('muestra la regla de cada categoría con los años de la temporada actual', async () => {
  mockApi({
    'GET /api/categories': { items: [{ id: 'sen', name: 'Senior', kind: 'adulta', birthYearFrom: null, birthYearTo: null, active: true, minAge: 28, maxAge: null, exceptionSlots: 3, senioritySlots: 1, seniorityYears: 3, maxPlayers: 30 }] },
    'GET /api/seasons': { items: [{ id: 's', name: '2026', isCurrent: true }] },
    'GET /api/positions': { items: POSITIONS },
  });
  renderAt('/catalogo', '/catalogo', <Catalogo />);
  expect(await screen.findByText(/nacidos en 1998 o antes \(28\+\) · 3 cupos para nacidos en 1999 \(1 de 2000 con 3\+ años en el club\) · máx\. 30/)).toBeInTheDocument();
});
