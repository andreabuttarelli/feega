import { afterEach, describe, expect, it } from 'vitest';
import { openMenu, showMenu } from './page-menu-test-kit';

let mounted: { unmount: () => void } | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

describe('review as entry in the page menu', () => {
  it('is a labelled entry that opens the persona picker', async () => {
    mounted = showMenu();
    await openMenu();

    const entry = document.querySelector('[data-testid="review-as"]');
    expect(entry?.textContent).toContain('Review as…');
    expect(entry?.getAttribute('aria-haspopup')).toBe('menu');
  });
});
