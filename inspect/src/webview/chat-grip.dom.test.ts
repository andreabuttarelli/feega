import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import ChatGrip from './ChatGrip.svelte';
import { ChatSide } from '../view-places';

describe('the chat grip', () => {
  let shown: Record<string, unknown> | null = null;
  afterEach(() => {
    shown && unmount(shown);
    document.body.innerHTML = '';
  });

  it('docks with the arrow keys', () => {
    const onside = vi.fn();
    shown = mount(ChatGrip, { target: document.body, props: { onside } });
    flushSync();
    const grip = document.querySelector('[data-chat-grip]')!;

    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));

    expect(onside.mock.calls).toEqual([[ChatSide.Right], [ChatSide.Left]]);
  });
});
