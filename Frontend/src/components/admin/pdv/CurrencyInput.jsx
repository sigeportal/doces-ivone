import { formatCentsToBRL, numberToCents, parseDigitsToNumber } from '@/utils/formatters';

export default function CurrencyInput({
  value = 0,
  onChange,
  placeholder = '0,00',
  prefix = 'R$',
  max,
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}) {
  const cents = numberToCents(value);
  const displayValue = cents > 0 ? formatCentsToBRL(cents) : '';

  const handleChange = (e) => {
    let nextValue = parseDigitsToNumber(e.target.value);
    if (typeof max === 'number' && Number.isFinite(max) && nextValue > max) {
      nextValue = Number(Math.max(0, max).toFixed(2));
    }
    onChange?.(nextValue);
  };

  return (
    <div className="relative flex items-center w-full">
      {prefix && (
        <span className="absolute left-3 text-xs font-bold text-muted-foreground pointer-events-none select-none">
          {prefix}
        </span>
      )}
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        disabled={disabled}
        placeholder={placeholder}
        value={displayValue}
        onChange={handleChange}
        onFocus={(e) => {
          // Move cursor para o final no foco para facilitar digitação estilo banco
          const len = e.target.value.length;
          requestAnimationFrame(() => {
            try {
              e.target.setSelectionRange(len, len);
            } catch {
              // ignora se navegador não suportar
            }
          });
        }}
        className={`w-full h-9 ${prefix ? 'pl-9' : 'pl-3'} pr-3 rounded-lg border border-border bg-background text-xs font-bold tabular-nums text-right focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 ${className}`}
      />
    </div>
  );
}
