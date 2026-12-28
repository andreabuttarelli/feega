import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import ChatHeader from './ChatHeader.svelte';

describe('the chats above the conversation', () => {
  let shown: Record<string, unknown> | null = null;
  afterEach(() => {
    shown && unmount(shown);
    shown = null;
    document.body.innerHTML = '';
  });

  it('opens every chat from the header', () => {
    const onchats = vi.fn();
    shown = mount(ChatHeader, { target: document.body, props: { project: 'shop', folders: [], onchats } });
    flushSync();

    document.querySelector<HTMLButtonElement>('[data-testid="all-chats-open"]')!.click();

    expect(onchats).toHaveBeenCalledOnce();
  });
});
