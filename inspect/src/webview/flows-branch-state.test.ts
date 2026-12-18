import { describe, expect, it, vi } from 'vitest';
import { StepKind, type Flow, type FlowImage } from '../host/flow-record';
import { StepStatus, stepKey } from './flow-status';
import { RecordPhase, flowsState } from './flows-state.svelte';

const VIEWPORT = { w: 1280, h: 800 };
const click = { kind: StepKind.Click, text: 'Forgot', src: 'a.svelte:9:1', rect: null, url: '/login' };

const step = (url: string, src: string | null, image: string) => ({ url, kind: src ? StepKind.Click : StepKind.Navigate, label: url, src, rect: null, image });
const main = (): Flow => ({ name: 'Login', slug: 'login', start: '/login', viewport: VIEWPORT, steps: [step('/login', 'm1', 'login/01.webp'), step('/dashboard', 'm2', 'login/02.webp'), step('/team', null, 'login/03.webp')] });
const side = (): Flow => ({ name: 'Forgot', slug: 'forgot', start: '/login', viewport: VIEWPORT, from: { flow: 'login', step: 2 }, steps: [step('/dashboard', 's1', 'forgot/01.webp'), step('/forgot', null, 'forgot/02.webp')] });

function setup(failing: string[] = []) {
  const saved: { flow: Flow; images: FlowImage[] }[] = [];
  const record = vi.fn();
  const acted: (string | null)[] = [];
  const driver = () => ({ open: async () => undefined, act: async (s: { src: string | null }) => (acted.push(s.src), { ok: !failing.includes(s.src ?? '') }), shot: async () => 'data:png' });
  const flows = flowsState({
    shot: async () => 'data:png',
    convert: async (png) => `${png}:webp`,
    usable: async (png) => png !== 'flat',
    record,
    save: (flow, images) => void saved.push({ flow, images }),
    saveNotes: () => undefined,
    saveLayout: () => undefined,
    signIn: async () => false,
    driver: () => ({ ...driver(), close: () => undefined }),
    pageDriver: driver
  });
  flows.show([{ flow: main(), images: {} }, { flow: side(), images: {} }], []);

  return { flows, saved, record, acted };
}

describe('replaying a flow that has branches', () => {
  it('replays the parent, then the branch from its fork, and gives each its own results', async () => {
    const { flows, saved, acted } = setup();

    await flows.replay('login');

    expect(acted).toEqual(['m1', 'm2', 'm1', 's1']);
    expect(flows.state.results[stepKey('forgot', 1)].status).toBe(StepStatus.Passed);
    expect(saved.map((s) => s.flow.slug)).toEqual(['login', 'forgot']);
    expect(saved[1].images.map((i) => i.path)).toEqual(['forgot/01.webp', 'forgot/02.webp']);
  });

  it('shows every branch broken at the shared step once the parent broke before the fork', async () => {
    const { flows, acted } = setup(['m1']);

    await flows.replay('login');

    expect(acted).toEqual(['m1']);
    expect(flows.state.results[stepKey('forgot', 1)]).toEqual({ status: StepStatus.Broken, reason: 'Broken at shared step 1' });
  });

  it('replays a branch alone from the fork', async () => {
    const { flows, acted } = setup();

    await flows.replay('forgot');

    expect(acted).toEqual(['m1', 's1']);
    expect(flows.state.results[stepKey('login', 0)]).toBeUndefined();
  });
});

describe('branching from a step', () => {
  it('reaches the fork on the page, then records the steps that follow as a branch', async () => {
    const { flows, saved, record, acted } = setup();

    const refused = await flows.branch('login', 2);
    await flows.quiet('/dashboard');
    flows.step(click);
    await flows.quiet('/forgot');
    flows.stop();
    flows.save('Forgot password');

    expect(refused).toBeNull();
    expect(acted).toEqual(['m1']);
    expect(record.mock.calls).toEqual([[true], [false]]);
    expect(saved.at(-1)?.flow.from).toEqual({ flow: 'login', step: 2 });
    expect(saved.at(-1)?.flow.start).toBe('/login');
  });

  it('records nothing when a shared step cannot be replayed on the page', async () => {
    const { flows, record } = setup(['m1']);

    const refused = await flows.branch('login', 2);

    expect(refused).toMatch(/shared step 1/i);
    expect(flows.state.phase).toBe(RecordPhase.Idle);
    expect(record).not.toHaveBeenCalled();
  });

  it('refuses to branch from a branch', async () => {
    const { flows, record } = setup();

    const refused = await flows.branch('forgot', 2);

    expect(refused).toMatch(/one level/i);
    expect(flows.state.phase).toBe(RecordPhase.Idle);
    expect(record).not.toHaveBeenCalled();
  });
});
