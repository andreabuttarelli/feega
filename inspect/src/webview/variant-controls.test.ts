import { describe, expect, it } from 'vitest';
import { AxisOrigin, type VariantAxis } from '@feega/live-edit/variant-axes';
import { Control, layoutOf } from './variant-controls';

const axis = (prop: string, options: string[], fallback: string | null = null): VariantAxis => ({ prop, options, default: fallback, origin: AxisOrigin.Cva, classes: {} });

describe('control for a variant prop', () => {
  it('uses segments for up to four short options', () => {
    expect(layoutOf(axis('tone', ['soft', 'bold', 'mute'])).control).toBe(Control.Segmented);
  });

  it('uses a searchable dropdown past four options', () => {
    expect(layoutOf(axis('color', ['red', 'blue', 'teal', 'plum', 'gold'])).control).toBe(Control.Dropdown);
  });

  it('uses a dropdown when four options would not fit', () => {
    const wide = axis('variant', ['default', 'outline', 'ghost', 'destructive']);

    expect(layoutOf(wide).control).toBe(Control.Dropdown);
  });

  it('shortens a size scale to compact segments', () => {
    const layout = layoutOf(axis('size', ['xs', 'sm', 'md', 'lg', 'xl']));

    expect(layout.control).toBe(Control.Segmented);
    expect(layout.choices.map((c) => c.label)).toEqual(['XS', 'S', 'M', 'L', 'XL']);
  });

  it('keeps non-scale options of a size axis as they are', () => {
    const layout = layoutOf(axis('size', ['default', 'sm', 'lg']));

    expect(layout.choices.map((c) => [c.value, c.label])).toEqual([['default', 'default'], ['sm', 'S'], ['lg', 'L']]);
  });

  it('marks the default option', () => {
    const layout = layoutOf(axis('size', ['sm', 'lg'], 'sm'));

    expect(layout.choices.map((c) => c.isDefault)).toEqual([true, false]);
  });

  it('does not treat a plain axis as a scale', () => {
    expect(layoutOf(axis('tone', ['sm', 'other'])).choices.map((c) => c.label)).toEqual(['sm', 'other']);
  });
});
