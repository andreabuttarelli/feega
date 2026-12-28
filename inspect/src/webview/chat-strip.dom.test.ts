import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import ChatHeader from './ChatHeader.svelte';
import { tilesOf } from './chat-panels';
import type { ChatRow } from '../messages';

const chat = (id: string, title: string, running = false): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: null, title, updatedAt: 1, running });

describe('the chats above the conversation', () => {
  let shown: Record<string, unknown> | null = null;
  afterEach(() => {
    shown && unmount(shown);
    shown = null;
    document.body.innerHTML = '';
  });

  it('makes no tile for a chat nobody has started', () => {
    const chats = [chat('a', 'Tidy the hero'), chat('blank', ''), chat('busy', '', true)];

    expect(tilesOf(chats, ['a', 'blank'], 'blank').map((one) => one.id)).toEqual(['a', 'busy']);
  });

  it('opens every chat from the header', () => {
    const onchats = vi.fn();
    shown = mount(ChatHeader, { target: document.body, props: { project: 'shop', folders: [], onchats } });
    flushSync();

    document.querySelector<HTMLButtonElement>('[data-testid="all-chats-open"]')!.click();

    expect(onchats).toHaveBeenCalledOnce();
  });
});
