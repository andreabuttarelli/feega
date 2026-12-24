import { describe, expect, it } from 'vitest';
import { HelperEventKind, type HelperEvent } from './dictation-events';
import { MicBusy, leased } from './mic-lease';

const fake = () => {
  const taps: ((event: HelperEvent) => void)[] = [];
  const spawn = async (on: (event: HelperEvent) => void) => {
    taps.push(on);

    return { stop: () => undefined };
  };

  return { spawn, taps };
};

describe('one microphone at a time', () => {
  it('refuses a second capture while one is open', async () => {
    const mic = fake();
    const spawn = leased(mic.spawn);
    await spawn(() => undefined, '/a');

    await expect(spawn(() => undefined, '/b')).rejects.toBeInstanceOf(MicBusy);
    expect(mic.taps).toHaveLength(1);
  });

  it('lets the next capture start once the helper has exited', async () => {
    const mic = fake();
    const spawn = leased(mic.spawn);
    await spawn(() => undefined, '/a');
    mic.taps[0]({ kind: HelperEventKind.Exit });

    await expect(spawn(() => undefined, '/b')).resolves.toBeDefined();
  });

  it('releases before the exit reaches the listener, so it can start again at once', async () => {
    const mic = fake();
    const spawn = leased(mic.spawn);
    const again: Promise<unknown>[] = [];
    await spawn((event) => event.kind === HelperEventKind.Exit && again.push(spawn(() => undefined, '/b')), '/a');
    mic.taps[0]({ kind: HelperEventKind.Exit });

    await expect(again[0]).resolves.toBeDefined();
  });

  it('releases when the helper could not start', async () => {
    const failing = leased(async () => Promise.reject(new Error('no helper')));
    await expect(failing(() => undefined, '/a')).rejects.toThrow('no helper');

    await expect(failing(() => undefined, '/b')).rejects.toThrow('no helper');
  });

  it('passes every other event through', async () => {
    const mic = fake();
    const seen: HelperEvent[] = [];
    await leased(mic.spawn)((event) => seen.push(event), '/a');
    mic.taps[0]({ kind: HelperEventKind.Level, level: 0.4 });

    expect(seen).toEqual([{ kind: HelperEventKind.Level, level: 0.4 }]);
  });
});
