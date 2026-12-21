import { describe, expect, it } from 'vitest';
import { NO_UPGRADE, Phase, Signal, advance, nearestEffort, safeToSwitch, type Event, type Upgrade } from './model-upgrade';

const NEW = { id: 'opus', name: 'Opus 5.6' };

const run = (events: Event[], from: Upgrade = NO_UPGRADE): Upgrade => events.reduce(advance, from);

const OFFER: Event = { signal: Signal.Offer, to: NEW };
const NOTHING_NEWER: Event = { signal: Signal.Offer, to: null };
const CLICK: Event = { signal: Signal.Click };
const SAFE: Event = { signal: Signal.Safe };

describe('model upgrade', () => {
  it('offers the newer model when there is one', () => {
    expect(run([OFFER])).toEqual({ phase: Phase.Offered, to: NEW });
  });

  it('withdraws the offer when no newer model is left', () => {
    expect(run([OFFER, NOTHING_NEWER])).toEqual(NO_UPGRADE);
  });

  it('waits after a click', () => {
    expect(run([OFFER, CLICK]).phase).toBe(Phase.Waiting);
  });

  it('ignores a click when nothing is offered', () => {
    expect(run([CLICK])).toEqual(NO_UPGRADE);
  });

  it('switches only at a safe point', () => {
    expect(run([OFFER, SAFE]).phase).toBe(Phase.Offered);
    expect(run([OFFER, CLICK, SAFE]).phase).toBe(Phase.Switching);
  });

  it('ends done after a success', () => {
    expect(run([OFFER, CLICK, SAFE, { signal: Signal.Succeeded }])).toEqual({ phase: Phase.Done, to: NEW });
  });

  it('keeps the target and the reason when the change fails', () => {
    expect(run([OFFER, CLICK, SAFE, { signal: Signal.Failed, reason: 'offline' }])).toEqual({ phase: Phase.Failed, to: NEW, reason: 'offline' });
  });

  it('retries a failed change with a click', () => {
    const failed: Upgrade = { phase: Phase.Failed, to: NEW, reason: 'offline' };

    expect(run([CLICK], failed)).toEqual({ phase: Phase.Waiting, to: NEW });
  });

  it('keeps a failure while the same model is still offered', () => {
    const failed: Upgrade = { phase: Phase.Failed, to: NEW, reason: 'offline' };

    expect(run([OFFER], failed)).toEqual(failed);
  });

  it('keeps waiting when the model list is announced again', () => {
    const waiting = run([OFFER, CLICK]);

    expect(run([OFFER], waiting)).toEqual(waiting);
  });

  it('drops a waiting change when the user moved to the newer model by hand', () => {
    expect(run([NOTHING_NEWER], run([OFFER, CLICK]))).toEqual(NO_UPGRADE);
  });

  it('keeps switching while the model list changes under it', () => {
    expect(run([NOTHING_NEWER], run([OFFER, CLICK, SAFE])).phase).toBe(Phase.Switching);
  });

  it('offers again after a success when a still newer model appears', () => {
    const next = { id: 'opus-6', name: 'Opus 6' };

    expect(run([{ signal: Signal.Offer, to: next }], { phase: Phase.Done, to: NEW })).toEqual({ phase: Phase.Offered, to: next });
  });
});

describe('safe point', () => {
  const IDLE = { busy: false, opening: false, draining: false, subagents: false };

  it('is the idle chat', () => {
    expect(safeToSwitch(IDLE)).toBe(true);
  });

  it.each(['busy', 'opening', 'draining', 'subagents'] as const)('is never while %s', (key) => {
    expect(safeToSwitch({ ...IDLE, [key]: true })).toBe(false);
  });
});

describe('nearest effort', () => {
  const ALL = ['low', 'medium', 'high', 'xhigh', 'max'];

  it('keeps an effort the new model has', () => {
    expect(nearestEffort(ALL, 'high', ALL)).toBe('high');
  });

  it('takes the closest one when the effort is gone', () => {
    expect(nearestEffort(ALL, 'max', ['low', 'medium', 'high', 'xhigh'])).toBe('xhigh');
    expect(nearestEffort(ALL, 'xhigh', ['low', 'medium', 'high'])).toBe('high');
  });

  it('gives nothing for an unknown effort', () => {
    expect(nearestEffort(ALL, 'turbo', ['low'])).toBeNull();
  });
});
