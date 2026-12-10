const CENTS_PER_UNIT = 100;

export function money(cents: number, currency: string) {
  const whole = cents % CENTS_PER_UNIT === 0;

  return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(cents / CENTS_PER_UNIT);
}
