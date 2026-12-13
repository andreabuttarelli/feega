import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BadgesToggle from './BadgesToggle.svelte';
import { BadgeVisibility } from './problem-pins';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const button = () => document.querySelector('[data-testid="badges-toggle"]') as HTMLButtonElement;

const shown = (visibility: BadgeVisibility, ontoggle = vi.fn()) => {
  mounted = mount(BadgesToggle, { target: document.body, props: { visibility, ontoggle } });
  flushSync();
};

describe('badges toggle in the top bar', () => {
  it('is pressed and offers to hide while badges are shown', () => {
    shown(BadgeVisibility.Shown);

    expect(button().getAttribute('aria-pressed')).toBe('true');
    expect(button().title).toBe('Hide checks on the page');
  });

  it('is not pressed and offers to show while badges are hidden', () => {
    shown(BadgeVisibility.Hidden);

    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(button().title).toBe('Show checks on the page');
  });

  it('asks to toggle on click', () => {
    const ontoggle = vi.fn();
    shown(BadgeVisibility.Shown, ontoggle);

    button().click();

    expect(ontoggle).toHaveBeenCalledOnce();
  });
});
