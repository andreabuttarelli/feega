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

const PAGE = { files: [], pattern: '/', params: [], value: false };

const ROWS = [
  { id: 'variant-a', name: 'Variant A', routes: ['/'], files: 1, components: 1, url: 'http://p/a/', shared: false, page: PAGE },
  { id: 'variant-b', name: 'Variant B', routes: ['/'], files: 0, components: 0, url: 'http://p/b/', shared: true, page: PAGE }
];

const handlers = () => ({ onuse: vi.fn(), onnew: vi.fn(), onapply: vi.fn(), ondiscard: vi.fn(), onshare: vi.fn(), onsave: vi.fn() });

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

    expect(on.onsave).toHaveBeenCalledWith('variant-b', '/home-b', 'copy', 'route');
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

    expect(on.onsave).toHaveBeenCalledWith('variant-a', '/home-variant-a', 'everywhere', 'route');
  });

  it('offers saving as a page only while a variant is active', async () => {
    show({ rows: ROWS, active: null, supported: true });
    await open();

    expect(document.querySelector('[data-testid="variant-save-page"]')).toBeNull();
  });

  it('offers to share a local variant with the team', async () => {
    const on = show({ rows: ROWS, active: null, supported: true });
    await open();

    const toggle = document.querySelector('[data-testid="variant-share"][data-variant="variant-a"]') as HTMLElement;
    expect(toggle.textContent?.trim()).toBe('Share with team');
    toggle.click();

    expect(on.onshare).toHaveBeenCalledWith('variant-a', true);
    expect(on.onuse).not.toHaveBeenCalled();
  });

  it('shows a shared variant as Shared and takes it back from the same toggle', async () => {
    const on = show({ rows: ROWS, active: null, supported: true });
    await open();

    const toggle = document.querySelector('[data-testid="variant-share"][data-variant="variant-b"]') as HTMLElement;
    expect(toggle.textContent?.trim()).toBe('Shared');
    expect(toggle.querySelector('svg')).not.toBeNull();
    toggle.click();

    expect(on.onshare).toHaveBeenCalledWith('variant-b', false);
  });

  it('puts a team icon on shared variants in the menu', async () => {
    show({ rows: ROWS, active: null, supported: true });
    await open();

    expect(document.querySelector('[data-variant="variant-a"][data-testid="variant-item"] [data-testid="variant-shared-icon"]')).toBeNull();
    expect(document.querySelector('[data-variant="variant-b"][data-testid="variant-item"] [data-testid="variant-shared-icon"]')).not.toBeNull();
  });

  it('discards a local variant right away', async () => {
    const on = show({ rows: ROWS, active: 'variant-a', supported: true });
    await open();

    (document.querySelector('[data-testid="variant-discard"]') as HTMLElement).click();

    expect(on.ondiscard).toHaveBeenCalledWith('variant-a');
    expect(document.querySelector('[data-testid="discard-shared-dialog"]')).toBeNull();
  });

  it('asks before discarding a shared variant for everyone', async () => {
    const on = show({ rows: ROWS, active: 'variant-b', supported: true });
    await open();

    (document.querySelector('[data-testid="variant-discard"]') as HTMLElement).click();
    flushSync();

    expect(on.ondiscard).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="discard-shared-dialog"]')?.textContent).toContain('Discard for everyone?');
    (document.querySelector('[data-testid="discard-shared-confirm"]') as HTMLElement).click();
    expect(on.ondiscard).toHaveBeenCalledWith('variant-b');
  });

  it('keeps a shared variant when the discard is cancelled', async () => {
    const on = show({ rows: ROWS, active: 'variant-b', supported: true });
    await open();
    (document.querySelector('[data-testid="variant-discard"]') as HTMLElement).click();
    flushSync();

    (document.querySelector('[data-testid="discard-shared-cancel"]') as HTMLElement).click();
    flushSync();

    expect(on.ondiscard).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="discard-shared-dialog"]')).toBeNull();
  });
});

describe('saving a variant of a dynamic page', () => {
  const dynamicRow = { ...ROWS[0], routes: ['/blog/primo-post'], page: { files: ['src/routes/blog/[slug]/+page.svelte'], pattern: '/blog/[slug]', params: ['slug'], value: true } };
  const dialog = async (row: typeof dynamicRow) => {
    const on = show({ rows: [row], active: row.id, supported: true });
    await open();
    (document.querySelector('[data-testid="variant-save-page"]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid="variant-page-route"]')).not.toBeNull());

    return on;
  };
  const routeInput = () => document.querySelector('[data-testid="variant-page-route"]') as HTMLInputElement;
  const pick = (testid: string) => {
    (document.querySelector(`[data-testid="${testid}"]`) as HTMLInputElement).click();
    flushSync();
  };

  it('offers a new dynamic route with the same params by default', async () => {
    const on = await dialog(dynamicRow);

    expect(routeInput().value).toBe('/blog-variant-a/[slug]');
    (document.querySelector('[data-testid="variant-page-save"]') as HTMLElement).click();

    expect(on.onsave).toHaveBeenCalledWith('variant-a', '/blog-variant-a/[slug]', 'copy', 'route');
  });

  it('offers a static page for the current value and moves the route with the choice', async () => {
    const on = await dialog(dynamicRow);

    pick('variant-page-value');

    expect(routeInput().value).toBe('/blog/primo-post-variant-a');
    (document.querySelector('[data-testid="variant-page-save"]') as HTMLElement).click();
    expect(on.onsave).toHaveBeenCalledWith('variant-a', '/blog/primo-post-variant-a', 'copy', 'value');
  });

  it('offers only the dynamic route when the page cannot be inlined', async () => {
    await dialog({ ...dynamicRow, page: { ...dynamicRow.page, value: false } });

    expect(document.querySelector('[data-testid="variant-page-value"]')).toBeNull();
    expect(document.querySelector('[data-testid="variant-page-dynamic"]')).not.toBeNull();
  });

  it('shows no choice for a page without params', async () => {
    await dialog({ ...dynamicRow, page: PAGE });

    expect(document.querySelector('[data-testid="variant-page-dynamic"]')).toBeNull();
  });
});
