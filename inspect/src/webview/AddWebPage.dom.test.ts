import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AddWebPage from './AddWebPage.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

function show(props: Partial<{ added: string[]; offers: { name: string; url: string }[] }> = {}) {
  const on = { oncheck: vi.fn(), onadd: vi.fn(), onremove: vi.fn(), onopen: vi.fn() };
  mounted = mount(AddWebPage, { target: document.body, props: { added: [], offers: [], ...on, ...props } });
  flushSync();

  return on;
}

const pick = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement;

const type = (text: string, key = 'Enter') => {
  const input = pick('web-page-input') as HTMLInputElement;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  flushSync();
};

describe('Add web page', () => {
  it('asks the host which dev servers are running when it opens', () => {
    const on = show();

    pick('add-web-page-button').click();
    flushSync();

    expect(on.oncheck).toHaveBeenCalled();
    expect(pick('web-page-input')).not.toBeNull();
  });

  it('adds a typed address', () => {
    const on = show();
    pick('add-web-page-button').click();
    flushSync();

    type('localhost:4001');

    expect(on.onadd).toHaveBeenCalledWith('http://localhost:4001/');
  });

  it('refuses an address that is not http or https and adds nothing', () => {
    const on = show();
    pick('add-web-page-button').click();
    flushSync();

    type('ftp://files.example/x');

    expect(on.onadd).not.toHaveBeenCalled();
    expect(pick('web-page-refusal').textContent).toContain('http');
  });

  it('offers the running dev servers and adds the one picked', () => {
    const on = show({ offers: [{ name: '@acme/landing', url: 'http://localhost:4321/' }] });
    pick('add-web-page-button').click();
    flushSync();

    pick('web-page-offer').click();

    expect(on.onadd).toHaveBeenCalledWith('http://localhost:4321/');
  });

  it('does not offer a page that is already listed, and can remove it', () => {
    const on = show({ added: ['http://localhost:4321/'], offers: [{ name: '@acme/landing', url: 'http://localhost:4321/' }] });
    pick('add-web-page-button').click();
    flushSync();

    expect(pick('web-page-offer')).toBeNull();
    pick('web-page-remove').click();
    expect(on.onremove).toHaveBeenCalledWith('http://localhost:4321/');
  });
});
