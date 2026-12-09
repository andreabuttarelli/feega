import { describe, expect, it } from 'vitest';
import { AxisOrigin, type VariantAxis } from '@feega/live-edit/variant-axes';
import { Lock, Shape, rowsOf, shapeOf, writeOf } from './variants-section';

const VARIANT: VariantAxis = { prop: 'variant', options: ['default', 'outline'], default: 'default', origin: AxisOrigin.Cva };
const SIZE: VariantAxis = { prop: 'size', options: ['sm', 'lg'], default: null, origin: AxisOrigin.Union };

describe('variants section rows', () => {
  it('shows the written value, else the default', () => {
    const rows = rowsOf([VARIANT, SIZE], { variant: 'outline' }, [], false);

    expect(rows.map((r) => [r.prop, r.current, r.written])).toEqual([['variant', 'outline', true], ['size', null, false]]);
    expect(rows[0].isDefault).toBe(false);
  });

  it('falls back to the default when nothing is written', () => {
    const [row] = rowsOf([VARIANT], {}, [], false);

    expect(row).toMatchObject({ current: 'default', written: false, isDefault: true });
  });

  it('locks an expression and says why', () => {
    const [row] = rowsOf([VARIANT], {}, ['variant'], false);

    expect(row.lock).toBe(Lock.Dynamic);
  });

  it('locks every row when the usage spreads props', () => {
    expect(rowsOf([VARIANT, SIZE], {}, [], true).map((r) => r.lock)).toEqual([Lock.Spread, Lock.Spread]);
  });
});

describe('writing a variant', () => {
  it('sets the prop on the instance', () => {
    expect(writeOf(VARIANT, 'outline')).toEqual({ set: { variant: 'outline' }, remove: [] });
  });

  it('removes the prop when the value is the default', () => {
    expect(writeOf(VARIANT, 'default')).toEqual({ set: {}, remove: ['variant'] });
  });

  it('writes any value when there is no default', () => {
    expect(writeOf(SIZE, 'sm')).toEqual({ set: { size: 'sm' }, remove: [] });
  });
});

describe('control shape', () => {
  it('uses segments for a few short options and a select otherwise', () => {
    expect(shapeOf(['sm', 'md', 'lg'])).toBe(Shape.Segmented);
    expect(shapeOf(['default', 'outline', 'secondary', 'ghost'])).toBe(Shape.Select);
    expect(shapeOf(['extra-long-option', 'another-long-one'])).toBe(Shape.Select);
  });
});
