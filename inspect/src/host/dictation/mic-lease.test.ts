import { describe, expect, it } from 'vitest';
import { HelperEventKind, type HelperEvent } from './dictation-events';
import { MicBusy, leased, leasedWarm, micLease } from './mic-lease';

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

describe('a helper prepared ahead holds no microphone', () => {
  const warmFake = () => {
    const taps: ((event: HelperEvent) => void)[] = [];
    const woken: number[] = [];
    const warm = async (on: (event: HelperEvent) => void) => {
      taps.push(on);

      return { stop: () => undefined, wake: () => void woken.push(taps.length) };
    };

    return { warm, taps, woken };
  };

  it('lets a normal capture start while it waits', async () => {
    const lease = micLease();
    await leasedWarm(warmFake().warm, lease)(() => undefined, '/w');

    await expect(leased(fake().spawn, lease)(() => undefined, '/a')).resolves.toBeDefined();
  });

  it('takes the microphone when woken, so a capture is refused', async () => {
    const lease = micLease();
    const helper = await leasedWarm(warmFake().warm, lease)(() => undefined, '/w');
    helper.wake?.();

    await expect(leased(fake().spawn, lease)(() => undefined, '/a')).rejects.toBeInstanceOf(MicBusy);
  });

  it('refuses to wake while another capture holds the microphone', async () => {
    const lease = micLease();
    await leased(fake().spawn, lease)(() => undefined, '/a');
    const helper = await leasedWarm(warmFake().warm, lease)(() => undefined, '/w');

    expect(() => helper.wake?.()).toThrow(MicBusy);
  });

  it('releases the microphone when the woken helper exits', async () => {
    const lease = micLease();
    const mic = warmFake();
    const helper = await leasedWarm(mic.warm, lease)(() => undefined, '/w');
    helper.wake?.();
    mic.taps[0]({ kind: HelperEventKind.Exit });

    await expect(leased(fake().spawn, lease)(() => undefined, '/a')).resolves.toBeDefined();
  });

  it('an unused helper exiting does not free the microphone of someone else', async () => {
    const lease = micLease();
    const mic = warmFake();
    await leasedWarm(mic.warm, lease)(() => undefined, '/w');
    await leased(fake().spawn, lease)(() => undefined, '/a');
    mic.taps[0]({ kind: HelperEventKind.Exit });

    await expect(leased(fake().spawn, lease)(() => undefined, '/b')).rejects.toBeInstanceOf(MicBusy);
  });
});
