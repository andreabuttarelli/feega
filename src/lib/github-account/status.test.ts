import { describe, expect, it } from 'vitest';
import { GithubState, githubStatusOf, GITHUB_CONNECT_PATH, GITHUB_SETTINGS_PATH } from './status';

const APP = { slug: 'feega' };
const CONNECTION = { githubUserId: 1, login: 'ada', avatar: 'a.png', installationIds: [7, 9] };

describe('githubStatusOf', () => {
  it('is unavailable when the server has no GitHub App', () => {
    expect(githubStatusOf(null, null).state).toBe(GithubState.Unavailable);
  });

  it('is disconnected for an account that never connected', () => {
    expect(githubStatusOf(APP, null)).toMatchObject({ state: GithubState.Disconnected, login: null, connectPath: GITHUB_CONNECT_PATH });
  });

  it('shows the login and manages repos on the first installation', () => {
    expect(githubStatusOf(APP, CONNECTION)).toMatchObject({ state: GithubState.Connected, login: 'ada', installationCount: 2, manageUrl: 'https://github.com/settings/installations/7' });
  });

  it('sends a connected account without installation to install the App', () => {
    expect(githubStatusOf(APP, { ...CONNECTION, installationIds: [] })).toMatchObject({ installationCount: 0, manageUrl: 'https://github.com/apps/feega/installations/new' });
  });

  it('adds another account or organisation through the GitHub account picker', () => {
    expect(githubStatusOf(APP, CONNECTION)).toMatchObject({ addAccountUrl: 'https://github.com/apps/feega/installations/select_target' });
  });

  it('connects through the page that returns to GitHub settings', () => {
    expect(GITHUB_CONNECT_PATH).toBe(`/api/cloud/github?next=${encodeURIComponent(GITHUB_SETTINGS_PATH)}`);
  });
});
