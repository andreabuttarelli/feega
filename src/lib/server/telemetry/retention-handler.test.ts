import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: { CRON_SECRET: 'cron' } as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$app/environment', () => ({ dev: false }));

import { purgeHandler } from './retention-handler';

const call = (secret: string | null) => new Request('https://x.test/purge', { headers: secret ? { authorization: `Bearer ${secret}` } : {} });

const rpc = vi.fn(async () => ({ data: 3, error: null }));
const db = () => ({ rpc }) as never;

beforeEach(() => {
  rpc.mockClear();
  mocks.env.USAGE_RETENTION_PURGE = undefined;
});

describe('purgeHandler', () => {
  it('turns away a caller without the cron secret', async () => {
    expect((await purgeHandler(call(null), db)).status).toBe(401);
    expect((await purgeHandler(call('wrong'), db)).status).toBe(401);
  });

  it('deletes nothing unless the switch is on', async () => {
    const response = await purgeHandler(call('cron'), db);

    expect(await response.json()).toEqual({ enabled: false, deleted: 0, batches: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('purges once the switch is on', async () => {
    mocks.env.USAGE_RETENTION_PURGE = 'on';

    const response = await purgeHandler(call('cron'), db);

    expect(await response.json()).toEqual({ enabled: true, deleted: 3, batches: 1 });
  });
});
