import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import type { VariantsView } from '../host/page-variants';
import VariantNote from './VariantNote.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ROWS = [{ id: 'variant-a', name: 'Variant A', routes: ['/'], files: 1, url: 'http://p/a/' }];

function show(view: VariantsView | null) {
  mounted = mount(VariantNote, { target: document.body, props: { view } });
  flushSync();
}

describe('the variant note in the editor bottom bar', () => {
  it('stays hidden on the base', () => {
    show({ rows: ROWS, active: null, supported: true });

    expect(document.querySelector('[data-testid="variant-note"]')).toBeNull();
  });

  it('says a variant is being edited, not the real file', () => {
    show({ rows: ROWS, active: 'variant-a', supported: true });

    expect(document.querySelector('[data-testid="variant-note"]')?.textContent).toBe('Editing Variant A: a copy, not the real file');
  });
});
