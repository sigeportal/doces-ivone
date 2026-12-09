export function numberToCents(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

export function formatCentsToBRL(cents) {
  const safeCents = Math.max(0, Math.round(Number(cents) || 0));
  const value = safeCents / 100;
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function parseDigitsToNumber(rawStr) {
  const digits = String(rawStr || '').replace(/\D/g, '');
  if (!digits) return 0;
  const cents = parseInt(digits, 10);
  if (!Number.isFinite(cents)) return 0;
  return Number((cents / 100).toFixed(2));
}

export function maskPhoneBR(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function formatPhoneDisplay(value) {
  if (!value) return '';
  const str = String(value).trim();
  const digits = str.replace(/\D/g, '');
  // Se vier CPF formatado explicitamente (000.000.000-00), mantém como CPF
  if (str.includes('.') && digits.length === 11) {
    return str;
  }
  if (digits.length === 10 || digits.length === 11) {
    return maskPhoneBR(digits);
  }
  return str;
}
