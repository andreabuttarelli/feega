import { describe, expect, it } from 'vitest';
import { appsHost, type AppsApi } from './apps-host';
import type { AppsView } from './apps-view';

describe('disconnecting an app from Cloud', () => {
  it('says where to do it instead of failing silently', async () => {
    const shown: AppsView[] = [];
    const api = { disconnect: async () => Promise.reject(new Error('disconnect_in_account')) } as unknown as AppsApi;

    await appsHost({ api, signedIn: async () => true, shown: (view) => shown.push(view), openExternal: () => undefined }).disconnect('gmail', { search: '', category: '' } as never);

    expect(shown.at(-1)?.error).toBe('Disconnect it from your account on oh.feega.app');
  });
});
