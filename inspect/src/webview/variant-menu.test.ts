import { describe, expect, it } from 'vitest';
import { AxisOrigin, type VariantAxis } from '@feega/live-edit/variant-axes';
import { rowsOf } from './variants-section';
import { variantItems, variantPicked } from './variant-menu';

const VARIANT: VariantAxis = { prop: 'variant', options: ['default', 'outline', 'ghost'], default: 'default', origin: AxisOrigin.Cva, classes: {} };
const SIZE: VariantAxis = { prop: 'size', options: ['sm', 'md', 'lg'], default: null, origin: AxisOrigin.Cva, classes: {} };

describe('variant context menu', () => {
  it('has one submenu per prop with the current option checked', () => {
    const items = variantItems(rowsOf([VARIANT, SIZE], { variant: 'outline' }, [], false));

    expect(items.map((i) => i.label)).toEqual(['Variant', 'Size']);
    expect(items[0].items?.map((i) => [i.label, i.checked])).toEqual([['default (default)', false], ['outline', true], ['ghost', false]]);
  });

  it('checks the default when nothing is written', () => {
    const [variant] = variantItems(rowsOf([VARIANT], {}, [], false));

    expect(variant.items?.find((i) => i.checked)?.label).toBe('default (default)');
  });

  it('disables a locked prop and says why', () => {
    const [variant] = variantItems(rowsOf([VARIANT], {}, ['variant'], false));

    expect(variant.disabled).toBeTruthy();
  });

  it('round-trips an option id', () => {
    const [variant] = variantItems(rowsOf([VARIANT], {}, [], false));

    expect(variantPicked(variant.items![1].id)).toEqual({ prop: 'variant', option: 'outline' });
  });

  it('ignores ids from other menu items', () => {
    expect(variantPicked('duplicate')).toBeNull();
  });
});
