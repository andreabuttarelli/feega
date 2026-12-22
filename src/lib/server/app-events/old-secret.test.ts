import { beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('$lib/server/figma/access', () => ({ teamAccessOf: async () => ({ orgId: 'org' }) }));

import { POST as events } from '../../../routes/api/v1/apps/events/+server';
import { GET as reconcile } from '../../../routes/api/v1/apps/triggers/reconcile/+server';
import { GET as catalog } from '../../../routes/api/v1/apps/triggers/+server';

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.touched = 0;
  mocks.env.COMPOSIO_WEBHOOK_SECRET = 'left-by-the-old-product';
  mocks.env.COMPOSIO_API_KEY = 'key';
  mocks.env.CRON_SECRET = 'cron';
});

describe('app events with only the old Composio secret set', () => {
  it('answers 503 on the events route', async () => {
    const answer = await events({ request: new Request('https://oh.feega.app/api/v1/apps/events', { method: 'POST', body: '{}' }) } as never);

    expect(answer.status).toBe(503);
  });

  it('skips the cron', async () => {
    const answer = await reconcile({ request: new Request('https://oh.feega.app/x', { headers: { authorization: 'Bearer cron' } }) } as never);

    expect(await answer.json()).toEqual({ skipped: 'app_events_not_configured' });
    expect(mocks.touched).toBe(0);
  });

  it('says the catalog is unavailable', async () => {
    const answer = await catalog({ request: new Request('https://oh.feega.app/x'), url: new URL('https://oh.feega.app/x') } as never);

    expect(await answer.json()).toEqual({ available: false, apps: [] });
  });
});
