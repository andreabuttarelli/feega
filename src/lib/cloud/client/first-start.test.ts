import { describe, expect, it } from 'vitest';
import { devServerUp, firstStart, startupFailureIn } from './first-start';

const never = new Promise<number>(() => undefined);

function clock() {
  let now = 0;
  return { now: () => now, sleep: async (ms: number) => void (now += ms) };
}

describe('a startup failure in the log', () => {
  it('is found by the line that names it', () => {
    expect(startupFailureIn('ready\nfailed to load config from /app/vite.config.ts\nbye')).toBe('failed to load config from /app/vite.config.ts');
  });

  it('is absent from a healthy log', () => {
    expect(startupFailureIn('VITE ready in 300 ms')).toBeNull();
  });
});

describe('the first seconds of a started editor', () => {
  it('end quietly when nothing goes wrong', async () => {
    const { now, sleep } = clock();

    await expect(firstStart({ exit: never, logText: () => 'ready', windowMs: 3000, pollMs: 500, now, sleep })).resolves.toBeUndefined();
    expect(now()).toBeGreaterThanOrEqual(3000);
  });

  it('fail when the process exits inside the window', async () => {
    const { now, sleep } = clock();

    await expect(firstStart({ exit: Promise.resolve(1), logText: () => 'crash line', windowMs: 3000, pollMs: 500, now, sleep })).rejects.toThrow(/exited with code 1.*crash line/s);
  });

  it('fail when the log names a startup failure', async () => {
    const { now, sleep } = clock();
    let log = 'ready';
    const slowSleep = async (ms: number) => {
      await sleep(ms);
      log = 'failed to load config from /app/vite.config.ts';
    };

    await expect(firstStart({ exit: never, logText: () => log, windowMs: 3000, pollMs: 500, now, sleep: slowSleep })).rejects.toThrow('failed to load config from /app/vite.config.ts');
  });
});

describe('the dev server coming up', () => {
  const STARTED = 'feega: started the dev server (vite); app on http://127.0.0.1:32769/';

  it('is reported once the log says it started', async () => {
    const { now, sleep } = clock();

    await expect(devServerUp({ exit: never, logText: () => STARTED, windowMs: 60_000, pollMs: 500, now, sleep })).resolves.toBeUndefined();
    expect(now()).toBeLessThan(60_000);
  });

  it('is a failure carrying the log when it never starts', async () => {
    const { now, sleep } = clock();

    await expect(devServerUp({ exit: never, logText: () => 'feega: starting its dev server…\nstuck here', windowMs: 60_000, pollMs: 500, now, sleep })).rejects.toThrow(/did not start.*stuck here/s);
  });

  it('is left to the exit watcher when the process exits', async () => {
    const { now, sleep } = clock();

    await expect(devServerUp({ exit: Promise.resolve(1), logText: () => 'crash line', windowMs: 60_000, pollMs: 500, now, sleep })).rejects.toThrow(/exited with code 1.*crash line/s);
  });
});
