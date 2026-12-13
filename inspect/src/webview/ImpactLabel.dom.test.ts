import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImpactKind, type Impact } from '../messages';
import ImpactLabel from './ImpactLabel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const sites = [
  { file: 'src/Home.svelte', line: 3 },
  { file: 'src/Pricing.svelte', line: 8 }
];

const show = (impact: Impact, detachable = true) => {
  const handlers = { ondetach: vi.fn(), onopen: vi.fn() };
  mounted = mount(ImpactLabel, { target: document.body, props: { impact, instances: 1, detachable, ...handlers } });
  flushSync();

  return handlers;
};

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('the blast radius on the selection', () => {
  it('reads "used in N places" and lists where when expanded', () => {
    const { onopen } = show({ kind: ImpactKind.Component, name: 'Button', files: sites });

    expect(byId('impact')!.textContent).toContain('used in 2 places');
    expect(byId('impact-files')).toBeNull();

    (document.querySelector('[data-action="impact-files"]') as HTMLElement).click();
    flushSync();

    expect(byId('impact-files')!.textContent).toContain('src/Pricing.svelte:8');
    (byId('impact-files')!.querySelector('button') as HTMLElement).click();
    expect(onopen).toHaveBeenCalledWith({ file: 'src/Home.svelte', line: 3, col: 1 });
  });

  it('offers this element only against everywhere when an override exists', () => {
    const { ondetach } = show({ kind: ImpactKind.Component, name: 'Button', files: sites });

    expect(byId('scope-everywhere')!.getAttribute('aria-pressed')).toBe('true');
    byId('scope-element')!.click();

    expect(ondetach).toHaveBeenCalledTimes(1);
  });

  it('only warns for a token, which has no per-element override', () => {
    show({ kind: ImpactKind.Token, name: '--brand', places: 4, files: sites }, false);

    expect(byId('scope-element')).toBeNull();
    expect(byId('blast-warning')!.textContent).toContain('4 places');
  });

  it('shows nothing extra for a local element', () => {
    show({ kind: ImpactKind.Local });

    expect(byId('scope-element')).toBeNull();
    expect(byId('blast-warning')).toBeNull();
  });
});
