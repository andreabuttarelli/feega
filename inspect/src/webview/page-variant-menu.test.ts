import { describe, expect, it } from 'vitest';
import type { VariantRow, VariantsView } from '../host/page-variants';
import { BASE_LABEL, activeRow, labelOf, nextName } from './page-variant-menu';

const row = (id: string, name: string): VariantRow => ({ id, name, routes: ['/'], files: 0, url: null, shared: false });

describe('the page variant menu', () => {
  it('names new variants A, B, C in order', () => {
    expect(nextName([])).toBe('Variant A');
    expect(nextName([row('a', 'Variant A')])).toBe('Variant B');
  });

  it('skips a name that is already taken', () => {
    expect(nextName([row('b', 'Variant B'), row('x', 'Other')])).toBe('Variant C');
  });

  it('labels the base when no variant is active and the variant otherwise', () => {
    const view: VariantsView = { rows: [row('a', 'Variant A')], active: 'a', supported: true };

    expect(labelOf(null)).toBe(BASE_LABEL);
    expect(labelOf({ ...view, active: null })).toBe(BASE_LABEL);
    expect(labelOf(view)).toBe('Variant A');
    expect(activeRow(view)?.id).toBe('a');
  });
});
