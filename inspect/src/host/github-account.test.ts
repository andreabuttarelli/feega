import { describe, expect, it } from 'vitest';
import { GithubLink, githubHost, githubMenuOf, githubSettingsUrl, type GithubApi, type GithubMenu } from './github-account';

const BASE = 'https://oh.test';

describe('githubMenuOf', () => {
  it('names the connected login', () => {
    expect(githubMenuOf({ state: 'connected', login: 'ada' }, BASE)).toEqual({ link: GithubLink.Connected, login: 'ada', settingsUrl: `${BASE}/app/settings/github` });
  });

  it('offers to connect when the account has no GitHub', () => {
    expect(githubMenuOf({ state: 'disconnected', login: null }, BASE).link).toBe(GithubLink.Disconnected);
  });

  it('hides the row when the server cannot sign in with GitHub', () => {
    expect(githubMenuOf({ state: 'unavailable', login: null }, BASE).link).toBe(GithubLink.Unavailable);
  });

  it('reads an unknown answer as unavailable', () => {
    expect(githubMenuOf({ state: 'weird' }, BASE).link).toBe(GithubLink.Unavailable);
  });
});

function setup(over: { signedIn?: boolean; api?: Partial<GithubApi> } = {}) {
  const shown: GithubMenu[] = [];
  const opened: string[] = [];
  const api: GithubApi = { githubUrl: githubSettingsUrl(BASE), pull: async () => null, github: async () => githubMenuOf({ state: 'connected', login: 'ada' }, BASE), ...over.api };
  const host = githubHost({ api, signedIn: async () => over.signedIn ?? true, shown: (menu) => void shown.push(menu), openExternal: (url) => void opened.push(url) });

  return { host, shown, opened };
}

describe('githubHost', () => {
  it('shows the GitHub line of a signed in account', async () => {
    const { host, shown } = setup();

    await host.show();

    expect(shown).toEqual([{ link: GithubLink.Connected, login: 'ada', settingsUrl: `${BASE}/app/settings/github` }]);
  });

  it('shows the disconnected line when signed out, without asking the server', async () => {
    const { host, shown } = setup({ signedIn: false, api: { github: async () => Promise.reject(new Error('called')) } });

    await host.show();

    expect(shown[0].link).toBe(GithubLink.Unavailable);
  });

  it('falls back to unavailable when the server cannot be reached', async () => {
    const { host, shown } = setup({ api: { github: async () => Promise.reject(new Error('offline')) } });

    await host.show();

    expect(shown[0].link).toBe(GithubLink.Unavailable);
  });

  it('shows unavailable when the platform has no account api that knows GitHub', async () => {
    const shown: GithubMenu[] = [];
    await githubHost({ api: {}, signedIn: async () => true, shown: (menu) => void shown.push(menu), openExternal: () => undefined }).show();

    expect(shown[0].link).toBe(GithubLink.Unavailable);
  });

  it('opens the web settings page, where GitHub is connected', () => {
    const { host, opened } = setup();

    host.open();

    expect(opened).toEqual([`${BASE}/app/settings/github`]);
  });
});
