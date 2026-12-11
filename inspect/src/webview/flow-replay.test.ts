import { describe, expect, it } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { replayFlow, type ReplayDriver } from './flow-replay';

const step = (n: number, kind = StepKind.Click, src: string | null = `a.svelte:${n}:1`) => ({ url: `/s${n}`, kind, label: `Step ${n}`, src, rect: null, image: `f/0${n}.webp` });
const flow = (): Flow => ({ name: 'F', slug: 'f', start: '/', viewport: { w: 1, h: 1 }, steps: [step(1), step(2), step(3, StepKind.Navigate, null)] });

function driver(failing: string[] = []): ReplayDriver & { log: string[] } {
  const log: string[] = [];

  return {
    log,
    open: async (url) => void log.push(`open ${url}`),
    act: async (s) => (log.push(`act ${s.src}`), { ok: !failing.includes(s.src ?? '') }),
    shot: async () => `shot${log.length}`
  };
}

describe('replayFlow', () => {
  it('opens the start, takes a picture of each screen and does each action between them', async () => {
    const d = driver();

    const result = await replayFlow(flow(), d);

    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', 'act a.svelte:2:1']);
    expect(result.images).toEqual({ 0: 'shot1', 1: 'shot2', 2: 'shot3' });
    expect(result.failed).toEqual([]);
  });

  it('marks the step whose element was not found and stops there', async () => {
    const d = driver(['a.svelte:1:1']);

    const result = await replayFlow(flow(), d);

    expect(result.failed).toEqual([0]);
    expect(Object.keys(result.images)).toEqual(['0']);
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1']);
  });

  it('marks a step as failed when its screen cannot be drawn', async () => {
    const d = { ...driver(), shot: async () => null };

    expect((await replayFlow(flow(), d)).failed).toEqual([0]);
  });
});
