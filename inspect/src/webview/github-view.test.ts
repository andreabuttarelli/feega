import { describe, expect, it } from 'vitest';
import { GithubLink } from '../host/github-account';
import { githubRowOf } from './github-view';

const URL = 'https://oh.test/app/settings/github';

describe('githubRowOf', () => {
  it('says who the account is connected as', () => {
    expect(githubRowOf({ link: GithubLink.Connected, login: 'ada', settingsUrl: URL })).toBe('GitHub: connected as @ada');
  });

  it('invites to connect when the account has no GitHub', () => {
    expect(githubRowOf({ link: GithubLink.Disconnected, login: null, settingsUrl: URL })).toBe('Connect GitHub');
  });

  it('shows no row when the server cannot offer GitHub, or before it answered', () => {
    expect(githubRowOf({ link: GithubLink.Unavailable, login: null, settingsUrl: URL })).toBeNull();
    expect(githubRowOf(null)).toBeNull();
  });
});
