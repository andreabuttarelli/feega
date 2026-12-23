import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import AppFrame from './AppFrame.svelte';
import { liveProps } from './live-props.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const SAME_ADDRESS = 'http://127.0.0.1:24100/pricing';
const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=app-frame]');

describe('a preview server that restarts on the same address', () => {
  it('loads the single page preview again', () => {
    const props = liveProps({
      generation: 1,
      mounted: (node: HTMLIFrameElement) => {
        node.src = SAME_ADDRESS;
      },
      loaded: () => undefined,
      style: ''
    });
    mounted = mount(AppFrame as never, { target: document.body, props });
    flushSync();
    const before = iframe();
    expect(before).not.toBeNull();

    props.generation = 2;
    flushSync();

    expect(iframe()).not.toBeNull();
    expect(iframe()).not.toBe(before);
    expect(iframe()?.getAttribute('src')).toBe(SAME_ADDRESS);
  });
});
