import { PropKind, type PropControl, type PropValue } from './prop-model.ts';

export type Valid = { ok: true; value: PropValue } | { ok: false; reason: string };

const DATE_MARK = '$date';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;
const MIDNIGHT = 'T00:00:00.000Z';
const CODE_ONLY = 'stays in code and cannot be set from outside';

const fail = (reason: string): Valid => ({ ok: false, reason });
const pass = (value: PropValue): Valid => ({ ok: true, value });

const stringOf = (label: string) => (_control: PropControl, given: unknown): Valid => (typeof given === 'string' ? pass(given) : fail(`${label} needs a text value`));

function numberOf(control: PropControl, given: unknown): Valid {
  if (typeof given !== 'number' || !Number.isFinite(given)) {
    return fail('a number is needed');
  }
  const low = control.min ?? -Infinity;
  const high = control.max ?? Infinity;

  return given < low || given > high ? fail(`the number must be between ${control.min ?? 'any'} and ${control.max ?? 'any'}`) : pass(given);
}

const toggleOf = (_control: PropControl, given: unknown): Valid => (typeof given === 'boolean' ? pass(given) : fail('use true or false'));

function optionOf(control: PropControl, given: unknown): Valid {
  const options = control.options ?? [];

  return options.some((option) => option === given) ? pass(given as PropValue) : fail(`use one of ${options.join(', ')}`);
}

function dateOf(_control: PropControl, given: unknown): Valid {
  const marked = typeof given === 'object' && given !== null ? (given as Record<string, unknown>)[DATE_MARK] : given;
  const iso = typeof marked === 'string' && ISO_DATE.test(marked) ? marked : null;
  const date = iso ? new Date(iso.length === 'YYYY-MM-DD'.length ? `${iso}${MIDNIGHT}` : iso) : null;

  return date && !Number.isNaN(date.getTime()) ? pass({ [DATE_MARK]: date.toISOString() }) : fail('use a date such as 2026-01-31');
}

function arrayOf(control: PropControl, given: unknown): Valid {
  if (!Array.isArray(given)) {
    return fail('an array is needed');
  }
  if (!control.item) {
    return pass(given as PropValue);
  }
  const item = control.item;
  const items: PropValue[] = [];
  for (const [index, entry] of given.entries()) {
    const out = validProp(item, entry);
    if (!out.ok) {
      return fail(`item ${index + 1}: ${out.reason}`);
    }
    items.push(out.value);
  }

  return pass(items);
}

function objectOf(control: PropControl, given: unknown): Valid {
  if (typeof given !== 'object' || given === null || Array.isArray(given)) {
    return fail('an object is needed');
  }
  if (!control.fields) {
    return pass(given as PropValue);
  }
  const fields = new Map(control.fields.map((field) => [field.name, field]));
  const out: Record<string, PropValue> = {};
  for (const [name, entry] of Object.entries(given)) {
    const field = fields.get(name);
    if (!field) {
      return fail(`unknown field ${name}`);
    }
    const checked = validProp(field, entry);
    if (!checked.ok) {
      return fail(`${name}: ${checked.reason}`);
    }
    out[name] = checked.value;
  }

  return pass(out);
}

const code = (_control: PropControl): Valid => fail(CODE_ONLY);

const CHECKS: Record<PropKind, (control: PropControl, given: unknown) => Valid> = {
  [PropKind.Text]: stringOf('text'),
  [PropKind.Color]: stringOf('a colour'),
  [PropKind.Image]: stringOf('an image'),
  [PropKind.Link]: stringOf('a link'),
  [PropKind.Font]: stringOf('a font'),
  [PropKind.Number]: numberOf,
  [PropKind.Toggle]: toggleOf,
  [PropKind.Select]: optionOf,
  [PropKind.Date]: dateOf,
  [PropKind.Array]: arrayOf,
  [PropKind.Object]: objectOf,
  [PropKind.Children]: code,
  [PropKind.Callback]: code
};

export const validProp = (control: PropControl, given: unknown): Valid => CHECKS[control.kind](control, given);
