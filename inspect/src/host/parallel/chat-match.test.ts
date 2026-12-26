import { describe, expect, it } from 'vitest';
import { matchChats } from './chat-match';

const chat = (cwd: string) => ({ id: 'c1', title: 'chat', at: 1, running: false, cwd });

describe('matchChats', () => {
  it('keeps a chat whose cwd uses backslashes inside its worktree', () => {
    const matched = matchChats(['D:\\work\\app'], [chat('D:\\work\\app\\src')]);

    expect(matched.orphans).toEqual([]);
    expect(matched.byTree.get('D:\\work\\app')?.map((row) => row.id)).toEqual(['c1']);
  });
});
