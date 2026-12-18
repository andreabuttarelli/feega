import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RecordedFlows from './RecordedFlows.svelte';
import { Fault, FlowMark, StepStatus, resultsOf } from './flow-status';
import { layoutRecorded } from './recorded-layout';
import { StepKind } from '../host/flow-record';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const flow = { name: 'Sign up', slug: 'signup', start: '/', viewport: { w: 1280, h: 800 }, steps: [1, 2, 3].map((n) => ({ url: `/s${n}`, kind: StepKind.Click, label: `Step ${n}`, src: null, rect: null, image: `signup/0${n}.webp` })) };

function show(results = {}, marks = {}, replaying: string | null = null, shown = flow, signinIcon?: string, hasAccount = false) {
  const laid = layoutRecorded([{ flow: shown, images: {} }], { x: 0, y: 0 }, results, marks);
  const onopen = vi.fn();
  const onreplay = vi.fn();
  const onretake = vi.fn();
  const onsignin = vi.fn();
  mounted = mount(RecordedFlows, { target: document.body, props: { cards: laid.cards, rows: laid.rows, replaying, onopen, onreplay, onretake, onsignin, signinIcon, hasAccount } });
  flushSync();

  return { onopen, onreplay, onretake, onsignin };
}

const snaps = () => [...document.querySelectorAll<HTMLElement>('[data-testid="flow-snap"]')];

describe('RecordedFlows', () => {
  it('says a step needs a picture, and retakes only that step', () => {
    const { onretake } = show();

    expect(snaps().map((s) => s.querySelector('.empty')?.textContent)).toEqual(['Needs picture', 'Needs picture', 'Needs picture']);
    snaps()[1].querySelector<HTMLButtonElement>('[data-testid="flow-retake"]')?.click();

    expect(onretake).toHaveBeenCalledWith('signup', 1);
  });

  it('draws a flow as one row of its steps, in order', () => {
    show();

    expect(snaps().map((s) => s.querySelector('figcaption')?.textContent?.trim())).toEqual(['1 Step 1', '2 Step 2', '3 Step 3']);
    expect(snaps().map((s) => s.dataset.status)).toEqual([StepStatus.NotRun, StepStatus.NotRun, StepStatus.NotRun]);
  });

  it('opens the page of a step when it is clicked', () => {
    const { onopen } = show();

    (snaps()[1].querySelector('button.open') as HTMLElement).click();

    expect(onopen).toHaveBeenCalledWith('/s2');
  });

  it('highlights a broken step and says why on hover', () => {
    show(resultsOf(flow, { index: 1, fault: Fault.WrongRoute, expected: '/s3', got: '/x' }));

    const broken = snaps()[1];

    expect(broken.dataset.status).toBe(StepStatus.Broken);
    expect(broken.title).toBe('Reached /x instead of /s3');
    expect(broken.querySelector('[data-testid="flow-broken"]')?.textContent).toBe('Reached /x instead of /s3');
    expect(snaps().map((s) => s.dataset.status)).toEqual([StepStatus.Passed, StepStatus.Broken, StepStatus.NotRun]);
  });

  it('badges a flow that needs a recheck', () => {
    show({}, { signup: FlowMark.Recheck });

    const badge = document.querySelector('[data-testid="flow-mark"]') as HTMLElement;

    expect(badge.textContent?.trim()).toBe('Needs recheck');
    expect(badge.dataset.mark).toBe(FlowMark.Recheck);
  });

  it('shows no badge for a flow never replayed', () => {
    show();

    expect(document.querySelector('[data-testid="flow-mark"]')).toBeNull();
  });

  it('replays the flow of its row', () => {
    const { onreplay } = show();

    (document.querySelector('[data-testid="flow-replay"]') as HTMLElement).click();

    expect(onreplay).toHaveBeenCalledWith('signup');
  });

  it('cannot start a second replay while one runs', () => {
    show({}, {}, 'other');

    expect((document.querySelector('[data-testid="flow-replay"]') as HTMLButtonElement).disabled).toBe(true);
  });

  const onLogin = { ...flow, steps: flow.steps.map((st, i) => (i === 1 ? { ...st, url: '/login' } : st)) };
  const sentToLogin = resultsOf(onLogin, { index: 0, fault: Fault.WrongRoute, expected: '/s2', got: '/login' });
  const BROKEN = { signup: FlowMark.Broken };

  it('hides the sign-in button while the flow passed, even when it visits a login page', () => {
    show(resultsOf(onLogin, null), { signup: FlowMark.Passed }, null, onLogin);

    expect(document.querySelectorAll('[data-testid="flow-signin"]')).toHaveLength(0);
  });

  it('hides the sign-in button when the project has a test account', () => {
    show(sentToLogin, BROKEN, null, onLogin, undefined, true);

    expect(document.querySelectorAll('[data-testid="flow-signin"]')).toHaveLength(0);
  });

  it('offers to sign in with the browser when the flow broke on a login page and there is no test account', () => {
    const { onsignin } = show(sentToLogin, BROKEN, null, onLogin);

    const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-testid="flow-signin"]')];
    buttons[0].click();

    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe('Sign in with your browser');
    expect(onsignin).toHaveBeenCalled();
  });

  it('draws the real browser icon in the sign-in button', () => {
    show(sentToLogin, BROKEN, null, onLogin, 'data:image/png;base64,AAA');

    expect(document.querySelector('[data-testid="flow-signin"] img')?.getAttribute('src')).toBe('data:image/png;base64,AAA');
  });

  it('offers nothing on ordinary cards', () => {
    show();

    expect(document.querySelectorAll('[data-testid="flow-signin"]')).toHaveLength(0);
  });
});
