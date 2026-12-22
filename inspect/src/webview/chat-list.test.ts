import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { AgentStatus } from './agent-status';
import { projectRows } from './chat-list';

const chat = (slug: string, extra: Partial<ChatRow> = {}): ChatRow => ({ id: `chat-${slug}`, agent: 'claude' as never, slug, title: `${slug} title`, updatedAt: 1, running: false, ...extra });

describe('chat list', () => {
  it('lists every chat of the project, the ones waiting for the user first, then the working ones', () => {
    const chats = [chat('a'), chat('b', { running: true }), chat('c', { waiting: true, running: true }), chat('d')];
    const rows = projectRows(chats, { d: 1 }, {});

    expect(rows.map((row) => [row.slug, row.status])).toEqual([
      ['c', AgentStatus.NeedsReply],
      ['b', AgentStatus.Working],
      ['d', AgentStatus.Done],
      ['a', AgentStatus.Idle]
    ]);
  });

  it('lists several chats of the same agent, the most recent first inside a state', () => {
    const rows = projectRows([chat('a', { id: 'old', updatedAt: 1 }), chat('a', { id: 'new', updatedAt: 5 })], {}, {});

    expect(rows.map((row) => row.id)).toEqual(['new', 'old']);
  });

  it('marks only the latest chat of an agent as done when it has unread work', () => {
    const rows = projectRows([chat('a', { id: 'old', updatedAt: 1 }), chat('a', { id: 'new', updatedAt: 5 })], { a: 1 }, {});

    expect(rows.map((row) => [row.id, row.status])).toEqual([['new', AgentStatus.Done], ['old', AgentStatus.Idle]]);
  });

  it('shows the chat title and the branch of its worktree, not the folder name', () => {
    const branches = { '/tmp/real-chats-x9/worktrees/ab12': 'fix/hero' };
    const rows = projectRows([chat('a', { id: 'n', title: 'new', cwd: '/tmp/real-chats-x9/worktrees/ab12' }), chat('b', { title: '', cwd: '/elsewhere' })], {}, branches);

    expect(rows.find((row) => row.id === 'n')).toMatchObject({ title: 'new', branch: 'fix/hero' });
    expect(rows.find((row) => row.slug === 'b')).toMatchObject({ title: 'New chat', branch: '' });
  });

  it('leaves out the chats that belong to no agent and the ones a delegate started', () => {
    const rows = projectRows([chat('a'), { ...chat('x'), slug: null }, chat('y', { parent: 'chat-a' })], {}, {});

    expect(rows.map((row) => row.slug)).toEqual(['a']);
  });
});
