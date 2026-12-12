import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ReviewAs from './ReviewAs.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('review as', () => {
  it('shows a button in the page bar that opens the persona picker', () => {
    mounted = mount(ReviewAs, { target: document.body, props: { personas: [], onpick: () => undefined, onmanage: () => undefined } });
    flushSync();

    const trigger = document.querySelector('[data-testid="review-as"]');
    expect(trigger?.getAttribute('aria-label')).toBe('Review as');
    expect(trigger?.getAttribute('aria-haspopup')).toBe('menu');
  });
});
