import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VariantBand from './VariantBand.svelte';
import type { BandCard } from './variant-band';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const card = (id: string | null, label: string, x: number, shared = false): BandCard => ({ key: `variant:/:${id ?? 'base'}`, id, label, route: '/', x, y: 0, width: 1440, height: 900, url: `http://p/${id ?? 'base'}/`, shared });

function show(active: string | null) {
  const onpick = vi.fn();
  mounted = mount(VariantBand, { target: document.body, props: { cards: [card(null, 'Base', 0), card('a', 'Variant A', 1600, true), card('b', 'Variant B', 3200)], active, onpick } });
  flushSync();

  return onpick;
}

describe('the design variants band', () => {
  it('draws the base and each variant as a labelled live frame side by side', () => {
    show(null);

    expect([...document.querySelectorAll('[data-testid="variant-pick"]')].map((el) => el.textContent)).toEqual(['Base', 'Variant A', 'Variant B']);
    expect([...document.querySelectorAll('iframe')].map((el) => el.getAttribute('src'))).toEqual(['http://p/base/', 'http://p/a/', 'http://p/b/']);
  });

  it('marks the variant being edited', () => {
    show('b');

    expect([...document.querySelectorAll('.editing')].map((el) => el.getAttribute('data-variant'))).toEqual(['b']);
  });

  it('switches to a variant from its label', () => {
    const onpick = show(null);

    (document.querySelectorAll('[data-testid="variant-pick"]')[1] as HTMLButtonElement).click();

    expect(onpick).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  it('shows the team icon on shared variants only', () => {
    show(null);

    expect([...document.querySelectorAll('[data-testid="variant-card"]')].map((el) => el.querySelector('[data-testid="variant-shared-icon"]') !== null)).toEqual([false, true, false]);
  });
});
