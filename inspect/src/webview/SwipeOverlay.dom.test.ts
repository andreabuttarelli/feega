import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import SwipeOverlay from './SwipeOverlay.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const text = (label: string) => createRawSnippet(() => ({ render: () => `<p>${label}</p>` }));

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('swipe overlay', () => {
  it('shows the deck and the summary below it', () => {
    mounted = mount(SwipeOverlay, { target: document.body, props: { onclose: () => undefined, children: text('deck'), summary: text('summary') } });
    flushSync();

    expect(document.querySelector('[data-testid="swipe-overlay"]')?.textContent).toContain('deck');
    expect(document.querySelector('[data-testid="swipe-overlay"]')?.textContent).toContain('summary');
  });

  it('closes on Escape and on the close button', () => {
    let closed = 0;
    mounted = mount(SwipeOverlay, { target: document.body, props: { onclose: () => closed++, children: text('deck'), summary: text('summary') } });
    flushSync();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    (document.querySelector('[data-testid="swipe-close"]') as HTMLElement).click();

    expect(closed).toBe(2);
  });
});
