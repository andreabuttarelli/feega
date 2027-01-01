import { describe, expect, it, vi } from 'vitest';
import { ai, aiHeard, chatState, claim, hold, release } from './ai-state.svelte';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { AiState, ToHost, ToView, type ViewMessage } from '../messages';
import { chatDock } from './chat-dock.svelte';

describe('the chat dock', () => {
  it('starts no chat for a window until the host has listed the chats', () => {
    const tohost = vi.fn();
    let listed = false;
    const dock = chatDock({ tohost, chats: () => [], listed: () => listed });

    dock.show(DEFAULT_AGENTS[0]);

    expect(tohost).not.toHaveBeenCalled();
    expect(dock.slugs).toEqual([]);

    listed = true;
    dock.show(DEFAULT_AGENTS[0]);

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, slug: 'designer' }));
  });

  it('opens a named chat without waiting for the list', () => {
    const tohost = vi.fn();
    const dock = chatDock({ tohost, chats: () => [], listed: () => false });

    dock.show(DEFAULT_AGENTS[0], 'chat-1');

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiOpen, chat: 'chat-1' }));
  });

  it('starts a fresh chat with an agent that is there', () => {
    const tohost = vi.fn();
    const dock = chatDock({ tohost, chats: () => [], listed: () => true });
    ai.agents = [{ id: 'goose', label: 'Goose', installed: true, install: '', adapter: false } as never];

    dock.fresh(DEFAULT_AGENTS[0]);

    expect(tohost.mock.calls.map(([message]) => message.agent)).toEqual(['goose', 'goose']);
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, newChat: true }));
    ai.agents = [];
  });

  it('opens no other chat over a message that still waits to go', () => {
    const tohost = vi.fn();
    const store = chatState();
    const dock = chatDock({ tohost, chats: () => [], listed: () => true, first: { slug: DEFAULT_AGENTS[0].slug, store } });
    ai.agents = [{ id: 'feega', label: 'Feega', installed: true, install: '', adapter: false } as never];
    hold(store);

    dock.show(DEFAULT_AGENTS[0]);

    expect(tohost).not.toHaveBeenCalled();
    expect(dock.store(DEFAULT_AGENTS[0].slug)).toBe(store);
    expect(store.agent).toBe('feega');
    release(store);
    ai.agents = [];
  });

  it('shows one chat when the window had already asked for its own', () => {
    const tohost = vi.fn();
    const store = chatState();
    const dock = chatDock({ tohost, chats: () => [], listed: () => true, first: { slug: DEFAULT_AGENTS[0].slug, store } });
    const snapshot = (chat: string, request: string) => aiHeard({ kind: ToView.AiChat, chat, request, state: AiState.Ready, items: [], modes: [], mode: null, configs: [] } as unknown as ViewMessage);
    const early = claim(store);

    dock.show(DEFAULT_AGENTS[0]);
    snapshot('early', early);
    expect(store.chat).toBeNull();

    snapshot('docked', tohost.mock.calls[0][0].request);
    expect(store.chat).toBe('docked');
  });
});
