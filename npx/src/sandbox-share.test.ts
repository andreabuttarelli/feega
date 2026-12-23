import { describe, expect, it } from 'vitest';
import type { ShareApi } from '../../inspect/src/host/share/share-host';
import { swappableShare } from './sandbox-share';

const first = { sid: 'sid1', hostToken: 'ht1', url: 'https://one.sessions.test', expiresAt: '2030-01-01T00:00:00.000Z' };
const second = { sid: 'sid2', hostToken: 'ht2', url: 'https://two.sessions.test', expiresAt: '2030-01-02T00:00:00.000Z' };

const real = { startSession: async () => ({ id: 'real', url: '', hostToken: '', expiresAt: '' }), hostTicket: async () => ({ ticket: 't' }) } as unknown as ShareApi & { hostTicket: () => Promise<{ ticket: string }> };

describe('the share a Cloud machine host was given', () => {
  it('starts the session it was given, and the new one after a swap', async () => {
    const share = swappableShare(first);
    const api = share.api(real);

    expect(await api.startSession('p', 'host' as never, 'link' as never)).toMatchObject({ id: 'sid1', hostToken: 'ht1' });

    share.swap(second);

    expect(await api.startSession('p', 'host' as never, 'link' as never)).toMatchObject({ id: 'sid2', hostToken: 'ht2', url: 'https://two.sessions.test' });
  });

  it('keeps asking the real service for what the machine does not own, like the ticket', async () => {
    const api = swappableShare(first).api(real);

    expect(await api.hostTicket()).toEqual({ ticket: 't' });
  });

  it('leaves the real service alone on a computer, where nothing is attached', () => {
    const share = swappableShare(null);

    expect(share.api(real)).toBe(real);
    expect(share.swap(second)).toBe(false);
  });
});
