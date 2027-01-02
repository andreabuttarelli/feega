import { describe, expect, it, vi } from 'vitest';
import { homeEngine } from './home-engine';

const rig = (over: { serves?: boolean[]; busy?: boolean[] } = {}) => {
  const serves = [...(over.serves ?? [true])];
  const busy = [...(over.busy ?? [])];
  const log: string[] = [];
  const close = vi.fn(async () => void log.push('closed'));
  const start = vi.fn(async () => ({ close }));
  const engine = homeEngine({
    mayServe: async () => (serves.length > 1 ? serves.shift()! : serves[0]),
    start,
    busy: () => busy.shift() ?? false,
    sleep: async (ms) => (log.push(`slept ${ms}`), new Promise((resolve) => setImmediate(resolve)))
  });

  return { engine, start, close, log };
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('the chats with no project served by the home page', () => {
  it('starts only once this process may serve them', async () => {
    const { engine, start } = rig({ serves: [false, false, true] });

    await settled();
    await engine.retire();

    expect(start).toHaveBeenCalledOnce();
  });

  it('never starts while another process serves them', async () => {
    const { engine, start } = rig({ serves: [false] });

    await settled();
    await engine.retire();

    expect(start).not.toHaveBeenCalled();
  });

  it('closes at once when nothing is answering', async () => {
    const { engine, log } = rig();

    await engine.retire();

    expect(log).toEqual(['closed']);
  });

  it('closes only after the answers end', async () => {
    const { engine, log } = rig({ busy: [true, true, false] });

    await engine.retire();

    expect(log).toEqual(['slept 1000', 'slept 1000', 'slept 1000', 'closed']);
  });
});
