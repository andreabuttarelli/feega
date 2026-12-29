import { describe, expect, it } from 'vitest';
import { ViewStepKind } from '../../../packages/boards/src/view';
import { Held, Outcome } from '../../../packages/boards/src/view-replay';
import { StepKind, type Step } from '../host/flow-record';
import { OUTDATED, REPLAYING, Phase, appIsDown, boxOfDevice, holdsPicture, unreachable, viewName, noteOf, runOf, stepOf, viewFromFlow } from './board-view';
import { ServerState } from '../messages';
import { Size } from './sizes';

const flowStep = (kind: StepKind, label: string, extra: Partial<Step> = {}): Step => ({ url: '/', kind, label, src: null, box: null, image: '', ...extra });

describe('steps of an app view are the steps of a flow', () => {
  it('every kind a view keeps is a kind the flow replay already knows', () => {
    const flowKinds = new Set<string>(Object.values(StepKind));

    [ViewStepKind.Click, ViewStepKind.Submit, ViewStepKind.Input, ViewStepKind.Open].forEach((kind) => expect(flowKinds.has(kind)).toBe(true));
  });

  it('turns what the recorder saw into a step with the label a flow would give it', () => {
    const step = stepOf({ kind: StepKind.Click, text: 'Monthly', src: 'a.tsx:1:1', rect: null, url: '/', nth: 1 });

    expect(step).toEqual({ kind: ViewStepKind.Click, label: "Click 'Monthly'", src: 'a.tsx:1:1', name: 'Monthly', nth: 1 });
  });

  it('captures a flow up to a step: the steps before it, and the scroll it reached', () => {
    const flow = { start: '/pricing', steps: [flowStep(StepKind.Open, "Open 'Menu'", { name: 'Menu' }), flowStep(StepKind.Scroll, 'Scroll', { scroll: 700 }), flowStep(StepKind.Click, "Click 'FAQ'", { name: 'FAQ' }), flowStep(StepKind.Navigate, 'Go to /x')] };

    const state = viewFromFlow(flow, 3, 'phone');

    expect(state.route).toBe('/pricing');
    expect(state.scroll.top).toBe(700);
    expect(state.steps.map((one) => one.label)).toEqual(["Open 'Menu'", "Click 'FAQ'"]);
  });
});

describe('what an item says when a replay stops', () => {
  const state = { route: '/', device: null, scroll: { top: 0, inner: [] }, steps: [{ kind: ViewStepKind.Submit, label: "Submit 'Save'", src: null }] };

  it('says which step it stopped before, and why', () => {
    const run = runOf({ outcome: Outcome.Held, index: 0, held: Held.Submit }, state);

    expect(run.phase).toBe(Phase.Held);
    expect(noteOf(run)).toBe("Stopped before step 1: Submit 'Save'. It submits a form.");
  });

  it('says which step the app no longer has', () => {
    expect(noteOf(runOf({ outcome: Outcome.Failed, index: 0 }, state))).toBe("Step 1 could not run: Submit 'Save'. The app changed.");
  });

  it('asks for a plugin update when the page never answers', () => {
    expect(noteOf(OUTDATED)).toBe('Update the Feega plugin to replay steps.');
  });

  it('asks for the update only when the view has steps to replay', () => {
    expect(unreachable(state)).toBe(OUTDATED);
    expect(unreachable({ ...state, steps: [] }).phase).toBe(Phase.Ready);
  });

  it('names a view after its last step, its scroll or its device', () => {
    const item = (content: object) => ({ kind: 'view', content: JSON.stringify(content) }) as never;
    const base = { route: '/pricing', device: 'phone', scroll: { top: 0, inner: [] }, steps: [] };

    expect(viewName(item(base))).toBe('Pricing · phone');
    expect(viewName(item({ ...base, scroll: { top: 900, inner: [] } }))).toBe('Pricing · Scrolled');
    expect(viewName(item({ ...base, steps: state.steps }))).toBe('Pricing · Save');
  });

  it('says nothing when the state is reached', () => {
    expect(noteOf(runOf({ outcome: Outcome.Done }, state))).toBe('');
  });
});

describe('a device gives the size of the view', () => {
  it('uses the width the breakpoints will follow', () => {
    expect(boxOfDevice(Size.Phone).w).toBe(390);
    expect(boxOfDevice(Size.Custom, 500).w).toBe(500);
  });
});

describe('holdsPicture', () => {
  const held = (phase: Phase) => ({ run: { phase, index: 0, label: '', held: null }, pictured: true, down: false });

  it('keeps the last picture of every view while the app is not running', () => {
    expect(holdsPicture({ run: undefined, pictured: true, down: true })).toBe(true);
    expect(holdsPicture({ run: undefined, pictured: false, down: true })).toBe(false);
  });

  it('shows the live view when the app runs and nothing stopped it', () => {
    expect(holdsPicture({ run: undefined, pictured: true, down: false })).toBe(false);
    expect(holdsPicture(held(Phase.Ready))).toBe(false);
  });

  it('keeps the picture of a view that stopped or waits for a plugin update', () => {
    [Phase.Held, Phase.Failed, Phase.Outdated].forEach((phase) => expect(holdsPicture(held(phase))).toBe(true));
    expect(holdsPicture({ ...held(Phase.Held), pictured: false })).toBe(false);
  });

  it('always holds a view while it replays', () => {
    expect(holdsPicture({ run: REPLAYING, pictured: false, down: false })).toBe(true);
  });
});

describe('when the app is down', () => {
  it('counts a stopped or restarting app, not one that loads or reloads', () => {
    [ServerState.Stopped, ServerState.Restarting].forEach((state) => expect(appIsDown(state)).toBe(true));
    [ServerState.Running, ServerState.Reloading, ServerState.Starting, ServerState.Detecting, ServerState.Installing].forEach((state) => expect(appIsDown(state)).toBe(false));
  });
});

describe('a view made from a flow', () => {
  it('keeps that a clicked name is a link, so a page called Order is not held', () => {
    const flow = { start: '/', steps: [flowStep(StepKind.Click, "Click 'Order'", { name: 'Order', link: true })] };

    expect(viewFromFlow(flow, 1, null).steps[0].link).toBe(true);
  });
});
