import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Scheme } from './focus';
import SchemeToggle from './SchemeToggle.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (scheme: Scheme | null) => {
  const onscheme = vi.fn();
  mounted = mount(SchemeToggle, { target: document.body, props: { scheme, extras: [], choice: null, onscheme, onchoose: vi.fn() } });
  flushSync();

  return onscheme;
};

const button = () => document.querySelector('[data-testid="scheme-button"]') as HTMLButtonElement;

describe('theme preview button', () => {
  it('is a single button', () => {
    shown(Scheme.Light);

    expect(document.querySelectorAll('button')).toHaveLength(1);
  });

  it.each([
    [Scheme.Light, Scheme.Dark],
    [Scheme.Dark, Scheme.Device],
    [Scheme.Device, Scheme.Light],
    [null, Scheme.Light]
  ])('goes from %s to %s on click', (from, to) => {
    const onscheme = shown(from);

    button().click();

    expect(onscheme).toHaveBeenCalledWith(to);
  });

  it.each([
    [Scheme.Light, 'Light theme'],
    [Scheme.Dark, 'Dark theme'],
    [Scheme.Device, 'Match device']
  ])('names %s in the tooltip', (scheme, name) => {
    shown(scheme);

    expect(button().title).toContain(name);
    expect(button().getAttribute('aria-label')).toContain(name);
  });

  it('shows a different icon for each state', () => {
    const icons = [Scheme.Light, Scheme.Dark, Scheme.Device].map((scheme) => {
      shown(scheme);
      const svg = button().innerHTML;
      unmount(mounted!);
      mounted = null;
      document.body.innerHTML = '';

      return svg;
    });

    expect(new Set(icons).size).toBe(3);
  });
});
