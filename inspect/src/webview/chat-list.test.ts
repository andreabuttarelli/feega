import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { AgentStatus } from './agent-status';
import { listRows, worktreeName } from './chat-list';

const chat = (slug: string, extra: Partial<ChatRow> = {}): ChatRow => ({ id: `chat-${slug}`, agent: 'claude' as never, slug, title: `${slug} title`, updatedAt: 1, running: false, ...extra });

describe('chat list', () => {
  it('names the worktree after the last folder of the chat directory', () => {
    expect(worktreeName('/repo/.feega/worktrees/fix-header')).toBe('fix-header');
    expect(worktreeName('/repo/')).toBe('repo');
    expect(worktreeName(undefined)).toBe('');
  });

  it('puts the chats waiting for the user first, then the working ones', () => {
    const chats = [chat('a'), chat('b', { running: true }), chat('c'), chat('d')];
    const rows = listRows(['a', 'b', 'c', 'd'], chats, ['c'], { d: 1 });

    expect(rows.map((row) => [row.slug, row.status])).toEqual([
      ['c', AgentStatus.NeedsReply],
      ['b', AgentStatus.Working],
      ['d', AgentStatus.Done],
      ['a', AgentStatus.Idle]
    ]);
  });

  it('keeps the open order inside the same state', () => {
    const rows = listRows(['x', 'y'], [chat('x'), chat('y')], [], {});

    expect(rows.map((row) => row.slug)).toEqual(['x', 'y']);
  });

  it('shows the last chat title and its worktree', () => {
    const [row] = listRows(['a'], [chat('a', { title: 'old', updatedAt: 1 }), chat('a', { id: 'n', title: 'new', updatedAt: 2, cwd: '/repo/.feega/worktrees/hero' })], [], {});

    expect(row).toMatchObject({ title: 'new', worktree: 'hero' });
  });
});
