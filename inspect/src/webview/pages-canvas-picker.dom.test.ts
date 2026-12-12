import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import PickerHarness from './PickerHarness.svelte';

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = FakeObserver as never;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const desktopFrame = () => document.querySelector('[data-testid=canvas-frame][data-key="/blog/[slug]::desktop"]')!;
const srcOfCard = () => desktopFrame().querySelector('iframe')?.getAttribute('src');

describe('the value picker of a dynamic frame, in the Flows canvas', () => {
  it('moves the card to the chosen path: a new live page, and never the old picture', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 3000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 3000 });
    mounted = mount(PickerHarness, { target: document.body });
    flushSync();
    await wait(900);
    flushSync();

    expect(srcOfCard()).toContain('/blog/primo-post');

    (document.querySelector('[data-testid="example-picker"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait(100);
    (document.querySelector('[data-path="/blog/secondo-post"]') as HTMLElement).click();
    await wait(900);
    flushSync();

    expect(srcOfCard()).toContain('/blog/secondo-post');
    expect(srcOfCard()).not.toContain('primo-post');
  });
});
