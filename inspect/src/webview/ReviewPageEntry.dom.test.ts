import { afterEach, describe, expect, it } from 'vitest';
import { openMenu, showMenu } from './page-menu-test-kit';

let mounted: { unmount: () => void } | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

describe('review entry in the page menu', () => {
  it('is one plain item without a submenu', async () => {
    mounted = showMenu();
    await openMenu();

    const entry = document.querySelector('[data-testid="review-page"]');
    expect(entry?.textContent).toContain('Ask agents to review');
    expect(entry?.getAttribute('aria-haspopup')).toBeNull();
  });

  it('asks for the review when picked', async () => {
    const shown = showMenu();
    mounted = shown;
    await openMenu();

    (document.querySelector('[data-testid="review-page"]') as HTMLElement).click();

    expect(shown.on.onreview).toHaveBeenCalledTimes(1);
  });
});
