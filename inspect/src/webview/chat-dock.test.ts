import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { ToHost } from '../messages';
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
});
