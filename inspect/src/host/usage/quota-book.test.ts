import { describe, expect, it, vi } from 'vitest';
import { quotaBook } from './quota-book';

const FULL = { windows: [{ percent: 40 }] };

describe('the last limits each agent reported', () => {
  const setup = () => {
    let now = 1_000;
    const book = quotaBook(() => now);

    return { book, later: (ms: number) => (now += ms) };
  };

  it('asks an agent at most once a minute and keeps the answer with its time', async () => {
    const { book, later } = setup();
    const read = vi.fn(async () => FULL);

    await book.ask([{ agent: 'claude', read }]);
    later(59_000);
    await book.ask([{ agent: 'claude', read }, { agent: 'claude', read }]);

    expect(read).toHaveBeenCalledTimes(1);
    expect(book.all()).toEqual({ claude: { quota: FULL, at: 1_000 } });

    later(1_000);
    await book.ask([{ agent: 'claude', read }]);

    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps the last answer when the next one fails', async () => {
    const { book, later } = setup();

    await book.ask([{ agent: 'codex', read: async () => FULL }]);
    later(60_000);
    await book.ask([{ agent: 'codex', read: async () => Promise.reject(new Error('offline')) }]);

    expect(book.all().codex).toEqual({ quota: FULL, at: 1_000 });
  });

  it('says signed out only when the agent said so', async () => {
    const { book } = setup();

    await book.ask([{ agent: 'codex', read: async () => Promise.reject(Object.assign(new Error('Authentication required'), { code: -32000 })) }]);

    expect(book.all().codex).toEqual({ signedOut: true, at: 1_000 });
  });

  it('takes what an agent sends by itself', () => {
    const { book } = setup();

    book.heard('claude', FULL);

    expect(book.all().claude).toEqual({ quota: FULL, at: 1_000 });
  });
});
