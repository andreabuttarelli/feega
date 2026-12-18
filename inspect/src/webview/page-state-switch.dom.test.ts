import { afterEach, describe, expect, it } from 'vitest';
import { PageStateChoice } from './page-states';
import { openMenu, showMenu } from './page-menu-test-kit';

let mounted: { unmount: () => void } | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

const shown = async (pageState: PageStateChoice) => {
  mounted = showMenu({ pageState });
  await openMenu();
};

const label = () => document.querySelector('[data-testid="page-state-current"]');

describe('page state entry in the page menu', () => {
  it('names no state in the default state', async () => {
    await shown(PageStateChoice.Default);

    expect(label()).toBeNull();
    expect(document.querySelector('[data-testid="page-state"]')?.getAttribute('aria-label')).toBe('Page state: Default');
  });

  it('names a forced state and marks the menu button', async () => {
    await shown(PageStateChoice.Loading);

    expect(label()?.textContent).toBe('Loading');
    expect(document.querySelector('[data-testid="page-more"]')?.classList.contains('customised')).toBe(true);
  });
});
