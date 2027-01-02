import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import type { SubagentView } from '../host/ai/subagents';
import { ai } from './ai-state.svelte';
import BackgroundIndicator from './BackgroundIndicator.svelte';
import { Placement } from './background-kinds';

const chat = (id: string, more: Partial<ChatRow> = {}) => ({ id, title: id, slug: null, ...more }) as ChatRow;
const subagent = (id: string, owner: string) => ({ id, chat: owner, name: id, status: '', startedAt: 1 }) as SubagentView;

let shown: ReturnType<typeof mount> | null = null;

const labelIn = (props: { placement: Placement; chat?: string | null }) => {
  shown = mount(BackgroundIndicator, { target: document.body, props });
  flushSync();

  return document.querySelector('[data-testid="background-indicator"]')?.getAttribute('aria-label') ?? null;
};

afterEach(() => {
  shown && unmount(shown);
  shown = null;
  Object.assign(ai, { chats: [], subagents: [] });
});

describe('the work in the background shown in a chat', () => {
  const start = () => Object.assign(ai, { chats: [chat('one'), chat('two'), chat('three'), chat('helper', { parent: 'two', running: true })], subagents: [subagent('a', 'one'), subagent('b', 'one')] });

  it('counts only the subagents of that chat', () => {
    start();
    expect(labelIn({ placement: Placement.Chat, chat: 'one' })).toBe('2 subagents working');
  });

  it('counts a delegated agent in the chat that started it', () => {
    start();
    expect(labelIn({ placement: Placement.Chat, chat: 'two' })).toBe('1 agent working');
  });

  it('shows nothing in a chat that started nothing, or is not born yet', () => {
    start();
    expect(labelIn({ placement: Placement.Chat, chat: 'three' })).toBeNull();
    unmount(shown!);
    expect(labelIn({ placement: Placement.Chat, chat: null })).toBeNull();
  });

  it('counts the whole project in the rail', () => {
    start();
    expect(labelIn({ placement: Placement.Rail })).toBe('3 agents working');
  });
});
