import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiCall = vi.hoisted(() => vi.fn());

vi.mock('$app/navigation', () => ({ invalidate: () => Promise.resolve() }));
vi.mock('$lib/api/client', () => ({
  apiCall: (...args: unknown[]) => apiCall(...args),
  rememberOrg: () => {},
  withOrg: (path: string, query: URLSearchParams = new URLSearchParams()) => (query.size ? `${path}?${query}` : path)
}));

import { SettingsSection } from './sections';
import { loadDashboardPage, loadDashboardShell, warmDashboardSettings } from './api';
import { loadBootstrap, warmBootstrap } from '$lib/dashboard/api';

const depends = () => undefined;

beforeEach(() => {
  apiCall.mockReset().mockImplementation(async (path: string) => ({ status: 200, body: { data: { path } } }));
});

describe('warming the dashboard calls before the server gate answers', () => {
  it('the settings shell and page each go out once when they are asked for after the warm-up', async () => {
    const url = new URL('https://oh.feega.app/app/settings/billing?tab=plan');

    warmDashboardSettings(url);
    const shell = await loadDashboardShell<{ path: string }>(url, depends);
    const page = await loadDashboardPage<{ path: string }>(SettingsSection.Billing, url, depends);

    expect(apiCall).toHaveBeenCalledTimes(2);
    expect(shell.path).toBe('/api/v1/me/settings?path=%2Fapp%2Fsettings%2Fbilling');
    expect(page.path).toBe('/api/v1/me/settings/billing?tab=plan');
  });

  it('the bootstrap goes out once when it is asked for after the warm-up', async () => {
    warmBootstrap();
    await loadBootstrap(depends);

    expect(apiCall).toHaveBeenCalledTimes(1);
  });

  it('a path that is not a settings section warms nothing', () => {
    warmDashboardSettings(new URL('https://oh.feega.app/app'));

    expect(apiCall).not.toHaveBeenCalled();
  });
});
