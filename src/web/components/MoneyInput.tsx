/** Campo de monto en pesos: muestra separador de miles (15.000) y entrega solo dígitos. */
export const formatThousands = (digits: string) => (digits ? Number(digits).toLocaleString('es-CL') : '');

export default function MoneyInput({ value, onChange, label, placeholder }: {
  value: string; onChange: (digits: string) => void; label: string; placeholder?: string;
}) {
  return (
    <span className="money-input">
      <span aria-hidden="true">$</span>
      <input
        inputMode="numeric"
        aria-label={label}
        placeholder={placeholder}
        value={formatThousands(value)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))}
      />
    </span>
  );
}
