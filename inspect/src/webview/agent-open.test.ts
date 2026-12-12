import { describe, expect, it, vi } from 'vitest';
import { ToHost, type ChatRow } from '../messages';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { openAgent } from './agent-open';

const chat = (id: string, slug: string, updatedAt: number): ChatRow => ({ id, agent: 'claude' as never, slug, title: id, updatedAt, running: false });

describe('opening an agent', () => {
  it('opens its latest chat', () => {
    const tohost = vi.fn();

    openAgent(DEFAULT_AGENTS[2], [chat('old', 'copy-editor', 1), chat('new', 'copy-editor', 9), chat('x', 'ux-reviewer', 99)], tohost);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: 'new' });
  });

  it('starts a chat with its role when it has none', () => {
    const tohost = vi.fn();

    openAgent(DEFAULT_AGENTS[0], [], tohost);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiStart, agent: 'claude', slug: 'ux-reviewer' });
  });
});
