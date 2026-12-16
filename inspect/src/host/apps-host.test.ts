import { describe, expect, it, vi } from 'vitest';
import { appsHost } from './apps-host';
import { AppCategory, AppsStep, type AppsView } from './apps-view';
import type { AppsApi } from './apps-host';

const SLACK = { slug: 'slack', name: 'Slack', description: 'Chat', logo: null, category: AppCategory.Communication, recommended: false, connected: false };

function setup(api: Partial<AppsApi> | undefined, signedIn = true) {
  const shown: AppsView[] = [];
  const opened: string[] = [];
  const logged: string[] = [];
  const full: AppsApi = { list: async () => ({ team: 'Acme', canManage: true, toolkits: [SLACK] }), connect: async (toolkit) => ({ redirectUrl: `https://connect.test/${toolkit}` }), disconnect: async () => undefined, ...api };
  const host = appsHost({ api: api === undefined ? undefined : full, signedIn: async () => signedIn, shown: (view) => void shown.push(view), openExternal: (url) => void opened.push(url), log: (line) => void logged.push(line) });

  return { host, shown, opened, logged };
}

describe('appsHost', () => {
  it('asks to sign in instead of listing when signed out', async () => {
    const { host, shown } = setup({}, false);

    await host.list({ search: '', category: AppCategory.All });

    expect(shown).toEqual([{ step: AppsStep.SignedOut, team: null, canManage: false, toolkits: [] }]);
  });

  it('shows the toolkits of the team with the filter asked', async () => {
    const list = vi.fn(async () => ({ team: 'Acme', canManage: false, toolkits: [SLACK] }));
    const { host, shown } = setup({ list });

    await host.list({ search: 'sl', category: AppCategory.Communication });

    expect(list).toHaveBeenCalledWith({ search: 'sl', category: AppCategory.Communication });
    expect(shown[0]).toMatchObject({ step: AppsStep.Ready, team: 'Acme', canManage: false, toolkits: [SLACK] });
  });

  it('opens the connection page in the browser', async () => {
    const { host, opened } = setup({});

    await host.connect('slack');

    expect(opened).toEqual(['https://connect.test/slack']);
  });

  it('disconnects and lists again', async () => {
    const disconnect = vi.fn(async () => undefined);
    const { host, shown } = setup({ disconnect });

    await host.disconnect('slack', { search: '', category: AppCategory.All });

    expect(disconnect).toHaveBeenCalledWith('slack');
    expect(shown).toHaveLength(1);
  });

  it('says the apps are unavailable when the account service fails', async () => {
    const { host, shown, logged } = setup({ list: async () => Promise.reject(Object.assign(new Error('request failed (404)'), { status: 404 })) });

    await host.list({ search: '', category: AppCategory.All });

    expect(shown[0]).toMatchObject({ step: AppsStep.Ready, toolkits: [], error: 'Apps could not be reached. Try again in a minute.' });
    expect(logged).toEqual(['connect apps failed (404): request failed (404)']);
  });

  it('says the server has no apps set up when it answers not configured', async () => {
    const { host, shown } = setup({ list: async () => Promise.reject(Object.assign(new Error('apps_not_configured'), { status: 503 })) });

    await host.list({ search: '', category: AppCategory.All });

    expect(shown[0]).toMatchObject({ error: "Apps aren't set up on this server yet." });
  });
});
