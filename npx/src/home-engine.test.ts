import { describe, expect, it, vi } from 'vitest';
import { homeEngine, shownAfter } from './home-engine';

const rig = (over: { serves?: boolean[]; busy?: boolean[]; wanted?: () => boolean } = {}) => {
  const serves = [...(over.serves ?? [true])];
  const busy = [...(over.busy ?? [])];
  const log: string[] = [];
  const close = vi.fn(async () => void log.push('closed'));
  const start = vi.fn(async () => ({ close }));
  const engine = homeEngine({
    mayServe: async () => !over.wanted?.() && (serves.length > 1 ? serves.shift()! : serves[0]),
    start,
    busy: () => busy.shift() ?? false,
    wanted: over.wanted ?? (() => false),
    keep: () => undefined,
    release: () => void log.push('released'),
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

    expect(log).toEqual(['closed', 'released']);
  });

  it('closes only after the answers end', async () => {
    const { engine, log } = rig({ busy: [true, true, false] });

    await engine.retire();

    expect(log).toEqual(['slept 1000', 'slept 1000', 'slept 1000', 'closed', 'released']);
  });
});

describe('yielding to a project on the folder of the chats with no project', () => {
  it('ends its engine once the answers end, while nobody asked it to leave', async () => {
    let asked = false;
    const { engine, close, log } = rig({ busy: [true, false], wanted: () => asked });
    await settled();

    asked = true;
    await settled();

    expect(close).toHaveBeenCalledOnce();
    expect(log.at(-1)).not.toBe('closed');
    await engine.retire();
  });
});

describe('connecting a phone while the home engine is still answering', () => {
  it('waits for it to leave', async () => {
    const log: string[] = [];
    let left = () => undefined as void;
    const port = shownAfter({ show: async () => void log.push('shown') }, new Promise<void>((resolve) => (left = resolve)));

    const shown = port.show();
    await settled();
    expect(log).toEqual([]);
    left();
    await shown;

    expect(log).toEqual(['shown']);
  });
});
