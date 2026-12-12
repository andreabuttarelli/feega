import { describe, expect, it } from 'vitest';
import { Size } from './sizes';
import { PACE, compile } from './swarm-engine';
import { RunPhase, TAIL_MS, swarmRun, type SwarmPort } from './swarm-run.svelte';
import { parseScenario, type Scenario, type Step } from './swarm-scenario';

const personas = [{ id: 'marta', name: 'Marta', goal: 'wants the price', screen: 'phone', color: '#ff6a1a' }];
const steps = [
  { act: 'click', route: '/', target: { text: 'Go', at: { x: 0.5, y: 0.2 } }, to: '/pricing' },
  { act: 'type', route: '/pricing', target: { text: 'Email', at: { x: 0.5, y: 0.5 } }, value: 'ab@c.co' },
  { act: 'hover', route: '/pricing', target: { text: 'Nowhere', at: { x: 0.25, y: 0.75 } } }
];
const findings = [{ afterStep: 1, route: '/pricing', at: { x: 0.3, y: 0.3 }, note: 'Form error not visible', severity: 'blocker' }];
const scenario = parseScenario(JSON.stringify({ personas, runs: [{ persona: 'marta', startMs: 0, steps, findings, outcome: { success: false, summary: 'Gave up' } }] })) as Scenario;
const timeline = compile(scenario);
const [first, second, third] = timeline.segments;

const FLUSHES = 12;

function fake() {
  let clock = 0;
  let frame: ((at: number) => void) | null = null;
  const acted: { route: string; size: Size; act: string; value?: string }[] = [];
  const port: SwarmPort = {
    now: () => clock,
    frames: (next) => ((frame = next), () => (frame = null)),
    sleep: async () => undefined,
    box: (route) => ({ x: route === '/' ? 0 : 1000, y: 0, width: 400, height: 800 }),
    locate: async (ref) => (ref.target.text === 'Nowhere' ? null : { x: 100, y: 50, w: 100, h: 40 }),
    prepare: async () => undefined,
    act: async (ref, step: Step) => void acted.push({ route: ref.route, size: ref.size, act: step.act, value: step.value })
  };
  const advance = async (to: number) => {
    clock = to;
    frame?.(to);
    for (let i = 0; i < FLUSHES; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };

  return { port, acted, advance };
}

async function started() {
  const world = fake();
  const run = swarmRun(world.port);
  await run.start(scenario);

  return { ...world, run };
}

describe('swarmRun', () => {
  it('is idle until started, then runs once the cards are ready', async () => {
    const world = fake();
    const run = swarmRun(world.port);

    expect(run.phase).toBe(RunPhase.Idle);
    await run.start(scenario);

    expect(run.phase).toBe(RunPhase.Running);
  });

  it('puts the cursor on the real element the page located, in card coordinates', async () => {
    const { run, advance } = await started();
    await advance(first.moveEnd + 10);

    expect(run.cursors).toEqual([expect.objectContaining({ point: { x: 150, y: 70 } })]);
  });

  it('falls back to the spot written in the scenario when the page cannot locate it', async () => {
    const { run, advance } = await started();
    await advance(third.moveEnd + 10);

    expect(run.cursors[0].point).toEqual({ x: 1000 + 0.25 * 400, y: 0.75 * 800 });
  });

  it('does the real action once, on the right card, when the cursor lands', async () => {
    const { acted, advance } = await started();
    await advance(first.moveEnd - 1);
    await advance(first.moveEnd + 1);
    await advance(first.moveEnd + 50);

    expect(acted).toEqual([{ route: '/', size: Size.Phone, act: 'click', value: undefined }]);
  });

  it('types a value a character at a time', async () => {
    const { acted, advance } = await started();
    await advance(second.moveEnd + 1);

    expect(acted.filter((a) => a.act === 'type').map((a) => a.value)).toEqual(['a', 'ab', 'ab@', 'ab@c', 'ab@c.', 'ab@c.c', 'ab@c.co']);
  });

  it('lights the edge the persona crossed, in its colour', async () => {
    const { run, advance } = await started();

    expect(run.lit).toEqual({});
    await advance(first.moveEnd + 10);

    expect(run.lit).toEqual({ '/>/pricing': ['#ff6a1a'] });
  });

  it('pins a finding once its step is finished', async () => {
    const { run, advance } = await started();
    await advance(second.actEnd - 1);

    expect(run.notes).toHaveLength(0);
    await advance(second.actEnd + 1);

    expect(run.notes.map((n) => n.note)).toEqual(['Form error not visible']);
  });

  it('is done after the last persona and a short tail, and keeps the summary', async () => {
    const { run, advance } = await started();
    await advance(timeline.end + TAIL_MS - 1);

    expect(run.phase).toBe(RunPhase.Running);
    await advance(timeline.end + TAIL_MS + 1);

    expect(run.phase).toBe(RunPhase.Done);
    expect(run.summary?.personas[0].success).toBe(false);
  });

  it('stops on request and clears what it showed', async () => {
    const { run, advance } = await started();
    await advance(second.actEnd + 1);
    run.stop();

    expect(run.phase).toBe(RunPhase.Idle);
    expect(run.cursors).toEqual([]);
    expect(run.notes).toEqual([]);
    expect(PACE.gapMs).toBeGreaterThan(0);
  });
});
