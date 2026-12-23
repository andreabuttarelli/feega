import { describe, expect, it } from 'vitest';
import { githubWrite } from './github-write';
import { GithubRefusal, GithubRefused } from './save-out';
import { Visibility } from './visibility';

type Seen = { method: string; path: string; body: Record<string, unknown> | null; authorization: string | null };

function api(answer: (method: string, path: string) => { status: number; body?: unknown }) {
  const seen: Seen[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = String(input).replace('https://api.github.com', '');
    seen.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : null, authorization: new Headers(init?.headers).get('authorization') });
    const { status, body } = answer(method, path);

    return new Response(JSON.stringify(body ?? {}), { status });
  }) as typeof fetch;

  return { seen, port: githubWrite({ token: async () => 'ghu_secret', send }) };
}

const refusedWith = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof GithubRefused ? error.refusal : 'other-error';
  }

  return null;
};

describe('github write port', () => {
  it('creates a ref with no force flag and updates one without force', async () => {
    const { seen, port } = api(() => ({ status: 200 }));
    await port.createRef('acme/site', 'feega/x', 'c1');
    await port.updateRef('acme/site', 'feega/x', 'c2');

    expect(seen[0]).toMatchObject({ method: 'POST', path: '/repos/acme/site/git/refs', body: { ref: 'refs/heads/feega/x', sha: 'c1' } });
    expect(seen[1]).toMatchObject({ method: 'PATCH', path: '/repos/acme/site/git/refs/heads/feega/x', body: { sha: 'c2', force: false } });
    expect(seen.every((call) => call.authorization === 'Bearer ghu_secret')).toBe(true);
  });

  it.each([
    [403, { message: 'Resource not accessible by integration' }, GithubRefusal.NoWrite],
    [404, { message: 'Not Found' }, GithubRefusal.NoWrite],
    [403, { message: 'Protected branch update failed' }, GithubRefusal.Protected],
    [422, { message: 'Reference already exists' }, GithubRefusal.Exists],
    [422, { message: 'Validation Failed', errors: [{ message: 'A pull request already exists for acme:feega/x.' }] }, GithubRefusal.Other],
    [422, { message: 'Reference does not exist' }, GithubRefusal.Missing],
    [500, {}, GithubRefusal.Other]
  ])('maps a create answer %i %j to %s', async (status, body, refusal) => {
    const { port } = api(() => ({ status, body }));

    expect(await refusedWith(port.createRef('acme/site', 'feega/x', 'c1'))).toBe(refusal);
  });

  it('moves only refs under refs/feega/autosave, forcing there and nowhere else', async () => {
    const { seen, port } = api(() => ({ status: 200 }));
    await port.moveRef('acme/site', 'refs/feega/autosave/x', 'c1');

    expect(seen[0]).toMatchObject({ method: 'PATCH', path: '/repos/acme/site/git/refs/feega/autosave/x', body: { sha: 'c1', force: true } });
    expect(await refusedWith(port.moveRef('acme/site', 'refs/heads/main', 'c1'))).toBe(GithubRefusal.Other);
    expect(seen).toHaveLength(1);
  });

  it('moves a carry-on ref the same way, and still never a branch or a pull ref', async () => {
    const { seen, port } = api(() => ({ status: 200 }));
    await port.moveRef('acme/site', 'refs/feega/carry/3f2a9c10-b7d1e2f3', 'c1');

    expect(seen[0]).toMatchObject({ method: 'PATCH', path: '/repos/acme/site/git/refs/feega/carry/3f2a9c10-b7d1e2f3', body: { sha: 'c1', force: true } });
    expect(await refusedWith(port.moveRef('acme/site', 'refs/pull/1/head', 'c1'))).toBe(GithubRefusal.Other);
  });

  it('lists the refs under a prefix with the commit each points at', async () => {
    const { seen, port } = api(() => ({ status: 200, body: [{ ref: 'refs/feega/carry/3f2a9c10-b7d1e2f3', object: { sha: 'c1' } }] }));

    expect(await port.matchingRefs!('acme/site', 'refs/feega/carry/3f2a9c10-')).toEqual([{ ref: 'refs/feega/carry/3f2a9c10-b7d1e2f3', sha: 'c1' }]);
    expect(seen[0]).toMatchObject({ method: 'GET', path: '/repos/acme/site/git/matching-refs/feega/carry/3f2a9c10-' });
  });

  it('reads when a commit was made and what it sits on', async () => {
    const { port } = api(() => ({ status: 200, body: { committer: { date: '2026-12-23T18:00:00Z' }, parents: [{ sha: 'b1' }] } }));

    expect(await port.commitInfo!('acme/site', 'c1')).toEqual({ atMs: Date.UTC(2026, 11, 23, 18), parent: 'b1' });
  });

  it('creates the autosave ref when it does not exist yet', async () => {
    const { seen, port } = api((method) => (method === 'PATCH' ? { status: 422, body: { message: 'Reference does not exist' } } : { status: 201 }));
    await port.moveRef('acme/site', 'refs/feega/autosave/x', 'c1');

    expect(seen[1]).toMatchObject({ method: 'POST', body: { ref: 'refs/feega/autosave/x', sha: 'c1' } });
  });

  it('maps a non fast forward update to moved', async () => {
    const { port } = api(() => ({ status: 422, body: { message: 'Update is not a fast forward' } }));

    expect(await refusedWith(port.updateRef('acme/site', 'feega/x', 'c1'))).toBe(GithubRefusal.Moved);
  });

  it('does not put the GitHub answer text in the error', async () => {
    const { port } = api(() => ({ status: 500, body: { message: 'ghu_secret leaked' } }));
    const error = await port.createRef('acme/site', 'b', 'c').catch((caught: Error) => caught);

    expect((error as Error).message).not.toContain('ghu_secret');
  });

  it('reads the base tree with modes', async () => {
    const { port } = api(() => ({ status: 200, body: { truncated: false, tree: [{ path: 'a', mode: '100755', type: 'blob', sha: 's1' }, { path: 'd', mode: '040000', type: 'tree', sha: 's2' }] } }));

    expect(await port.baseEntries('acme/site', 'c0')).toEqual([{ path: 'a', mode: '100755', sha: 's1' }]);
  });

  it('refuses a truncated base tree instead of guessing', async () => {
    const { port } = api(() => ({ status: 200, body: { truncated: true, tree: [] } }));

    expect(await refusedWith(port.baseEntries('acme/site', 'c0'))).toBe(GithubRefusal.Other);
  });

  it('knows a commit is merged when the default branch contains it', async () => {
    const { seen, port } = api((_method, path) => (path === '/repos/acme/site' ? { status: 200, body: { default_branch: 'main' } } : { status: 200, body: { status: 'behind' } }));

    expect(await port.isMerged('acme/site', 'c0de0001')).toBe(true);
    expect(seen[1].path).toBe('/repos/acme/site/compare/main...c0de0001');
  });

  it.each(['ahead', 'diverged'])('knows a commit is not merged when the comparison says %s', async (status) => {
    const { port } = api((_method, path) => (path === '/repos/acme/site' ? { status: 200, body: { default_branch: 'main' } } : { status: 200, body: { status } }));

    expect(await port.isMerged('acme/site', 'c0de0001')).toBe(false);
  });

  it('deletes only refs under the autosave prefix', async () => {
    const { seen, port } = api(() => ({ status: 200 }));
    await port.deleteRef('acme/site', 'refs/feega/autosave/shop-ab12');

    expect(seen[0]).toMatchObject({ method: 'DELETE', path: '/repos/acme/site/git/refs/feega/autosave/shop-ab12' });
    expect(await refusedWith(port.deleteRef('acme/site', 'refs/heads/main'))).toBe(GithubRefusal.Other);
    expect(seen).toHaveLength(1);
  });

  it('finds the open pull request of a branch', async () => {
    const { seen, port } = api(() => ({ status: 200, body: [{ html_url: 'https://github.com/acme/site/pull/7' }] }));

    expect(await port.findPull('acme/site', 'feega/x')).toBe('https://github.com/acme/site/pull/7');
    expect(seen[0].path).toBe('/repos/acme/site/pulls?state=open&head=acme%3Afeega%2Fx');
  });

  it('finds none when no pull request is open', async () => {
    const { port } = api(() => ({ status: 200, body: [] }));

    expect(await port.findPull('acme/site', 'feega/x')).toBeNull();
  });

  it('reads whether the repository is public from GitHub, and counts a failed answer as unknown', async () => {
    const answers: Record<string, { status: number; body?: unknown }> = {
      '/repos/acme/open': { status: 200, body: { private: false } },
      '/repos/acme/closed': { status: 200, body: { private: true } },
      '/repos/acme/down': { status: 502 }
    };
    const { port } = api((_method, path) => answers[path]);

    expect(await port.visibility!('acme/open')).toBe(Visibility.Public);
    expect(await port.visibility!('acme/closed')).toBe(Visibility.Private);
    expect(await port.visibility!('acme/down')).toBe(Visibility.Unknown);
  });
});
