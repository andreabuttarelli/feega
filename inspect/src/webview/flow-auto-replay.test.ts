import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { StepStatus, stepKey } from './flow-status';
import { AUTO_REPLAY_DEBOUNCE_MS, autoReplay, type BrokenNotice } from './flow-auto-replay';
import { RecordPhase, flowsState } from './flows-state.svelte';

const VIEWPORT = { w: 1280, h: 800 };
const PAGE_FILE = 'src/routes/+page.svelte';
const STEP_MS = 50;

const flowOf = (slug: string, src = 'src/routes/+page.svelte:1:1'): Flow => ({
  name: `Flow ${slug}`,
  slug,
  start: '/',
  viewport: VIEWPORT,
  steps: [
    { url: '/', kind: StepKind.Click, label: 'l', src, box: null, image: `${slug}/01.webp` },
    { url: '/n', kind: StepKind.Navigate, label: 'n', src: null, box: null, image: `${slug}/02.webp` }
  ]
});

const world = { found: true, opened: [] as string[], closed: 0 };

function setup(slugs = ['a'], first: string[] = []) {
  world.found = true;
  world.opened = [];
  world.closed = 0;
  const flows = flowsState({
    shot: async () => 'data:png',
    convert: async (png) => png,
    usable: async (png) => png !== 'flat',
    record: () => undefined,
    save: () => undefined,
    saveNotes: () => undefined,
    saveLayout: () => undefined,
    signIn: async () => false,
    pageDriver: () => ({ open: async () => undefined, act: async () => ({ ok: true }), shot: async () => 'data:png' }),
    driver: () => ({
      open: async (url) => void world.opened.push(url),
      act: async (step) => {
        if (step.kind === 'peek') {
          return { ok: true };
        }
        await new Promise((resolve) => setTimeout(resolve, STEP_MS));

        return { ok: world.found };
      },
      shot: async () => 'data:png',
      close: () => void world.closed++
    })
  });
  flows.show(slugs.map((slug) => ({ flow: flowOf(slug), images: {} })), []);
  const notices: (BrokenNotice | null)[] = [];
  const gate = { enabled: true, paused: false };
  const auto = autoReplay({ flows, enabled: () => gate.enabled, paused: () => gate.paused, first: () => first, notify: (notice) => void notices.push(notice) });

  return { flows, auto, notices, gate };
}

const replayNow = async (flows: ReturnType<typeof flowsState>) => {
  const done = flows.replay('a');
  await vi.advanceTimersByTimeAsync(STEP_MS * 5);
  await done;
};

const settle = () => vi.advanceTimersByTimeAsync(AUTO_REPLAY_DEBOUNCE_MS + STEP_MS * 10);

