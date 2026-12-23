import { describe, expect, it } from 'vitest';
import { githubFactsOf } from './github-facts';

const hubOf = (asked: string[]) => ({ headOf: async (_repo: string, ref: string) => (asked.push(ref), `sha-of-${ref}`), token: async () => 'ghs_1' });

describe('which commit a project opens from', () => {
  it('reads the default branch when the project names none', async () => {
    const asked: string[] = [];

    expect(await githubFactsOf(hubOf(asked), 'acme/site')).toEqual({ sha: 'sha-of-HEAD', githubToken: 'ghs_1' });
  });

  it('reads the branch the project works on', async () => {
    const asked: string[] = [];

    expect(await githubFactsOf(hubOf(asked), 'acme/site', 'release')).toEqual({ sha: 'sha-of-release', githubToken: 'ghs_1' });
    expect(asked).toEqual(['release']);
  });
});
