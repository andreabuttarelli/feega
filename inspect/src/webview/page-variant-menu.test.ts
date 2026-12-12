import { describe, expect, it } from 'vitest';
import type { VariantRow, VariantsView } from '../host/page-variants';
import { BASE_LABEL, activeRow, dynamicPageRouteOf, labelOf, nextName, pageRouteOf } from './page-variant-menu';

const row = (id: string, name: string): VariantRow => ({ id, name, routes: ['/'], files: 0, components: 0, url: null, shared: false, page: { files: [], pattern: '/', params: [], value: false } });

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

  it('proposes the page route from the page and the variant name', () => {
    expect(pageRouteOf('/pricing', 'Variant A')).toBe('/pricing-variant-a');
    expect(pageRouteOf('/', 'Bold hero!')).toBe('/home-bold-hero');
    expect(pageRouteOf('/blog/first', 'B')).toBe('/blog/first-b');
  });
});

describe('the default route of a dynamic page copy', () => {
  it('renames the first static folder and keeps the params', () => {
    expect(dynamicPageRouteOf('/blog/[slug]', 'Variant A')).toBe('/blog-variant-a/[slug]');
    expect(dynamicPageRouteOf('/docs/[...rest]', 'B')).toBe('/docs-b/[...rest]');
  });

  it('puts a folder in front when the route starts with a param', () => {
    expect(dynamicPageRouteOf('/[slug]', 'Variant A')).toBe('/variant-a/[slug]');
  });
});
