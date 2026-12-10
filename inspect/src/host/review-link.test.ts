import { describe, expect, it } from 'vitest';
import { LinkMode, cloudUrlOf, liveOf, reviewLinkOf, type Git } from './review-link';

const BASE = 'http://localhost:4700';

type Repo = { remote?: string; branch?: string; counts?: string | null };

function gitOf({ remote = 'git@github.com:ada/site.git', branch = 'feat/hero', counts = '0\t0' }: Repo = {}): Git {
  const answers: Record<string, string | null> = {
    'remote get-url origin': remote,
    'rev-parse --abbrev-ref HEAD': branch,
    'rev-list --left-right --count @{u}...HEAD': counts
  };
  return async (args) => {
    const answer = answers[args.join(' ')];
    if (answer === null || answer === undefined) {
      throw new Error('fatal');
    }
    return `${answer}\n`;
  };
}

const ask = (git: Git, mode = LinkMode.Branch, live = null as null | { repo: string; ref: string; room: string; cloud?: string }) => reviewLinkOf({ git, cwd: '/w/site', base: BASE, mode, live });

describe('the review link', () => {
  it('opens the pushed branch in Feega Cloud', async () => {
    expect(await ask(gitOf())).toEqual({ url: `${BASE}/app/cloud/open?repo=ada%2Fsite&ref=feat%2Fhero`, mode: LinkMode.Branch });
  });

  it('warns with the exact push command when the branch has no upstream', async () => {
    const link = await ask(gitOf({ counts: null }));

    expect(link.warning).toBe('The branch feat/hero is not on GitHub yet: run git push -u origin feat/hero');
    expect(link.push).toBe('git push -u origin feat/hero');
  });

  it('warns when local commits are not pushed', async () => {
    const link = await ask(gitOf({ counts: '0\t2' }));

    expect(link.warning).toBe('2 commits of feat/hero are not on GitHub yet: run git push -u origin feat/hero');
  });

  it('refuses a folder whose origin is not on GitHub', async () => {
    await expect(ask(gitOf({ remote: 'https://gitlab.com/ada/site.git' }))).rejects.toThrow('origin is not a GitHub repository');
  });

  it('opens the live room of an active connect session', async () => {
    const link = await ask(gitOf(), LinkMode.Live, { repo: 'ada/site', ref: 'main', room: 'abc123', cloud: 'https://cloud.feega.app' });

    expect(link).toEqual({ url: 'https://cloud.feega.app/app/cloud/open?repo=ada%2Fsite&ref=main&room=abc123', mode: LinkMode.Live });
  });

  it('asks for npx feega connect when live has no session', async () => {
    await expect(ask(gitOf(), LinkMode.Live)).rejects.toThrow('npx feega connect');
  });
});

describe('the live room of a session', () => {
  it('is the room of a Cloud session', () => {
    expect(liveOf({ mode: 'cloud', repo: 'ada/site', ref: 'main', room: 'abc', cloud: 'https://c' })).toEqual({ repo: 'ada/site', ref: 'main', room: 'abc', cloud: 'https://c' });
  });

  it('is nothing for a local editor or a room not named yet', () => {
    expect(liveOf({ mode: 'local' })).toBeNull();
    expect(liveOf({ mode: 'cloud', repo: 'ada/site', ref: 'main', room: '' })).toBeNull();
  });
});

describe('the Cloud address', () => {
  it('is the Feega web app unless the environment names another', () => {
    expect(cloudUrlOf({})).toBe('https://oh.feega.app');
    expect(cloudUrlOf({ FEEGA_CLOUD_URL: 'http://localhost:5173' })).toBe('http://localhost:5173');
  });
});
