import type { VariantAxis } from '@feega/live-edit/variant-axes';

export enum Lock {
  Dynamic = 'dynamic',
  Spread = 'spread'
}

export type VariantRow = { prop: string; options: string[]; default: string | null; current: string | null; written: boolean; isDefault: boolean; lock: Lock | null };

export type VariantWrite = { set: Record<string, string>; remove: string[] };

export const LOCK_HINT: Record<Lock, string> = {
  [Lock.Dynamic]: 'Set by an expression: change it in code',
  [Lock.Spread]: 'The usage spreads props, which can override this'
};

export function rowsOf(axes: VariantAxis[], values: Record<string, string>, dynamic: string[], spread: boolean): VariantRow[] {
  return axes.map((axis) => {
    const written = axis.prop in values;
    const current = written ? values[axis.prop] : axis.default;
    const lock = spread ? Lock.Spread : dynamic.includes(axis.prop) ? Lock.Dynamic : null;
    return { prop: axis.prop, options: axis.options, default: axis.default, current, written, isDefault: current !== null && current === axis.default, lock };
  });
}

export const writeOf = (axis: VariantAxis, value: string): VariantWrite => (value === axis.default ? { set: {}, remove: [axis.prop] } : { set: { [axis.prop]: value }, remove: [] });

export enum Shape {
  Segmented = 'segmented',
  Select = 'select'
}

const SEGMENTED_MAX_OPTIONS = 3;
const SEGMENTED_MAX_CHARS = 18;

export const shapeOf = (options: string[]): Shape => (options.length <= SEGMENTED_MAX_OPTIONS && options.join('').length <= SEGMENTED_MAX_CHARS ? Shape.Segmented : Shape.Select);
