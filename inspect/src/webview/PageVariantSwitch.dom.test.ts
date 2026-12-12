import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VariantsView } from '../host/page-variants';
import PageVariantSwitch from './PageVariantSwitch.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ROWS = [
  { id: 'variant-a', name: 'Variant A', routes: ['/'], files: 1, components: 1, url: 'http://p/a/' },
  { id: 'variant-b', name: 'Variant B', routes: ['/'], files: 0, components: 0, url: 'http://p/b/' }
];

const handlers = () => ({ onuse: vi.fn(), onnew: vi.fn(), onapply: vi.fn(), ondiscard: vi.fn(), onsave: vi.fn() });

function show(view: VariantsView | null, extra: Partial<{ refused: string }> = {}) {
  const on = handlers();
  mounted = mount(PageVariantSwitch, { target: document.body, props: { view, ...on, ...extra } });
  flushSync();

  return on;
}

const open = async () => {
  const trigger = document.querySelector('[data-testid="variant-switch"]') as HTMLButtonElement;
  trigger.focus();
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await vi.waitFor(() => expect(document.querySelector('[data-testid="variant-item"]')).not.toBeNull());
};

describe('the page variant switch in the editor top bar', () => {
  it('stays out of the way when the app cannot serve variants', () => {
    show({ rows: [], active: null, supported: false });

    expect(document.querySelector('[data-testid="variant-switch"]')).toBeNull();
  });

  it('shows plain on the base', () => {
    show({ rows: ROWS, active: null, supported: true });

    expect(document.querySelector('[data-testid="variant-switch"]')?.classList.contains('editing')).toBe(false);
  });

  it('marks the switch while a variant is being edited, and leaves the note to the bottom bar', () => {
    show({ rows: ROWS, active: 'variant-b', supported: true });

    expect(document.querySelector('[data-testid="variant-switch"]')?.classList.contains('editing')).toBe(true);
    expect(document.querySelector('[data-testid="variant-current"]')?.textContent).toBe('Variant B');
    expect(document.querySelector('[data-testid="variant-note"]')).toBeNull();
  });

  it('lists the base and every variant, and switches on a pick', async () => {
    const on = show({ rows: ROWS, active: null, supported: true });
    await open();

    expect([...document.querySelectorAll('[data-testid="variant-item"]')].map((el) => el.textContent?.trim())).toEqual(['Base', 'Variant A', 'Variant B']);
    (document.querySelector('[data-variant="variant-b"]') as HTMLElement).click();
    expect(on.onuse).toHaveBeenCalledWith('variant-b');
  });

  it('creates the next variant with a name of its own', async () => {
    const on = show({ rows: ROWS, active: null, supported: true });
    await open();

    (document.querySelector('[data-testid="variant-new"]') as HTMLElement).click();

    expect(on.onnew).toHaveBeenCalledWith('Variant C');
  });

  it('offers apply and discard only while a variant is active', async () => {
    const on = show({ rows: ROWS, active: 'variant-a', supported: true });
    await open();

    (document.querySelector('[data-testid="variant-apply"]') as HTMLElement).click();
    expect(on.onapply).toHaveBeenCalledWith('variant-a');
    expect(document.querySelector('[data-testid="variant-discard"]')).not.toBeNull();
  });

  it('shows why an apply was refused', () => {
    show({ rows: ROWS, active: 'variant-a', supported: true }, { refused: 'src/a.svelte changed since this variant began.' });

    expect(document.querySelector('[data-testid="variant-refused"]')?.textContent).toContain('changed since');
  });

  it('saves the active variant as a new page on the route typed, after confirming', async () => {
    const on = show({ rows: ROWS, active: 'variant-b', supported: true });
    await open();

    (document.querySelector('[data-testid="variant-save-page"]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid="variant-page-route"]')).not.toBeNull());
    const route = document.querySelector('[data-testid="variant-page-route"]') as HTMLInputElement;
    expect(route.value).toBe('/home-variant-b');
    route.value = '/home-b';
    route.dispatchEvent(new Event('input', { bubbles: true }));
    (document.querySelector('[data-testid="variant-page-save"]') as HTMLElement).click();

    flushSync();

    expect(on.onsave).toHaveBeenCalledWith('variant-b', '/home-b', 'copy');
    expect(document.querySelector('[data-testid="variant-page-dialog"]')).toBeNull();
  });

  it('asks what to do with changed components only when the variant has some', async () => {
    const on = show({ rows: ROWS, active: 'variant-a', supported: true });
    await open();

    (document.querySelector('[data-testid="variant-save-page"]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid="variant-page-shared"]')).not.toBeNull());
    expect(document.querySelector('[data-testid="variant-page-shared"]')?.textContent).toContain('Copy changed components for this page');
    (document.querySelector('[data-testid="variant-page-everywhere"]') as HTMLInputElement).click();
    (document.querySelector('[data-testid="variant-page-save"]') as HTMLElement).click();

    expect(on.onsave).toHaveBeenCalledWith('variant-a', '/home-variant-a', 'everywhere');
  });

  it('offers saving as a page only while a variant is active', async () => {
    show({ rows: ROWS, active: null, supported: true });
    await open();

    expect(document.querySelector('[data-testid="variant-save-page"]')).toBeNull();
  });
});
