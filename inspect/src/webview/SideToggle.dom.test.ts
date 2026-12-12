import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SideToggle from './SideToggle.svelte';
import { Side } from './side-toggle';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (props: Partial<{ side: Side; on: boolean; disabled: boolean; onclick: () => void }> = {}) => {
  mounted = mount(SideToggle, { target: document.body, props: { side: Side.Left, on: true, title: 'Layers', testid: 'left-toggle', onclick: () => undefined, ...props } });
  flushSync();

  return document.querySelector('[data-testid="left-toggle"]') as HTMLButtonElement;
};

describe('the side bar toggle', () => {
  it('is an icon button that shows whether its bar is open', () => {
    expect(show().classList.contains('on')).toBe(true);
    unmount(mounted!);
    expect(show({ on: false }).classList.contains('on')).toBe(false);
  });

  it('draws the panel of its side', () => {
    expect(show({ side: Side.Left }).querySelector('svg')?.getAttribute('class')).toContain('panel-left');
    unmount(mounted!);
    document.body.innerHTML = '';
    mounted = mount(SideToggle, { target: document.body, props: { side: Side.Right, on: true, title: 'Sidebar', testid: 'bar-toggle', onclick: () => undefined } });
    flushSync();

    expect(document.querySelector('[data-testid="bar-toggle"] svg')?.getAttribute('class')).toContain('panel-right');
  });

  it('reports a click and ignores it while disabled', () => {
    const onclick = vi.fn();
    show({ onclick }).click();
    expect(onclick).toHaveBeenCalledTimes(1);
    unmount(mounted!);
    show({ onclick, disabled: true }).click();
    expect(onclick).toHaveBeenCalledTimes(1);
  });
});
