import { describe, expect, it } from 'vitest';
import { streamerOf } from './streamer';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function rig(heard: () => string | null = () => 'make this') {
  const offsets: number[] = [];
  const texts: string[] = [];
  let now = 0;
  let tick: () => void = () => undefined;
  let cancelled = 0;
  const stream = streamerOf({
    partial: async (_audio, offset) => (offsets.push(offset), heard()),
    every: (run) => ((tick = run), () => void cancelled++),
    clock: () => now
  });
  const pass = async (at: number) => ((now = at), tick(), await settle());

  return { stream, offsets, texts, pass, cancelled: () => cancelled, on: (text: string) => void texts.push(text) };
}

describe('the live streamer', () => {
  it('re-reads the growing recording on every tick', async () => {
    const t = rig();
    t.stream('/p/audio.caf', t.on);
    await t.pass(1500);
    await t.pass(3000);

    expect(t.texts).toEqual(['make this', 'make this']);
  });

  it('keeps the context short by reading only the recent tail of a long take', async () => {
    const t = rig();
    t.stream('/p/audio.caf', t.on);
    await t.pass(2000);
    await t.pass(60_000);

    expect(t.offsets[0]).toBe(0);
    expect(t.offsets[1]).toBeGreaterThan(0);
    expect(t.offsets[1]).toBeLessThan(60_000);
  });

  it('never runs two passes at once', async () => {
    const texts: string[] = [];
    let calls = 0;
    let release: () => void = () => undefined;
    const slow = streamerOf({
      partial: () => (calls++, new Promise((resolve) => (release = () => resolve('x')))),
      every: (run) => (run(), run(), () => undefined),
      clock: () => 0
    });
    slow('/p/audio.caf', (text) => void texts.push(text));
    release();
    await settle();

    expect(calls).toBe(1);
    expect(texts).toEqual(['x']);
  });

  it('says nothing for silence', async () => {
    const t = rig(() => '');
    t.stream('/p/audio.caf', t.on);
    await t.pass(1500);

    expect(t.texts).toEqual([]);
  });

  it('drops a pass that finishes after stopping', async () => {
    const t = rig();
    const stop = t.stream('/p/audio.caf', t.on);
    stop();
    await t.pass(1500);

    expect(t.cancelled()).toBe(1);
    expect(t.texts).toEqual([]);
  });
});
