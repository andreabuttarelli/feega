import { ControlKind, type PropControl, type PropValue } from './prop-controls';

const DEFAULT_STEP = 1;
const UNIT_RANGE_STEP = 0.01;
const UNIT_RANGE_MAX = 1;
const BLACK = '#000000';

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return list;
  }
  const rest = list.filter((_, index) => index !== from);

  return [...rest.slice(0, to), list[from], ...rest.slice(to)];
}

export const withItem = <T>(list: T[], at: number, value: T): T[] => list.map((item, index) => (index === at ? value : item));

export const withoutItem = <T>(list: T[], at: number): T[] => list.filter((_, index) => index !== at);

export function withField(object: Record<string, PropValue> | undefined, name: string, value: PropValue | undefined): Record<string, PropValue> {
  const { [name]: _dropped, ...rest } = object ?? {};

  return value === undefined ? rest : { ...rest, [name]: value };
}

const BLANKS: Partial<Record<ControlKind, (control: PropControl) => PropValue>> = {
  [ControlKind.Text]: () => '',
  [ControlKind.Number]: (control) => control.min ?? 0,
  [ControlKind.Toggle]: () => false,
  [ControlKind.Select]: (control) => control.options?.[0] ?? '',
  [ControlKind.Color]: () => BLACK,
  [ControlKind.Image]: () => '',
  [ControlKind.Link]: () => '',
  [ControlKind.Font]: () => '',
  [ControlKind.Array]: () => [],
  [ControlKind.Object]: (control) => Object.fromEntries((control.fields ?? []).map((field) => [field.name, blankOf(field)]))
};

export function blankOf(control: PropControl): PropValue {
  return control.default ?? BLANKS[control.kind]?.(control) ?? null;
}

export function stepOf(control: PropControl): number {
  const unitRange = control.min === 0 && control.max === UNIT_RANGE_MAX;

  return control.step ?? (unitRange ? UNIT_RANGE_STEP : DEFAULT_STEP);
}

export function clamped(control: PropControl, value: number): number {
  return Math.min(control.max ?? Infinity, Math.max(control.min ?? -Infinity, value));
}

export function scrubbed(control: PropControl, from: number, pixels: number): number {
  const next = from + pixels * stepOf(control);
  const digits = Math.max(0, -Math.floor(Math.log10(stepOf(control))));

  return clamped(control, Number(next.toFixed(digits)));
}
