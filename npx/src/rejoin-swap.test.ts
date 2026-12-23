import { describe, expect, it } from 'vitest';
import { rejoinSwap } from './rejoin-swap';

const share = { sid: 'sid2', hostToken: 'ht2', url: 'https://two.sessions.test', expiresAt: '2030-01-02T00:00:00.000Z' };

function rig(options: { attached?: boolean; live?: boolean } = {}) {
  const order: string[] = [];
  const swap = rejoinSwap({
    attach: () => (order.push('attach'), options.attached ?? true),
    reshare: async () => (order.push('reshare'), options.live === false ? { live: false as const, reason: 'relay refused' } : { live: true as const })
  });

  return { swap, order };
}

describe('giving a running host the new share a wake made', () => {
  it('attaches the new session before the host shares again, and says it is live', async () => {
    const { swap, order } = rig();

    expect(await swap(share)).toBe(true);
    expect(order).toEqual(['attach', 'reshare']);
  });

  it('says no, without sharing, on a host that was not given a share', async () => {
    const { swap, order } = rig({ attached: false });

    expect(await swap(share)).toBe(false);
    expect(order).toEqual(['attach']);
  });

  it('says no when the new share does not go live, so the caller restarts the host', async () => {
    const { swap } = rig({ live: false });

    expect(await swap(share)).toBe(false);
  });
});
