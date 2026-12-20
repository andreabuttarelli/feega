import { describe, expect, it } from 'vitest';
import { BACKOFF_MAX_MS, POLL_MS, remoteWatch } from './remote-watch';

function clock() {
  const waits: { ms: number; run: () => void; live: boolean }[] = [];
  const later = (ms: number, run: () => void) => {
    const entry = { ms, run, live: true };
    waits.push(entry);
    return () => void (entry.live = false);
  };
  const pending = () => waits.filter((w) => w.live);
  const fire = async () => {
    const next = pending()[0];
    next.live = false;
    next.run();
    await Promise.resolve();
    await Promise.resolve();
  };

  return { later, pending, fire };
}

describe('the remote watch', () => {
  it('fetches at once, then on the quiet interval', async () => {
    const { later, pending, fire } = clock();
    let fetched = 0;
    remoteWatch({ tick: async () => (fetched++, true), later }).start();
    await Promise.resolve();
    await Promise.resolve();

    expect(fetched).toBe(1);
    expect(pending().map((w) => w.ms)).toEqual([POLL_MS]);
    await fire();
    expect(fetched).toBe(2);
  });

  it('doubles the wait while the fetch fails, up to a ceiling', async () => {
    const { later, pending, fire } = clock();
    remoteWatch({ tick: async () => false, later }).start();
    await Promise.resolve();
    await Promise.resolve();
    const delays = [pending()[0].ms];
    for (let i = 0; i < 8; i++) {
      await fire();
      delays.push(pending()[0].ms);
    }

    expect(delays.slice(0, 3)).toEqual([POLL_MS, POLL_MS * 2, POLL_MS * 4]);
    expect(Math.max(...delays)).toBe(BACKOFF_MAX_MS);
  });

  it('goes back to the quiet interval once the network is back', async () => {
    const { later, pending, fire } = clock();
    let online = false;
    remoteWatch({ tick: async () => online, later }).start();
    await Promise.resolve();
    await Promise.resolve();
    await fire();
    online = true;
    await fire();

    expect(pending()[0].ms).toBe(POLL_MS);
  });

  it('stops for good', async () => {
    const { later, pending } = clock();
    const watch = remoteWatch({ tick: async () => true, later });
    watch.start();
    await Promise.resolve();
    await Promise.resolve();
    watch.stop();

    expect(pending()).toEqual([]);
  });

  it('does not start twice', async () => {
    const { later, pending } = clock();
    let fetched = 0;
    const watch = remoteWatch({ tick: async () => (fetched++, true), later });
    watch.start();
    watch.start();
    await Promise.resolve();
    await Promise.resolve();

    expect(fetched).toBe(1);
    expect(pending()).toHaveLength(1);
  });
});
