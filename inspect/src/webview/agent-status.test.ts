import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { AgentStatus, finished, tally, savedUnread, lastTitle, runningOf, statusOf } from './agent-status';

const chat = (id: string, slug: string | null, running: boolean, updatedAt = 1, title = id): ChatRow => ({ id, agent: 'claude' as never, slug, title, updatedAt, running });

describe('agent status', () => {
  it('is working while one of its chats runs', () => {
    expect(statusOf('a', [chat('1', 'a', true)], {}, null)).toBe(AgentStatus.Working);
  });

  it('is done when it finished and nobody has looked yet', () => {
    expect(statusOf('a', [chat('1', 'a', false)], { a: 2 }, null)).toBe(AgentStatus.Done);
  });

  it('needs a reply when the open chat of that agent waits for an answer', () => {
    expect(statusOf('a', [chat('1', 'a', true)], {}, 'a')).toBe(AgentStatus.NeedsReply);
  });

  it('needs a reply when any chat of that agent waits, open or not', () => {
    expect(statusOf('a', [{ ...chat('1', 'a', true), waiting: true }], {}, null)).toBe(AgentStatus.NeedsReply);
    expect(statusOf('b', [{ ...chat('1', 'a', true), waiting: true }], {}, null)).toBe(AgentStatus.Idle);
  });

  it('counts nothing for any chat that is being read, however many are on screen', () => {
    expect(tally({}, ['a', 'b', 'c'], ['a', 'c'])).toEqual({ b: 1 });
  });

  it('is idle otherwise', () => {
    expect(statusOf('a', [chat('1', 'a', false)], {}, null)).toBe(AgentStatus.Idle);
    expect(statusOf('b', [chat('1', 'a', true)], {}, null)).toBe(AgentStatus.Idle);
  });

  it('spots the agents whose chat just stopped running', () => {
    const before = runningOf([chat('1', 'a', true), chat('2', 'b', true), chat('3', null, true)]);

    expect(finished(before, [chat('1', 'a', false), chat('2', 'b', true), chat('3', null, false)])).toEqual(['a']);
  });

  it('names the latest chat of an agent', () => {
    expect(lastTitle('a', [chat('1', 'a', false, 1, 'Old'), chat('2', 'a', false, 5, 'New'), chat('3', 'b', false, 9, 'Other')])).toBe('New');
  });

  it('adds one unread per finished run and skips the agent being read', () => {
    expect(tally({ a: 1 }, ['a', 'b', 'a'], ['b'])).toEqual({ a: 3 });
  });

  it('keeps only positive whole counts from saved prefs', () => {
    expect(savedUnread({ a: 2, b: 0, c: -1, d: 1.5, e: 'x' } as never)).toEqual({ a: 2 });
    expect(savedUnread(undefined)).toEqual({});
  });
});

