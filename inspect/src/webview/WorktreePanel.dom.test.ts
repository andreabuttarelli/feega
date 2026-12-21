import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorktreePanel from './WorktreePanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('WorktreePanel', () => {
  it('Escape closes the panel and does not reach the canvas behind it', () => {
    const onclose = vi.fn();
    const canvas = vi.fn();
    window.addEventListener('keydown', canvas);
    mounted = mount(WorktreePanel, { target: document.body, props: { onclose } });
    flushSync();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.removeEventListener('keydown', canvas);

    expect(onclose).toHaveBeenCalledTimes(1);
    expect(canvas).not.toHaveBeenCalled();
  });
});
