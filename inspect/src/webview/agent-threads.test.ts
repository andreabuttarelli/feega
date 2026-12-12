import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { ThreadKind, filterThreads, threadsOf } from './agent-threads';

const NOW = 10 * 3_600_000;
const chat = (id: string, title: string, updatedAt: number, running = false): ChatRow => ({ id, agent: 'claude' as never, title, updatedAt, running });
const run = { at: NOW - 2 * 3_600_000, names: ['Ana', 'Bo'], yes: 1, total: 2, report: '' };

describe('agent threads', () => {
  it('lists chats and test runs, newest first', () => {
    const rows = threadsOf([chat('a', 'Make cards same height', NOW - 60_000)], [run], NOW, null);

    expect(rows.map((row) => row.kind)).toEqual([ThreadKind.Chat, ThreadKind.Test]);
    expect(rows[0]).toMatchObject({ title: 'Make cards same height', ago: '1m' });
    expect(rows[1]).toMatchObject({ title: 'Test with Ana, Bo', preview: '1 of 2 would buy', ago: '2h' });
  });

  it('names an untitled chat', () => {
    expect(threadsOf([chat('a', '', NOW)], [], NOW, null)[0].title).toBe('New chat');
  });

  it('shows the last message of the open chat and a running mark', () => {
    const rows = threadsOf([chat('a', 'x', NOW, true)], [], NOW, { chat: 'a', last: 'Done, cards are aligned.' });

    expect(rows[0]).toMatchObject({ preview: 'Done, cards are aligned.', running: true });
  });

  it('seeds the avatar per thread', () => {
    const [one, two] = threadsOf([chat('a', 'x', NOW), chat('b', 'x', NOW - 1)], [], NOW, null);

    expect(one.seed).not.toBe(two.seed);
  });

  it('filters by title, case blind', () => {
    const rows = threadsOf([chat('a', 'Make cards same height', NOW), chat('b', 'Fix footer', NOW - 1)], [], NOW, null);

    expect(filterThreads(rows, 'CARDS').map((row) => row.id)).toEqual(['a']);
    expect(filterThreads(rows, '  ')).toHaveLength(2);
  });
});
