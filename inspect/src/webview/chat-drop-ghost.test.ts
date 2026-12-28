import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { ChatSide } from '../view-places';
import { ghostStyle } from './chat-drop';
import { activityOf, ChatActivity } from './chats-dot';
import type { ChatRow } from '../messages';

const chat = (id: string, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: null, title: id, updatedAt: 1, running: false, ...over });

describe('the ghost under a dragged chat', () => {
  it('takes the column on either side, or the window under the pointer', () => {
    expect(ghostStyle({ side: ChatSide.Left }, 400)).toContain('left: var(--rail-gap)');
    expect(ghostStyle({ side: ChatSide.Right }, 400)).toContain('left: calc(100% - var(--sh-gap) - min(400px, var(--cl-chat-max)))');
    expect(ghostStyle({ rect: { x: 10, y: 20, w: 360, h: 480 } }, 400)).toBe('left: 10px; top: 20px; width: 360px; height: 480px');
  });
});

describe('the other chats without their tiles', () => {
  it('says on the chats button that one is waiting, or working', () => {
    expect(activityOf([chat('a', { running: true })], 'a')).toBeNull();
    expect(activityOf([chat('a'), chat('b', { running: true })], 'a')).toBe(ChatActivity.Working);
    expect(activityOf([chat('b', { running: true }), chat('c', { waiting: true })], 'a')).toBe(ChatActivity.Waiting);
  });

  it('has no tile strip', () => {
    expect(existsSync(new URL('./ChatStrip.svelte', import.meta.url))).toBe(false);
  });
});
