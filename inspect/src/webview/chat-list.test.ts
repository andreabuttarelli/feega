import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { AgentStatus } from './agent-status';
import { projectRows, worktreeName } from './chat-list';

const chat = (slug: string, extra: Partial<ChatRow> = {}): ChatRow => ({ id: `chat-${slug}`, agent: 'claude' as never, slug, title: `${slug} title`, updatedAt: 1, running: false, ...extra });

describe('chat list', () => {
  it('names the worktree after the last folder of the chat directory', () => {
    expect(worktreeName('/repo/.feega/worktrees/fix-header')).toBe('fix-header');
    expect(worktreeName('/repo/')).toBe('repo');
    expect(worktreeName(undefined)).toBe('');
  });

  it('lists every chat of the project, the ones waiting for the user first, then the working ones', () => {
    const chats = [chat('a'), chat('b', { running: true }), chat('c', { waiting: true, running: true }), chat('d')];
    const rows = projectRows(chats, { d: 1 });

    expect(rows.map((row) => [row.slug, row.status])).toEqual([
      ['c', AgentStatus.NeedsReply],
      ['b', AgentStatus.Working],
      ['d', AgentStatus.Done],
      ['a', AgentStatus.Idle]
    ]);
  });

  it('lists several chats of the same agent, the most recent first inside a state', () => {
    const rows = projectRows([chat('a', { id: 'old', updatedAt: 1 }), chat('a', { id: 'new', updatedAt: 5 })], {});

    expect(rows.map((row) => row.id)).toEqual(['new', 'old']);
  });

  it('marks only the latest chat of an agent as done when it has unread work', () => {
    const rows = projectRows([chat('a', { id: 'old', updatedAt: 1 }), chat('a', { id: 'new', updatedAt: 5 })], { a: 1 });

    expect(rows.map((row) => [row.id, row.status])).toEqual([['new', AgentStatus.Done], ['old', AgentStatus.Idle]]);
  });

  it('shows the chat title and its worktree, and a placeholder for an empty title', () => {
    const rows = projectRows([chat('a', { id: 'n', title: 'new', cwd: '/repo/.feega/worktrees/hero' }), chat('b', { title: '' })], {});

    expect(rows.find((row) => row.id === 'n')).toMatchObject({ title: 'new', worktree: 'hero' });
    expect(rows.find((row) => row.slug === 'b')?.title).toBe('New chat');
  });

  it('leaves out the chats that belong to no agent and the ones a delegate started', () => {
    const rows = projectRows([chat('a'), { ...chat('x'), slug: null }, chat('y', { parent: 'chat-a' })], {});

    expect(rows.map((row) => row.slug)).toEqual(['a']);
  });
});
