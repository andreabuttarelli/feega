import { describe, expect, it, vi } from 'vitest';
import { StepKind, type Flow, type FlowImage } from '../host/flow-record';
import { FlowMark, StepStatus, markOf, stepKey } from './flow-status';
import { RecordPhase, flowsState } from './flows-state.svelte';

const VIEWPORT = { w: 1280, h: 800 };
const click = { kind: StepKind.Click, text: 'Go', src: 'a.svelte:1:1', rect: null, url: '/' };

const acts = { ok: true };

function setup() {
  acts.ok = true;
  const saved: { flow: Flow; images: FlowImage[] }[] = [];
  const record = vi.fn();
  const flows = flowsState({
    shot: async () => 'data:png',
    convert: async (png) => `${png}:webp`,
    record,
    save: (flow, images) => void saved.push({ flow, images }),
    saveNotes: () => undefined,
    saveLayout: () => undefined,
    driver: () => ({ open: async () => undefined, act: async () => ({ ok: acts.ok }), shot: async () => 'data:png', close: () => undefined })
  });

  return { flows, saved, record };
}

describe('flowsState', () => {
  it('records a click between two screens and saves it with its pictures', async () => {
    const { flows, saved, record } = setup();

    flows.start('/', VIEWPORT);
    await flows.quiet('/');
    flows.step(click);
    await flows.quiet('/next');
    flows.stop();
    const ok = flows.save('Onboarding');

    expect(ok).toBe(true);
    expect(record.mock.calls).toEqual([[true], [false]]);
    expect(saved[0].flow.steps.map((s) => s.label)).toEqual(["Click 'Go'", 'Go to /next']);
    expect(saved[0].images.map((i) => i.data)).toEqual(['data:png:webp', 'data:png:webp']);
    expect(flows.state.phase).toBe(RecordPhase.Idle);
  });

  it('ignores steps when it is not recording', async () => {
    const { flows } = setup();

    flows.step(click);
    await flows.quiet('/');

    expect(flows.state.rec).toBeNull();
  });

  it('cannot save a recording with no step', async () => {
    const { flows, saved } = setup();
    flows.start('/', VIEWPORT);
    await flows.quiet('/');
    flows.stop();

    expect(flows.save('Empty')).toBe(false);
    expect(saved).toEqual([]);
  });

  const flowOf = (slug: string): Flow => ({ name: slug, slug, start: '/', viewport: VIEWPORT, steps: [{ url: '/', kind: StepKind.Click, label: 'l', src: 'x', rect: null, image: `${slug}/01.webp` }, { url: '/n', kind: StepKind.Navigate, label: 'n', src: null, rect: null, image: `${slug}/02.webp` }] });

  it('keeps the test account the project documents', () => {
    const { flows } = setup();

    flows.show([], [], undefined, { email: 'demo@example.com', password: 'pw' });

    expect(flows.state.account).toEqual({ email: 'demo@example.com', password: 'pw' });
  });

  it('replays a flow, saves the refreshed pictures and passes every step', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('f'), images: {} }], []);

    await flows.replay('f');

    expect(Object.values(flows.state.results).map((r) => r.status)).toEqual([StepStatus.Passed, StepStatus.Passed]);
    expect(saved.at(-1)?.images.map((i) => i.path)).toEqual(['f/01.webp', 'f/02.webp']);
    expect(flows.state.replaying).toBeNull();
  });

  it('remembers the broken step and why', async () => {
    const { flows } = setup();
    acts.ok = false;
    flows.show([{ flow: flowOf('f'), images: {} }], []);

    await flows.replay('f');

    expect(flows.state.results[stepKey('f', 0)]).toEqual({ status: StepStatus.Broken, reason: 'Element not found' });
    expect(flows.state.results[stepKey('f', 1)].status).toBe(StepStatus.NotRun);
  });

  it('replays every flow, one after the other', async () => {
    const { flows } = setup();
    flows.show([{ flow: flowOf('a'), images: {} }, { flow: flowOf('b'), images: {} }], []);

    await flows.replayAll();

    expect(Object.keys(flows.state.results).sort()).toEqual(['a#0', 'a#1', 'b#0', 'b#1']);
  });

  it('asks for a recheck of the flows that pass through an edited page, until they are replayed', async () => {
    const { flows } = setup();
    flows.show([{ flow: flowOf('a'), images: {} }, { flow: { ...flowOf('b'), steps: [{ ...flowOf('b').steps[0], url: '/other', src: null }] }, images: {} }], []);

    flows.touch(['src/routes/+page.svelte']);

    expect(flows.state.stale).toEqual(['a']);
    expect(markOf(flowOf('a'), flows.state.results, new Set(flows.state.stale))).toBe(FlowMark.Recheck);

    await flows.replay('a');

    expect(flows.state.stale).toEqual([]);
  });

  it('does not replay on its own when a page is edited', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('a'), images: {} }], []);

    flows.touch(['src/routes/+page.svelte']);

    expect(saved).toEqual([]);
    expect(flows.state.results).toEqual({});
  });
});
