export type CronSpec = { minutes: number[]; hours: number[]; days: number[]; months: number[]; weekdays: number[]; anyDay: boolean; anyWeekday: boolean };

type Field = { min: number; max: number };

const FIELDS: Field[] = [
  { min: 0, max: 59 },
  { min: 0, max: 23 },
  { min: 1, max: 31 },
  { min: 1, max: 12 },
  { min: 0, max: 7 }
];

const FIELD_COUNT = FIELDS.length;
const SUNDAY_ALIAS = 7;
const MAX_DAYS_AHEAD = 366 * 5;
const NUMBER = /^\d+$/;

function range(part: string, { min, max }: Field): number[] | null {
  const [span, stepText, extra] = part.split('/');
  const step = stepText === undefined ? 1 : Number(stepText);
  if (extra !== undefined || !Number.isInteger(step) || step < 1) {
    return null;
  }

  const [fromText, toText, more] = span === '*' ? [String(min), String(max)] : span.split('-');
  const from = Number(fromText);
  const to = toText === undefined ? (stepText === undefined ? from : max) : Number(toText);
  const numeric = NUMBER.test(fromText) && (toText === undefined || NUMBER.test(toText));
  if (more !== undefined || !numeric || from < min || to > max || from > to) {
    return null;
  }

  const values: number[] = [];
  for (let value = from; value <= to; value += step) {
    values.push(value);
  }

  return values;
}

function parseField(text: string, field: Field): number[] | null {
  const values: number[] = [];

  for (const part of text.split(',')) {
    const found = range(part, field);
    if (!found) {
      return null;
    }
    values.push(...found);
  }

  return [...new Set(values)].sort((a, b) => a - b);
}

export function parseCron(expr: string): CronSpec | null {
  const texts = expr.trim().split(/\s+/);
  if (texts.length !== FIELD_COUNT) {
    return null;
  }

  const parsed = texts.map((text, index) => parseField(text, FIELDS[index]));
  if (parsed.some((one) => one === null)) {
    return null;
  }

  const [minutes, hours, days, months, raw] = parsed as number[][];
  const weekdays = [...new Set(raw.map((day) => (day === SUNDAY_ALIAS ? 0 : day)))];

  return { minutes, hours, days, months, weekdays, anyDay: texts[2] === '*', anyWeekday: texts[4] === '*' };
}

function dayMatches(spec: CronSpec, day: Date): boolean {
  if (!spec.months.includes(day.getMonth() + 1)) {
    return false;
  }

  const ofMonth = spec.days.includes(day.getDate());
  const ofWeek = spec.weekdays.includes(day.getDay());
  if (spec.anyDay || spec.anyWeekday) {
    return (spec.anyDay || ofMonth) && (spec.anyWeekday || ofWeek);
  }

  return ofMonth || ofWeek;
}

export function nextRun(spec: CronSpec, after: number): number | null {
  const start = new Date(after);
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 1);

  for (let ahead = 0; ahead <= MAX_DAYS_AHEAD; ahead++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + ahead);
    if (!dayMatches(spec, day)) {
      continue;
    }

    for (const hour of spec.hours) {
      for (const minute of spec.minutes) {
        const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime();
        if (candidate >= start.getTime()) {
          return candidate;
        }
      }
    }
  }

  return null;
}
