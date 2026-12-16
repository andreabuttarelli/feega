import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import type { AppsApi } from './apps-host';
import { AppCategory, AppsStep, type AppsView } from './apps-view';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const SLACK = { slug: 'slack', name: 'Slack', description: 'Chat', logo: null, category: AppCategory.Communication, recommended: false, connected: false };

const opened: string[] = [];
const logged: string[] = [];

const api: AppsApi = {
  list: async (filter) => ({ team: 'Acme', canManage: true, toolkits: filter.category === AppCategory.Analytics ? [] : [SLACK] }),
  connect: async (toolkit) => ({ redirectUrl: `https://connect.test/${toolkit}` }),
  disconnect: async () => undefined
};

async function setup(api: AppsApi, signedIn = true) {
  const root = mkdtempSync(join(tmpdir(), 'feega-apps-'));
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const account = memoryAccountStore();
  if (signedIn) {
    await account.write({ access_token: 't', refresh_token: 'r', expires_at: 9999999999, user: { id: 'u', email: 'a@x.test' } });
  }
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.PreviewUnknown]: false }),
    stored: () => undefined,
    store: async () => undefined,
    log: (line: string) => void logged.push(line),
    account,
    onboarding: memoryOnboardingStore(),
    teams: { teamUrl: 'x', teams: async () => [], chooseTeam: async () => undefined, apps: api },
    openExternal: (url: string) => void opened.push(url),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);

  return { root, sent, send: (m: HostMessage) => deliver(m) };
}


const views = (sent: ViewMessage[]) => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.ConnectedApps }> => m.kind === ToView.ConnectedApps).map((m) => m.view);
const last = (sent: ViewMessage[]): AppsView => views(sent).at(-1)!;

describe('Connect apps through the session', () => {
  it('lists the apps of the team, opens the connection page and lists again after a disconnect', async () => {
    const { sent, send } = await setup(api);

    await send({ kind: ToHost.AppsList, filter: { search: '', category: AppCategory.All } });
    expect(last(sent)).toMatchObject({ step: AppsStep.Ready, team: 'Acme', toolkits: [SLACK] });

    await send({ kind: ToHost.AppsConnect, toolkit: 'slack' });
    expect(opened).toEqual(['https://connect.test/slack']);

    await send({ kind: ToHost.AppsDisconnect, toolkit: 'slack', filter: { search: '', category: AppCategory.Analytics } });
    expect(last(sent).toolkits).toEqual([]);
  });

  it('logs the status when the account service refuses the list', async () => {
    logged.length = 0;
    const { sent, send } = await setup({ ...api, list: async () => Promise.reject(Object.assign(new Error('request failed (404)'), { status: 404 })) });

    await send({ kind: ToHost.AppsList, filter: { search: '', category: AppCategory.All } });

    expect(last(sent)).toMatchObject({ error: 'Apps could not be reached. Try again in a minute.', toolkits: [] });
    expect(logged).toEqual(['connect apps failed (404): request failed (404)']);
  });

  it('connects an app asked from a chat, once signed in', async () => {
    opened.length = 0;
    const { send } = await setup(api);

    await send({ kind: ToHost.ConnectApp, toolkit: 'posthog' });

    expect(opened).toEqual(['https://connect.test/posthog']);
  });

  it('signs in first when nobody is signed in, and does not connect before that', async () => {
    opened.length = 0;
    const { send } = await setup(api, false);

    void send({ kind: ToHost.ConnectApp, toolkit: 'posthog' });
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(opened).toHaveLength(1);
    expect(opened[0]).not.toContain('connect.test');
  });
});
