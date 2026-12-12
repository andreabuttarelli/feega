const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTHING = '—';
const DAY_LENGTH = 10;

export function shortDay(value: string | null) {
  if (!value) {
    return NOTHING;
  }

  const [, month, day] = value.slice(0, DAY_LENGTH).split('-').map(Number);

  return `${MONTHS[month - 1]} ${day}`;
}
