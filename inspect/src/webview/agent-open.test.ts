import { describe, expect, it, vi } from 'vitest';
import { ToHost, type ChatRow } from '../messages';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { openAgent } from './agent-open';
import { chatState } from './ai-state.svelte';

const chat = (id: string, slug: string, updatedAt: number): ChatRow => ({ id, agent: 'claude' as never, slug, title: id, updatedAt, running: false });

describe('opening an agent', () => {
  it('opens its latest chat', () => {
    const tohost = vi.fn();

    openAgent(DEFAULT_AGENTS[2], [chat('old', 'seo-geo', 1), chat('new', 'seo-geo', 9), chat('x', 'designer', 99)], tohost);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: 'new' });
  });

  it('starts a chat with its role when it has none', () => {
    const tohost = vi.fn();

    openAgent(DEFAULT_AGENTS[0], [], tohost);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiStart, agent: 'claude', slug: 'designer' });
  });

  it('marks the chat store with the role provider so no default agent starts a second chat', () => {
    const store = chatState();

    openAgent({ ...DEFAULT_AGENTS[0], provider: 'codex' }, [], vi.fn(), store);

    expect(store.agent).toBe('codex');
  });

  it('leaves the store alone when it opens a chat that already exists', () => {
    const store = chatState();

    openAgent(DEFAULT_AGENTS[0], [chat('old', 'designer', 1)], vi.fn(), store);

    expect(store.agent).toBeNull();
  });

  it('opens the chat a first request started without a slug in the quick ask window', () => {
    const tohost = vi.fn();

    openAgent(DEFAULT_AGENTS[0], [{ ...chat('first', 'x', 5), slug: null }], tohost);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: 'first' });
  });

  it('leaves a chat without a slug out of other windows', () => {
    const tohost = vi.fn();

    openAgent(DEFAULT_AGENTS[2], [{ ...chat('first', 'x', 5), slug: null }], tohost);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiStart, agent: 'claude', slug: 'seo-geo' });
  });
});
