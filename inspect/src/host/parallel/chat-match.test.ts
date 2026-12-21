import { describe, expect, it } from 'vitest';
import { matchChats, type ChatFact } from './chat-match';

const chat = (id: string, cwd: string): ChatFact => ({ id, title: id, at: 1, running: false, cwd });

describe('matchChats', () => {
  it('puts a chat on the worktree its agent ran in', () => {
    const found = matchChats(['/p', '/p-wt/a'], [chat('1', '/p-wt/a'), chat('2', '/p')]);

    expect(found.byTree.get('/p-wt/a')?.map((c) => c.id)).toEqual(['1']);
    expect(found.byTree.get('/p')?.map((c) => c.id)).toEqual(['2']);
  });

  it('matches a folder inside a worktree, not a sibling with the same prefix', () => {
    const found = matchChats(['/p', '/p-wt'], [chat('1', '/p-wt/app'), chat('2', '/p-other')]);

    expect(found.byTree.get('/p-wt')?.map((c) => c.id)).toEqual(['1']);
    expect(found.orphans.map((c) => c.id)).toEqual(['2']);
  });

  it('prefers the nested worktree over its parent', () => {
    const found = matchChats(['/p', '/p/.feega/worktrees/a'], [chat('1', '/p/.feega/worktrees/a')]);

    expect(found.byTree.get('/p/.feega/worktrees/a')?.map((c) => c.id)).toEqual(['1']);
    expect(found.byTree.get('/p')).toEqual([]);
  });
});
