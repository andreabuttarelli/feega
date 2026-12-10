import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageStateChoice } from './page-states';
import PageStateSwitch from './PageStateSwitch.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (active: PageStateChoice) => {
  mounted = mount(PageStateSwitch, { target: document.body, props: { active, onpick: vi.fn() } });
  flushSync();
};

const label = () => document.querySelector('[data-testid="page-state-current"]');

describe('page state switch', () => {
  it('shows only the icon in the default state', () => {
    shown(PageStateChoice.Default);

    expect(label()).toBeNull();
    expect(document.querySelector('[data-testid="page-state"]')?.getAttribute('aria-label')).toBe('Page state: Default');
  });

  it('names a forced state', () => {
    shown(PageStateChoice.Loading);

    expect(label()?.textContent).toBe('Loading');
  });
});
