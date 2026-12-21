import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorktreeSwitcher from './WorktreeSwitcher.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('WorktreeSwitcher', () => {
  it('Escape closes the switcher and does not reach the canvas behind it', () => {
    const onclose = vi.fn();
    const canvas = vi.fn();
    window.addEventListener('keydown', canvas);
    mounted = mount(WorktreeSwitcher, { target: document.body, props: { onclose } });
    flushSync();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.removeEventListener('keydown', canvas);

    expect(onclose).toHaveBeenCalledTimes(1);
    expect(canvas).not.toHaveBeenCalled();
  });
});
