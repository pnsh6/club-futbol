import { describe, expect, it } from 'vitest';
import { overdueReminder, whatsappUrl } from '../../src/shared/reminder';

const settings = { startMonth: 3, endMonth: 12, dueDay: 5 };
const season = (name: string, months: any[]) => ({ seasonId: name, seasonName: name, year: Number(name), settings, monthlyAmount: 15000, override: null, months });

describe('aviso de cuotas atrasadas', () => {
  it('lista los meses vencidos de todas las temporadas, con abonos y total', () => {
    const text = overdueReminder('Matías Andrés', 'CD Águilas', [
      season('2025', [{ month: 11, amount: 12000, paid: 0, due: 12000, state: 'vencido' }]),
      season('2026', [
        { month: 7, amount: 15000, paid: 15000, due: 0, state: 'pagado' },
        { month: 8, amount: 15000, paid: 10000, due: 5000, state: 'vencido' },
        { month: 9, amount: 15000, paid: 0, due: 0, state: 'sin_cobro' },
        { month: 12, amount: 15000, paid: 0, due: 15000, state: 'pendiente' },
      ]),
    ]);
    expect(text).toBe([
      'Hola Matías, te escribimos de CD Águilas. Tienes cuotas atrasadas:',
      '• Noviembre 2025: $12.000',
      '• Agosto 2026: $5.000 (abonaste $10.000)',
      'Total adeudado: $17.000',
      'Puedes transferir a la cuenta del club y enviar el comprobante por aquí. ¡Gracias!',
    ].join('\n'));
  });

  it('no arma aviso si no hay atrasos', () => {
    expect(overdueReminder('Ana', 'CD Águilas', [season('2026', [{ month: 12, amount: 15000, paid: 0, due: 15000, state: 'pendiente' }])])).toBeNull();
  });

  it('arma el enlace de WhatsApp con el texto codificado', () => {
    expect(whatsappUrl('+56 9 1234 5678')).toBe('https://wa.me/56912345678');
    expect(whatsappUrl('+56912345678', 'Hola $5.000\nTotal')).toBe('https://wa.me/56912345678?text=Hola%20%245.000%0ATotal');
  });
});
