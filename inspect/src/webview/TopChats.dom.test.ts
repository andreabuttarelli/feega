import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TopChats from './TopChats.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (shown: boolean, onchats = vi.fn()) => {
  mounted = mount(TopChats, { target: document.body, props: { shown, label: 'chats', expanded: false, activity: null, onchats } });
  flushSync();

  return onchats;
};

describe('the chats pill in the top bar', () => {
  it('is absent while the sidebar is drawn', () => {
    show(false);

    expect(document.querySelector('[data-testid=all-chats-open]')).toBeNull();
  });

  it('stays where there is no sidebar and opens the chat list', () => {
    const onchats = show(true);
    const button = document.querySelector<HTMLButtonElement>('[data-testid=all-chats-open]')!;

    expect(button).not.toBeNull();
    button.click();
    flushSync();
    expect(onchats).toHaveBeenCalledOnce();
  });
});
