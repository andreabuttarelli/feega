import { describe, expect, it } from 'vitest';
import { ViewStepKind, type ViewState, type ViewStep } from './view';
import { Held, Outcome, heldNotes, holdOf, replayView, type Driver } from './view-replay';

const step = (kind: ViewStepKind, label: string, extra: Partial<ViewStep> = {}): ViewStep => ({ kind, label, src: null, ...extra });

const state = (steps: ViewStep[]): ViewState => ({ route: '/', device: null, scroll: { top: 900, inner: [{ selector: '.list', top: 40, left: 0 }] }, steps });

function recorder(failAt = -1) {
  const calls: string[] = [];
  const driver: Driver = {
    act: async (one) => (calls.push(`act:${one.label}`), { ok: calls.length - 1 !== failAt }),
    scroll: async (top, inner) => (calls.push(`scroll:${top}:${inner.map((s) => s.selector).join()}`), true)
  };

  return { calls, driver };
}

describe('what a view never does by itself', () => {
  it('holds a form submit', () => {
    expect(holdOf(step(ViewStepKind.Submit, "Submit 'Save'"))).toBe(Held.Submit);
  });

  it('holds a click that deletes or pays', () => {
    expect(holdOf(step(ViewStepKind.Click, "Click 'Delete account'"))).toBe(Held.Destructive);
    expect(holdOf(step(ViewStepKind.Click, "Click 'Pay now'"))).toBe(Held.Destructive);
  });

  it('lets a menu, a tab, a field and a hover run', () => {
    [step(ViewStepKind.Click, "Click 'Menu'"), step(ViewStepKind.Open, "Open 'Pricing'"), step(ViewStepKind.Input, "Type in 'Name'"), step(ViewStepKind.Hover, "Hover 'Docs'")].forEach((one) => expect(holdOf(one)).toBeNull());
  });
});

describe('replaying a view', () => {
  it('runs the steps in order and scrolls last', async () => {
    const { calls, driver } = recorder();

    const result = await replayView(state([step(ViewStepKind.Click, 'a'), step(ViewStepKind.Input, 'b')]), driver, new Set());

    expect(result).toEqual({ outcome: Outcome.Done });
    expect(calls).toEqual(['act:a', 'act:b', 'scroll:900:.list']);
  });

  it('stops before a submit, does not run what follows it, and does not scroll', async () => {
    const { calls, driver } = recorder();

    const result = await replayView(state([step(ViewStepKind.Click, 'a'), step(ViewStepKind.Submit, 'Submit it'), step(ViewStepKind.Click, 'c')]), driver, new Set());

    expect(result).toEqual({ outcome: Outcome.Held, index: 1, held: Held.Submit });
    expect(calls).toEqual(['act:a']);
  });

  it('runs a held step only once the user has approved that step', async () => {
    const { calls, driver } = recorder();

    const result = await replayView(state([step(ViewStepKind.Submit, 'Submit it'), step(ViewStepKind.Click, 'c')]), driver, new Set([0]));

    expect(result.outcome).toBe(Outcome.Done);
    expect(calls).toEqual(['act:Submit it', 'act:c', 'scroll:900:.list']);
  });

  it('names the step that the app no longer has and stops there', async () => {
    const { calls, driver } = recorder(1);

    const result = await replayView(state([step(ViewStepKind.Click, 'a'), step(ViewStepKind.Click, 'gone'), step(ViewStepKind.Click, 'c')]), driver, new Set());

    expect(result).toEqual({ outcome: Outcome.Failed, index: 1 });
    expect(calls).toEqual(['act:a', 'act:gone']);
  });
});

describe('what an agent is told about a view', () => {
  it('names each held step and why it was held back', () => {
    const notes = heldNotes(state([step(ViewStepKind.Click, "Click 'Menu'"), step(ViewStepKind.Submit, "Submit 'Send message'"), step(ViewStepKind.Click, "Click 'Delete account'")]));

    expect(notes).toEqual(["Step 2 (Submit 'Send message') submits a form: the view stops before it until the user clicks Run it.", "Step 3 (Click 'Delete account') changes or deletes data: the view stops before it until the user clicks Run it."]);
  });

  it('hands the text to scroll to over to the driver', async () => {
    const seen: (string | undefined)[] = [];
    const driver: Driver = { act: async () => ({ ok: true }), scroll: async (_top, _inner, to) => (seen.push(to), true) };

    await replayView({ ...state([]), scroll: { top: 0, inner: [], to: 'FAQ' } }, driver, new Set());

    expect(seen).toEqual(['FAQ']);
  });
});
