import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Decision, single, CardKind, type SwipeCard } from '../../../packages/swipe-model/src';
import { Unreachable, Verdict } from '../transport/types';
import { Pending } from './pending';
import { heldPort } from './port';

const WINDOW_MS = 4000;

const card = (id: string): SwipeCard => ({ id, kind: CardKind.PageChange, agent: 'Designer', title: id, why: '', at: 0, groupKey: 'g', yesLabel: 'Yes', preview: { kind: CardKind.PageChange, route: '/', routes: ['/'], files: 0 } });

const memory = () => ({ load: async () => null, save: async () => undefined });

const setup = async () => {
  const sent: Array<[string, Verdict]> = [];
  const trouble: Array<[string, string]> = [];
  const pending = await Pending.open(memory());
  const port = heldPort({
    windowMs: WINDOW_MS,
    pending,
    send: async (id, verdict) => void sent.push([id, verdict]),
    onTrouble: (id, reason) => trouble.push([id, reason]),
    onChange: () => undefined
  });

  return { port, sent, trouble, pending };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the held port', () => {
  it('sends an answer written while the computer was away once its question is listed again', async () => {
    const pending = await Pending.open(memory());
    const sent: unknown[] = [];
    const port = heldPort({ windowMs: WINDOW_MS, pending, send: async (...args) => void sent.push(args), onTrouble: () => undefined, onChange: () => undefined });
    pending.add('note:a', Verdict.Reply, 'Short');

    await port.redeliver(new Set());
    await port.redeliver(new Set(['note:a']));
    await port.redeliver(new Set(['note:a']));

    expect(sent).toEqual([['note:a', Verdict.Reply, 'Short']]);
  });

  it('sends nothing before the undo window ends', async () => {
    const { port, sent } = await setup();
    await port.run({ ...single(card('a')) }, Decision.Yes);

    vi.advanceTimersByTime(WINDOW_MS - 1);

    expect(sent).toEqual([]);
  });

  it('sends the verdict once the window ends', async () => {
    const { port, sent } = await setup();
    await port.run(single(card('a')), Decision.Yes);
    await port.run(single(card('b')), Decision.No);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(sent).toEqual([['a', Verdict.Accept], ['b', Verdict.Discard]]);
  });

  it('an undo inside the window sends nothing', async () => {
    const { port, sent } = await setup();
    const held = single(card('a'));
    await port.run(held, Decision.Yes);

    const out = await port.revert(held, Decision.Yes);
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(out.ok).toBe(true);
    expect(sent).toEqual([]);
  });

  it('an undo after the send is refused', async () => {
    const { port } = await setup();
    const held = single(card('a'));
    await port.run(held, Decision.Yes);
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    const out = await port.revert(held, Decision.Yes);

    expect(out.ok).toBe(false);
  });

  it('a grouped card sends every member', async () => {
    const { port, sent } = await setup();
    await port.run({ ...single(card('a')), members: ['a', 'b', 'c'] }, Decision.Yes);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(sent.map(([id]) => id)).toEqual(['a', 'b', 'c']);
  });

  it('reports a send that failed', async () => {
    const trouble: Array<[string, string]> = [];
    const port = heldPort({ windowMs: WINDOW_MS, pending: await Pending.open(memory()), send: async () => Promise.reject(new Error('offline')), onTrouble: (id, reason) => trouble.push([id, reason]), onChange: () => undefined });
    await port.run(single(card('a')), Decision.Yes);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(trouble).toEqual([['a', 'offline']]);
  });

  it('leaving the app sends the held decisions at once', async () => {
    const { port, sent } = await setup();
    await port.run(single(card('a')), Decision.Yes);
    await port.run(single(card('b')), Decision.No);

    port.flushAll();
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(sent).toEqual([['a', Verdict.Accept], ['b', Verdict.Discard]]);
  });

  it('a decision sent on leaving cannot be undone any more', async () => {
    const { port } = await setup();
    const held = single(card('a'));
    await port.run(held, Decision.Yes);
    port.flushAll();

    expect((await port.revert(held, Decision.Yes)).ok).toBe(false);
  });

  it('keeps a decision the computer could not receive, without alarming', async () => {
    const trouble: string[] = [];
    const pending = await Pending.open(memory());
    const port = heldPort({ windowMs: WINDOW_MS, pending, send: async () => Promise.reject(new Unreachable('lost')), onTrouble: (_, reason) => trouble.push(reason), onChange: () => undefined });
    await port.run(single(card('a')), Decision.Yes);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(trouble).toEqual([]);
    expect(pending.all()).toEqual([{ id: 'a', verdict: Verdict.Accept }]);
  });

  it('delivers a kept decision once the computer lists the card again, and only once', async () => {
    let reachable = false;
    const sent: string[] = [];
    const pending = await Pending.open(memory());
    const port = heldPort({ windowMs: WINDOW_MS, pending, send: async (id) => (reachable ? void sent.push(id) : Promise.reject(new Unreachable('lost'))), onTrouble: () => undefined, onChange: () => undefined });
    await port.run(single(card('a')), Decision.Yes);
    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    reachable = true;
    await port.redeliver(new Set(['a']));
    await port.redeliver(new Set(['a']));

    expect(sent).toEqual(['a']);
    expect(pending.all()).toEqual([]);
  });

  it('keeps a decision for a card this fetch did not list, it may be on a computer not reached now', async () => {
    const sent: string[] = [];
    const pending = await Pending.open(memory());
    pending.add('a', Verdict.Accept);
    const port = heldPort({ windowMs: WINDOW_MS, pending, send: async (id) => void sent.push(id), onTrouble: () => undefined, onChange: () => undefined });

    await port.redeliver(new Set());

    expect(sent).toEqual([]);
    expect(pending.all()).toEqual([{ id: 'a', verdict: Verdict.Accept }]);
  });

  it('a refusal by the computer returns the card with its reason and forgets the decision', async () => {
    const trouble: Array<[string, string]> = [];
    const pending = await Pending.open(memory());
    const port = heldPort({ windowMs: WINDOW_MS, pending, send: async () => Promise.reject(new Error('Changed since')), onTrouble: (id, reason) => trouble.push([id, reason]), onChange: () => undefined });
    await port.run(single(card('a')), Decision.Yes);

    await vi.advanceTimersByTimeAsync(WINDOW_MS);

    expect(trouble).toEqual([['a', 'Changed since']]);
    expect(pending.all()).toEqual([]);
  });

  it('a kill inside the window still delivers the decision at the next start', async () => {
    const held = { text: null as string | null };
    const store = { load: async () => held.text, save: async (text: string) => void (held.text = text) };
    const first = await Pending.open(store);
    const port = heldPort({ windowMs: WINDOW_MS, pending: first, send: async () => undefined, onTrouble: () => undefined, onChange: () => undefined });
    await port.run(single(card('a')), Decision.Yes);
    await first.saved();

    const sent: string[] = [];
    const next = heldPort({ windowMs: WINDOW_MS, pending: await Pending.open(store), send: async (id) => void sent.push(id), onTrouble: () => undefined, onChange: () => undefined });
    await next.redeliver(new Set(['a']));

    expect(sent).toEqual(['a']);
  });

  it('an undo inside the window removes the decision from the store', async () => {
    const held = { text: null as string | null };
    const pending = await Pending.open({ load: async () => held.text, save: async (text: string) => void (held.text = text) });
    const port = heldPort({ windowMs: WINDOW_MS, pending, send: async () => undefined, onTrouble: () => undefined, onChange: () => undefined });
    const one = single(card('a'));
    await port.run(one, Decision.Yes);
    await port.revert(one, Decision.Yes);
    await pending.saved();

    expect(JSON.parse(held.text ?? '[]')).toEqual([]);
  });

  it('an undo inside the window forgets the decision', async () => {
    const { port, pending } = await setup();
    const held = single(card('a'));
    await port.run(held, Decision.Yes);

    await port.revert(held, Decision.Yes);

    expect(pending.all()).toEqual([]);
  });
});
