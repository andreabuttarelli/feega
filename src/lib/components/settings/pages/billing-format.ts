const DAY_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };

export function formatDay(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-GB', DAY_FORMAT);
}

export function formatAmount(amount: number, currency: string): string {
  const whole = Number.isInteger(amount);

  return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
}

const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' };

export function formatTime(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);

  return Number.isNaN(date.getTime()) ? null : `${date.toLocaleTimeString('en-GB', TIME_FORMAT)} UTC`;
}
