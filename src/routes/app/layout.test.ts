import { describe, expect, it, vi } from 'vitest';

const SHELL = { org: { role: 'owner' }, profile: { name: 'Ana' }, workspaces: [] };

vi.mock('$app/environment', () => ({ browser: false }));
vi.mock('$lib/dashboard/api', () => ({ loadBootstrap: async () => ({ shell: SHELL }), warmBootstrap: () => undefined }));
vi.mock('$lib/settings/api', () => ({ warmDashboardSettings: () => undefined }));

const { load } = await import('./+layout');

const run = (data: object) => (load as (event: unknown) => Promise<Record<string, unknown>>)({ depends: () => undefined, data });

describe('the dashboard layout data', () => {
  it('hands the page what the server layout decided about the email', async () => {
    expect((await run({ emailUnproven: true })).emailUnproven).toBe(true);
    expect((await run({ emailUnproven: false })).emailUnproven).toBe(false);
  });

  it('keeps the shell', async () => {
    expect((await run({ emailUnproven: false })).profile).toEqual(SHELL.profile);
  });
});
