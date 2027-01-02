import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToHost, type ChatRow } from '../messages';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { latestOf, openAgent, mainInstead } from './agent-open';
import { ai, chatState } from './ai-state.svelte';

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

describe('a new chat on a computer without the role provider', () => {
  const found = (id: string, installed: boolean) => ({ id, label: id, installed, install: '', adapter: false }) as never;
  const started = (provider: string) => {
    const tohost = vi.fn();
    const store = chatState();
    openAgent({ ...DEFAULT_AGENTS[0], provider }, [], tohost, store);

    return [tohost.mock.calls[0][0].agent, store.agent];
  };

  afterEach(() => (ai.agents = []));

  it('starts with the agent that is there', () => {
    ai.agents = [found('claude', false), found('goose', true)];

    expect(started('claude')).toEqual(['goose', 'goose']);
  });

  it('keeps a chosen agent that is there, whatever ranks above it', () => {
    ai.agents = [found('claude', true), found('goose', true)];

    expect(started('goose')).toEqual(['goose', 'goose']);
  });

  it('keeps the role provider when no agent is there', () => {
    ai.agents = [found('claude', false), found('goose', false)];

    expect(started('claude')).toEqual(['claude', 'claude']);
  });
});

describe('the main chat when a panel holds its chat after a reload', () => {
  const rows = [
    { id: 'clicked', slug: null, updatedAt: 1 },
    { id: 'newer', slug: null, updatedAt: 2 },
    { id: 'fresh', slug: null, updatedAt: 3 }
  ] as never;

  it('goes back to the chat it showed', () => {
    expect(mainInstead(rows, new Set(['fresh']), 'clicked')?.id).toBe('clicked');
  });

  it('takes the latest free one when that chat is held or gone', () => {
    expect(mainInstead(rows, new Set(['fresh']), 'fresh')?.id).toBe('newer');
    expect(mainInstead(rows, new Set(), null)?.id).toBe('fresh');
  });
});

describe('the chat an agent opens by itself', () => {
  it('is one of this project, never one of another project', () => {
    expect(latestOf([chat('mine', 'designer', 1), chat('away:2222222222222222:other', 'designer', 2)], 'designer')?.id).toBe('mine');
  });
});
