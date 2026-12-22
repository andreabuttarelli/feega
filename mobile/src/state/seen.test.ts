import { describe, expect, it } from 'vitest';
import type { Thread } from '../transport/types';
import { isUnread, markSeen, withBaseline } from './seen';

const thread = (id: string, updatedAt: number, running = false): Thread => ({ id, agent: 'claude', title: id, last: '', updatedAt, running, project: 'site' });

describe('unread marks', () => {
  it('does not mark chats unread the first time they are seen', () => {
    const seen = withBaseline({}, [thread('a', 10), thread('b', 20)]);

    expect(isUnread(thread('a', 10), seen)).toBe(false);
    expect(isUnread(thread('b', 20), seen)).toBe(false);
  });

  it('keeps what was already known when a baseline is taken', () => {
    expect(withBaseline({ a: 5 }, [thread('a', 10)])).toEqual({ a: 5 });
  });

  it('marks a chat unread once it moves after it was last seen', () => {
    const seen = withBaseline({}, [thread('a', 10)]);

    expect(isUnread(thread('a', 11), seen)).toBe(true);
  });

  it('does not mark a chat unread while it is still running', () => {
    expect(isUnread(thread('a', 99, true), { a: 10 })).toBe(false);
  });

  it('clears the mark once the chat is seen', () => {
    const seen = markSeen({ a: 10 }, 'a', 11);

    expect(isUnread(thread('a', 11), seen)).toBe(false);
  });

  it('never moves a seen time backwards', () => {
    expect(markSeen({ a: 50 }, 'a', 11)).toEqual({ a: 50 });
  });

  it('forgets chats that no longer exist', () => {
    expect(withBaseline({ gone: 1, a: 5 }, [thread('a', 10)])).toEqual({ a: 5 });
  });
});
