import type { VariantAxis } from '@feega/live-edit/variant-axes';

export enum Control {
  Segmented = 'segmented',
  Dropdown = 'dropdown'
}

export type Choice = { value: string; label: string; isDefault: boolean };

export type Layout = { control: Control; choices: Choice[] };

const SCALE_LABELS: Record<string, string> = { xxs: '2XS', xs: 'XS', sm: 'S', md: 'M', lg: 'L', xl: 'XL', '2xl': '2XL' };
const SCALE_NEUTRAL = new Set(['default', 'icon', 'base']);
const SCALE_MIN_STEPS = 2;
const SCALE_MAX_OPTIONS = 6;
const SEGMENTED_MAX_OPTIONS = 4;
const SEGMENTED_MAX_CHARS = 24;

type Rule = { fits: (options: string[]) => boolean; control: Control; label: (option: string) => string };

const same = (option: string) => option;
const scaleSteps = (options: string[]) => options.filter((option) => option in SCALE_LABELS).length;

const RULES: Rule[] = [
  {
    fits: (options) => options.length <= SCALE_MAX_OPTIONS && scaleSteps(options) >= SCALE_MIN_STEPS && options.every((option) => option in SCALE_LABELS || SCALE_NEUTRAL.has(option)),
    control: Control.Segmented,
    label: (option) => SCALE_LABELS[option] ?? option
  },
  { fits: (options) => options.length <= SEGMENTED_MAX_OPTIONS && options.join('').length <= SEGMENTED_MAX_CHARS, control: Control.Segmented, label: same },
  { fits: () => true, control: Control.Dropdown, label: same }
];

export function layoutOf(axis: VariantAxis): Layout {
  const rule = RULES.find((r) => r.fits(axis.options)) ?? RULES[RULES.length - 1];
  return { control: rule.control, choices: axis.options.map((value) => ({ value, label: rule.label(value), isDefault: value === axis.default })) };
}
