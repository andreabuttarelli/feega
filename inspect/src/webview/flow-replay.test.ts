import { describe, expect, it } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { replayFlow, type ReplayDriver } from './flow-replay';
import { Fault } from './flow-status';

const step = (n: number, kind = StepKind.Click, src: string | null = `a.svelte:${n}:1`) => ({ url: `/s${n}`, kind, label: `Step ${n}`, src, rect: null, image: `f/0${n}.webp` });
const flow = (): Flow => ({ name: 'F', slug: 'f', start: '/', viewport: { w: 1, h: 1 }, steps: [step(1), step(2), step(3, StepKind.Navigate, null)] });

function driver(failing: string[] = [], landing: Record<string, string> = {}): ReplayDriver & { log: string[] } {
  const log: string[] = [];

  return {
    log,
    open: async (url) => void log.push(`open ${url}`),
    act: async (s) => (log.push(`act ${s.src}`), { ok: !failing.includes(s.src ?? ''), url: landing[s.src ?? ''] }),
    shot: async () => `shot${log.length}`
  };
}

describe('replayFlow', () => {
  it('opens the start, takes a picture of each screen and does each action between them', async () => {
    const d = driver();

    const result = await replayFlow(flow(), d);

    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', 'act a.svelte:2:1']);
    expect(result.images).toEqual({ 0: 'shot1', 1: 'shot2', 2: 'shot3' });
    expect(result.failure).toBeNull();
  });

  it('marks the step whose element was not found and stops there', async () => {
    const d = driver(['a.svelte:1:1']);

    const result = await replayFlow(flow(), d);

    expect(result.failure).toEqual({ index: 0, fault: Fault.NotFound });
    expect(Object.keys(result.images)).toEqual(['0']);
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1']);
  });

  it('marks a step as failed when its screen cannot be drawn', async () => {
    const d = { ...driver(), shot: async () => null };

    expect((await replayFlow(flow(), d)).failure).toEqual({ index: 0, fault: Fault.Error });
  });

  it('marks the step whose action opened another page than the recorded one', async () => {
    const d = driver([], { 'a.svelte:1:1': '/elsewhere' });

    const result = await replayFlow(flow(), d);

    expect(result.failure).toEqual({ index: 0, fault: Fault.WrongRoute, expected: '/s2', got: '/elsewhere' });
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1']);
  });

  it('compares the page without its query or hash', async () => {
    const d = driver([], { 'a.svelte:1:1': '/s2?tab=1', 'a.svelte:2:1': '/s3#top' });

    expect((await replayFlow(flow(), d)).failure).toBeNull();
  });

  it('does not judge the route when the page did not say where it went', async () => {
    expect((await replayFlow(flow(), driver())).failure).toBeNull();
  });
});