describe('autoReplay', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for the edits to stop before replaying', async () => {
    const { flows, auto } = setup();

    auto.touch([PAGE_FILE]);
    await vi.advanceTimersByTimeAsync(AUTO_REPLAY_DEBOUNCE_MS - 100);
    auto.touch([PAGE_FILE]);
    await vi.advanceTimersByTimeAsync(AUTO_REPLAY_DEBOUNCE_MS - 100);

    expect(world.opened).toEqual([]);
    expect(flows.state.stale).toEqual(['a']);

    await settle();

    expect(world.opened).toEqual(['/']);
    expect(flows.state.stale).toEqual([]);
    expect(flows.state.results[stepKey('a', 0)].status).toBe(StepStatus.Passed);
  });

  it('replays one flow at a time, in order', async () => {
    const { flows, auto } = setup(['a', 'b']);
    const running: (string | null)[] = [];

    auto.touch([PAGE_FILE]);
    await vi.advanceTimersByTimeAsync(AUTO_REPLAY_DEBOUNCE_MS + 1);
    running.push(flows.state.replaying);
    await vi.advanceTimersByTimeAsync(STEP_MS + 10);
    running.push(flows.state.replaying);
    await settle();

    expect(running).toEqual(['a', 'b']);
    expect(flows.state.stale).toEqual([]);
  });

  it('replays the flows asked for first', async () => {
    const { flows, auto } = setup(['a', 'b', 'c'], ['c', 'b']);
    const running: (string | null)[] = [];

    auto.touch([PAGE_FILE]);
    await vi.advanceTimersByTimeAsync(AUTO_REPLAY_DEBOUNCE_MS + 1);
    running.push(flows.state.replaying);
    await vi.advanceTimersByTimeAsync(STEP_MS + 10);
    running.push(flows.state.replaying);
    await vi.advanceTimersByTimeAsync(STEP_MS + 10);
    running.push(flows.state.replaying);
    await settle();

    expect(running).toEqual(['c', 'b', 'a']);
  });

  it('cancels a flow that goes stale again while it replays, and starts it over', async () => {
    const { flows, auto } = setup();

    auto.touch([PAGE_FILE]);
    await vi.advanceTimersByTimeAsync(AUTO_REPLAY_DEBOUNCE_MS + 1);
    expect(flows.state.replaying).toBe('a');
    world.found = false;
    auto.touch([PAGE_FILE]);
    world.found = true;
    await vi.advanceTimersByTimeAsync(STEP_MS * 2);

    expect(flows.state.replaying).toBeNull();
    expect(flows.state.stale).toEqual(['a']);
    expect(flows.state.results).toEqual({});

    await settle();

    expect(world.opened).toEqual(['/', '/']);
    expect(flows.state.stale).toEqual([]);
    expect(flows.state.results[stepKey('a', 0)].status).toBe(StepStatus.Passed);
  });

  it('does not replay while paused, then catches up when it resumes', async () => {
    const { flows, auto, gate } = setup();
    gate.paused = true;

    auto.touch([PAGE_FILE]);
    await settle();

    expect(world.opened).toEqual([]);
    expect(flows.state.stale).toEqual(['a']);

    gate.paused = false;
    auto.poke();
    await settle();

    expect(flows.state.stale).toEqual([]);
  });

  it('does not replay while the user records a flow', async () => {
    const { flows, auto } = setup();
    flows.start('/', VIEWPORT);

    auto.touch([PAGE_FILE]);
    await settle();

    expect(flows.state.phase).toBe(RecordPhase.Recording);
    expect(world.opened).toEqual([]);
    expect(flows.state.stale).toEqual(['a']);
  });

  it('only marks the flows stale when the setting is off', async () => {
    const { flows, auto, gate } = setup();
    gate.enabled = false;

    auto.touch([PAGE_FILE]);
    await settle();

    expect(world.opened).toEqual([]);
    expect(flows.state.stale).toEqual(['a']);
  });

  it('says which step broke when a passing flow breaks after an edit', async () => {
    const { flows, auto, notices } = setup();
    await replayNow(flows);

    world.found = false;
    auto.touch([PAGE_FILE]);
    await settle();

    expect(notices).toEqual([{ slug: 'a', name: 'Flow a', step: 1 }]);
    expect(flows.state.results[stepKey('a', 0)].status).toBe(StepStatus.Broken);
  });

  it('stays quiet for a flow that was never passing', async () => {
    const { auto, notices } = setup();

    world.found = false;
    auto.touch([PAGE_FILE]);
    await settle();

    expect(notices).toEqual([]);
  });

  it('clears the notice when the flow recovers', async () => {
    const { flows, auto, notices } = setup();
    await replayNow(flows);
    world.found = false;
    auto.touch([PAGE_FILE]);
    await settle();

    world.found = true;
    auto.touch([PAGE_FILE]);
    await settle();

    expect(notices).toEqual([{ slug: 'a', name: 'Flow a', step: 1 }, null]);
  });

  it('keeps the broken step and not-run steps after the replay', async () => {
    const { flows, auto } = setup();
    await replayNow(flows);
    world.found = false;

    auto.touch([PAGE_FILE]);
    await settle();

    expect(Object.values(flows.state.results).map((r) => r.status)).toEqual([StepStatus.Broken, StepStatus.NotRun]);
  });
});
