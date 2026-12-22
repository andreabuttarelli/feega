import { beforeEach, describe, expect, it, vi } from 'vitest';
import vercel from '../../../../../../../vercel.json';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined>, touched: 0 }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$app/environment', () => ({ dev: false, browser: false }));
vi.mock('$lib/server/app-events/app-db', () => ({
  appDb: () => {
    mocks.touched += 1;

    return {};
  },
  appStoreOf: () => ({ orgs: async () => [] })
}));

import { GET } from './+server';

const call = (headers: Record<string, string> = {}) => GET({ request: new Request('https://oh.feega.app/api/v1/apps/triggers/reconcile', { headers }) } as never);

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.touched = 0;
});

describe('the app triggers cron', () => {
  it('is scheduled hourly in vercel.json', () => {
    expect(vercel.crons).toContainEqual({ path: '/api/v1/apps/triggers/reconcile', schedule: '41 * * * *' });
  });

  it('refuses a caller without the cron secret and touches nothing', async () => {
    mocks.env.CRON_SECRET = 'cron';

    expect((await call()).status).toBe(401);
    expect(mocks.touched).toBe(0);
  });

  it('does nothing when Composio is not configured', async () => {
    mocks.env.CRON_SECRET = 'cron';

    const answer = await call({ authorization: 'Bearer cron' });

    expect(await answer.json()).toEqual({ skipped: 'app_events_not_configured' });
    expect(mocks.touched).toBe(0);
  });
});
