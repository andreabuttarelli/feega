import type { Variant } from './prop-controls';

export const DEFAULT_KEY = '';
export const MAX_DOTS = 6;

const DEFAULT_LABEL = 'Default';

export type Slide = { key: string; label: string; variant: Variant | null };

export enum Indicator {
  Dots = 'dots',
  Count = 'count'
}

export type Position = { kind: Indicator.Dots; index: number; count: number } | { kind: Indicator.Count; text: string };

export const slidesOf = (variants: Variant[]): Slide[] => (variants.length ? [{ key: DEFAULT_KEY, label: DEFAULT_LABEL, variant: null }, ...variants.map((variant) => ({ key: variant.label, label: variant.label, variant }))] : []);

export const stepOf = (index: number, delta: number, count: number): number => (count ? (index + delta + count) % count : 0);

export const indicatorOf = (index: number, count: number): Position => (count <= MAX_DOTS ? { kind: Indicator.Dots, index, count } : { kind: Indicator.Count, text: `${index + 1}/${count}` });

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const differentFrom = (variants: Variant[], defaults: Record<string, unknown>): Variant[] => variants.filter((variant) => Object.entries(variant.props).some(([name, value]) => !sameValue(value, defaults[name])));
