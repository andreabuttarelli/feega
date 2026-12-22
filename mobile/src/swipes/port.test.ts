import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Decision, single, CardKind, type SwipeCard } from '../../../packages/swipe-model/src';
import { Verdict } from '../transport/types';
import { heldPort } from './port';

const WINDOW_MS = 4000;

const card = (id: string): SwipeCard => ({ id, kind: CardKind.PageChange, agent: 'Designer', title: id, why: '', at: 0, groupKey: 'g', yesLabel: 'Yes', preview: { kind: CardKind.PageChange, route: '/', routes: ['/'], files: 0 } });

const setup = () => {
  const sent: Array<[string, Verdict]> = [];
  const trouble: Array<[string, string]> = [];
  const port = heldPort({
    windowMs: WINDOW_MS,
    send: async (id, verdict) => void sent.push([id, verdict]),
    onTrouble: (id, reason) => trouble.push([id, reason]),
    onChange: () => undefined
  });

  return { port, sent, trouble };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the held port', () => {
  it('sends nothing before the undo window ends', async () => {
    const { port, sent } = setup();
    await port.run({ ...single(card('a')) }, Decision.Yes);

    vi.advanceTimersByTime(WINDOW_MS - 1);

    expect(sent).toEqual([]);
  });

  it('sends the verdict once the window ends', async () => {
    const { port, sent } = setup();
    await port.run(single(card('a')), Decision.Yes);
    await port.run(single(card('b')), Decision.No);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(sent).toEqual([['a', Verdict.Accept], ['b', Verdict.Discard]]);
  });

  it('an undo inside the window sends nothing', async () => {
    const { port, sent } = setup();
    const held = single(card('a'));
    await port.run(held, Decision.Yes);

    const out = await port.revert(held, Decision.Yes);
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(out.ok).toBe(true);
    expect(sent).toEqual([]);
  });

  it('an undo after the send is refused', async () => {
    const { port } = setup();
    const held = single(card('a'));
    await port.run(held, Decision.Yes);
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    const out = await port.revert(held, Decision.Yes);

    expect(out.ok).toBe(false);
  });

  it('a grouped card sends every member', async () => {
    const { port, sent } = setup();
    await port.run({ ...single(card('a')), members: ['a', 'b', 'c'] }, Decision.Yes);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(sent.map(([id]) => id)).toEqual(['a', 'b', 'c']);
  });

  it('reports a send that failed', async () => {
    const trouble: Array<[string, string]> = [];
    const port = heldPort({ windowMs: WINDOW_MS, send: async () => Promise.reject(new Error('offline')), onTrouble: (id, reason) => trouble.push([id, reason]), onChange: () => undefined });
    await port.run(single(card('a')), Decision.Yes);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(trouble).toEqual([['a', 'offline']]);
  });

  it('closing the app inside the window sends nothing and gives the cards back', async () => {
    const { port, sent } = setup();
    await port.run(single(card('a')), Decision.Yes);
    await port.run(single(card('b')), Decision.No);

    const given = port.cancelAll();
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(given).toEqual(['a', 'b']);
    expect(sent).toEqual([]);
  });
});
