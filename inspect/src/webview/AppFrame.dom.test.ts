import { flushSync, mount, unmount } from 'svelte';
import { expect, test } from 'vitest';
import AppFrame from './AppFrame.svelte';

test('a scaled app frame stays on its page box', () => {
  const frame = mount(AppFrame, { target: document.body, props: { generation: 0, mounted: () => undefined, loaded: () => undefined, style: 'transform:scale(0.5)' } });
  flushSync();

  expect(document.querySelector('iframe')?.style.transformOrigin).toBe('0 0');

  unmount(frame);
});
