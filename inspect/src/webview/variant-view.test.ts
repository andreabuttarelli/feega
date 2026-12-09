import { describe, expect, it } from 'vitest';
import { AxisOrigin, type VariantAxis } from '@feega/live-edit/variant-axes';
import { classSwap, componentNameOf } from './variant-view';

const VARIANT: VariantAxis = { prop: 'variant', options: ['default', 'outline', 'ghost'], default: 'default', origin: AxisOrigin.Cva, classes: { default: 'bg-a', outline: 'border' } };

describe('class swap for a hovered option', () => {
  it('swaps the current option classes for the hovered ones', () => {
    expect(classSwap(VARIANT, 'default', 'outline')).toEqual({ from: 'bg-a', to: 'border' });
  });

  it('has nothing to show when the hovered option has no literal classes', () => {
    expect(classSwap(VARIANT, 'default', 'ghost')).toBeNull();
  });

  it('swaps from nothing when the current option has none', () => {
    expect(classSwap(VARIANT, null, 'outline')).toEqual({ from: '', to: 'border' });
  });
});

describe('component name', () => {
  it('names the component after its file', () => {
    expect(componentNameOf('components/ui/button.tsx')).toBe('Button');
    expect(componentNameOf('src/lib/my-card.svelte')).toBe('MyCard');
  });
});
