import { describe, expect, it, vi } from 'vitest';
import { BRIDGE_READY, OPEN_PATH, PAGE_STATE, PATH_OPENED } from '../messages';
import { Act } from './branch-path';
import { Reach, cardReplay, type Reached } from './card-replay';
import { Context } from './flow-context';
import type { CardPlan } from './state-card';

const NONE: CardPlan = { steps: [], data: null, forced: null, visit: false, context: null, hold: false };
const STEP = { src: 'cal.svelte:4:5', nth: 0, act: Act.Click, role: 'button', name: 'Add', opens: 'menu' };

type Heard = (event: { source: unknown; data: Record<string, unknown> }) => void;

function rig(plans: Record<string, CardPlan>) {
  const wins: Record<string, { postMessage: ReturnType<typeof vi.fn> }> = { a: { postMessage: vi.fn() }, b: { postMessage: vi.fn() } };
  let hear: Heard = () => undefined;
  const reached: Record<string, Reached> = {};
  const replay = cardReplay({
    frames: () => Object.entries(wins).map(([card, win]) => ({ card, win, origin: 'http://127.0.0.1:1' })),
    plans: () => plans,
    listen: (handler) => ((hear = handler), () => undefined),
    changed: (card, state) => (reached[card] = state),
    timeoutMs: 50
  });
  const ready = (card: string) => hear({ source: wins[card], data: { type: BRIDGE_READY, path: '/' } });
  const sent = (card: string) => wins[card].postMessage.mock.calls.map(([message]) => message);
  const answer = (card: string, data: Record<string, unknown>) => hear({ source: wins[card], data: { type: PATH_OPENED, id: sent(card).find((m) => m.type === OPEN_PATH).id, ...data } });

  return { replay, ready, sent, answer, reached };
}

describe('cardReplay', () => {
  it('opens the path when the page is ready, and holds it', () => {
    const { ready, sent, reached } = rig({ a: { ...NONE, steps: [STEP], hold: true } });

    ready('a');

    expect(sent('a')).toEqual([{ type: OPEN_PATH, id: expect.any(Number), steps: [{ src: 'cal.svelte:4:5', nth: 0, kind: 'click', role: 'button', name: 'Add', opens: 'menu' }], hold: true }]);
    expect(reached.a.reach).toBe(Reach.Pending);
  });

  it('is reached when the page says the path opened', () => {
    const { ready, answer, reached } = rig({ a: { ...NONE, steps: [STEP], hold: true } });

    ready('a');
    answer('a', { ok: true });

    expect(reached.a).toEqual({ reach: Reach.Held, failure: null });
  });

  it('is broken, naming the step, when the page cannot open the path', () => {
    const { ready, answer, reached } = rig({ a: { ...NONE, steps: [STEP], hold: true } });

    ready('a');
    answer('a', { ok: false, reason: 'not-found', step: "button 'Add'" });

    expect(reached.a).toEqual({ reach: Reach.Broken, failure: { reason: 'not-found', step: "button 'Add'" } });
  });

  it('is broken when the page does not answer', async () => {
    const { ready, reached } = rig({ a: { ...NONE, steps: [STEP], hold: true } });

    ready('a');
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(reached.a.reach).toBe(Reach.Broken);
  });

  it('forces a library state first, then waits for the page to come back', () => {
    const { ready, sent, reached } = rig({ a: { ...NONE, forced: 'signed-in' } });

    ready('a');
    expect(sent('a')).toEqual([{ type: PAGE_STATE, state: 'signed-in' }]);
    expect(reached.a.reach).toBe(Reach.Pending);

    ready('a');
    expect(reached.a.reach).toBe(Reach.Held);
    expect(sent('a')).toHaveLength(1);
  });

  it('is reached as soon as the page loads when there are no steps', () => {
    const { ready, sent, reached } = rig({ a: { ...NONE, data: 'loading' }, b: { ...NONE, context: Context.SignedOut } });

    ready('a');
    ready('b');

    expect(reached.a.reach).toBe(Reach.Held);
    expect(reached.b.reach).toBe(Reach.Held);
    expect(sent('a')).toEqual([]);
  });

  it('leaves a card with no plan alone', () => {
    const { ready, sent, reached } = rig({});

    ready('a');

    expect(sent('a')).toEqual([]);
    expect(reached.a).toBeUndefined();
  });

  it('goes back to pending when the card is reset, so a broken alert does not outlive the reload', () => {
    const { replay, ready, answer, reached } = rig({ a: { ...NONE, steps: [STEP], hold: true } });
    ready('a');
    answer('a', { ok: false, reason: 'not-found', step: "button 'Add'" });

    replay.reset('a');

    expect(reached.a).toEqual({ reach: Reach.Pending, failure: null });
  });

  it('ignores the answer to a path it no longer waits for', () => {
    const { replay, ready, answer, reached } = rig({ a: { ...NONE, steps: [STEP], hold: true } });
    ready('a');
    replay.reset('a');
    ready('a');

    answer('a', { ok: true });

    expect(reached.a.reach).toBe(Reach.Pending);
  });
});
