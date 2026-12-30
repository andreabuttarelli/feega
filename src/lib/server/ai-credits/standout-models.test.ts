import { describe, expect, it, vi } from 'vitest';
import { standoutBook } from './standout-models';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-30T12:00:00Z');
const daysAgo = (days: number) => (NOW - days * DAY_MS) / 1000;

const MODELS = [
  { id: 'claude-opus-5-6', gateway: 'anthropic/claude-opus-5.6' },
  { id: 'a/one', gateway: 'a/one' },
  { id: 'b/two', gateway: 'b/two' },
  { id: 'c/three', gateway: 'c/three' }
];
const CATALOGUE = [
  { id: 'anthropic/claude-opus-5.6', name: 'Claude Opus 5.6', released: daysAgo(9) },
  { id: 'a/one', name: 'One', released: daysAgo(200) },
  { id: 'b/two', name: 'Two', released: daysAgo(15) },
  { id: 'c/three', name: 'Three', released: daysAgo(90) },
  { id: 'z/unsold', name: 'Unsold', released: daysAgo(1) }
];
const row = (date: string, name: string, share_percent: number, metric = 'tokens') => ({ date, name, share_percent, metric });
const RANKED = [
  row('2026-12-29', 'Three', 90),
  row('2026-12-30', 'One', 5),
  row('2026-12-30', 'Other', 40),
  row('2026-12-30', 'Unsold', 30),
  row('2026-12-30', 'Two', 20),
  row('2026-12-30', 'Claude Opus 5.6', 10),
  row('2026-12-30', 'Three', 1),
  row('2026-12-30', 'Three', 99, 'requests')
];

function bookOn({ rows = RANKED, rankingUp = true }: { rows?: unknown[]; rankingUp?: boolean } = {}) {
  let time = NOW;
  const send = vi.fn(async (from: string) => {
    if (!from.includes('leaderboard')) {
      return Response.json({ data: CATALOGUE });
    }

    return rankingUp ? Response.json({ rows }) : new Response('', { status: 500 });
  });
  const book = standoutBook({ send: send as unknown as typeof fetch, models: MODELS, now: () => time });

  return { book, send, pass: (ms: number) => (time += ms) };
}

describe('the models that stand out in the menu', () => {
  it('names the three most used today among the ones we sell, most used first', async () => {
    expect((await bookOn().book.read()).popular).toEqual(['b/two', 'claude-opus-5-6', 'a/one']);
  });

  it('calls new only what came out in the last two weeks', async () => {
    expect((await bookOn().book.read()).fresh).toEqual(['claude-opus-5-6']);
  });

  it('names no popular model when the ranking does not answer, and still knows the new ones', async () => {
    expect(await bookOn({ rankingUp: false }).book.read()).toEqual({ popular: [], fresh: ['claude-opus-5-6'] });
  });

  it('survives a ranking with an unknown shape', async () => {
    expect((await bookOn({ rows: [null, { name: 3 }] }).book.read()).popular).toEqual([]);
  });

  it('asks once a day, and again within the hour after a failure', async () => {
    const well = bookOn();
    await well.book.read();
    well.pass(DAY_MS / 2);
    await well.book.read();
    expect(well.send).toHaveBeenCalledTimes(2);

    const down = bookOn({ rankingUp: false });
    await down.book.read();
    down.pass(DAY_MS / 24);
    await down.book.read();
    expect(down.send).toHaveBeenCalledTimes(4);
  });
});
