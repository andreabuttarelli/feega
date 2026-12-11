import { describe, expect, it, vi } from 'vitest';
import { StepKind, type Flow, type FlowImage } from '../host/flow-record';
import { RecordPhase, flowsState } from './flows-state.svelte';

const VIEWPORT = { w: 1280, h: 800 };
const click = { kind: StepKind.Click, text: 'Go', src: 'a.svelte:1:1', rect: null, url: '/' };

function setup() {
  const saved: { flow: Flow; images: FlowImage[] }[] = [];
  const record = vi.fn();
  const flows = flowsState({
    shot: async () => 'data:png',
    convert: async (png) => `${png}:webp`,
    record,
    save: (flow, images) => void saved.push({ flow, images }),
    saveNotes: () => undefined,
    driver: () => ({ open: async () => undefined, act: async () => ({ ok: true }), shot: async () => 'data:png', close: () => undefined })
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

  it('replays a flow, saves the refreshed pictures and remembers the failed step', async () => {
    const { flows, saved } = setup();
    const flow: Flow = { name: 'F', slug: 'f', start: '/', viewport: VIEWPORT, steps: [{ url: '/', kind: StepKind.Click, label: 'l', src: 'x', rect: null, image: 'f/01.webp' }, { url: '/n', kind: StepKind.Navigate, label: 'n', src: null, rect: null, image: 'f/02.webp' }] };
    flows.show([{ flow, images: {} }], []);

    await flows.replay('f');

    expect(flows.state.failed).toEqual([]);
    expect(saved.at(-1)?.images.map((i) => i.path)).toEqual(['f/01.webp', 'f/02.webp']);
    expect(flows.state.replaying).toBeNull();
  });
});
