import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChangesMenu from './ChangesMenu.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const list = createRawSnippet(() => ({ render: () => '<div data-testid="changes-list">rows</div>' }));

const shown = (count: number) => {
  mounted = mount(ChangesMenu, { target: document.body, props: { count, children: list } });
  flushSync();
};

const button = () => document.querySelector('[data-testid="changes-button"]') as HTMLButtonElement;

describe('changes in the bottom bar', () => {
  it('shows the number of changes', () => {
    shown(3);

    expect(document.querySelector('[data-testid="changes-badge"]')?.textContent).toBe('3');
  });

  it('shows no count without changes', () => {
    shown(0);

    expect(document.querySelector('[data-testid="changes-badge"]')).toBeNull();
  });

  it('keeps the list closed until the button is clicked', async () => {
    shown(1);

    expect(document.querySelector('[data-testid="changes-list"]')).toBeNull();
    button().click();

    await vi.waitFor(() => expect(document.querySelector('[data-testid="changes-popover"] [data-testid="changes-list"]')).not.toBeNull());
  });
});
