import { describe, expect, it, vi } from 'vitest';
import { githubVisibility, projectFieldsOf, projectMetaOf, remoteOf, type ProjectPorts, type VisibilityCache, Visibility } from './project-meta';

const files = (names: string[]) => names.join('\n');

const ports = (over: Partial<ProjectPorts> & { fs?: Record<string, string>; remote?: string; tracked?: string[] } = {}): ProjectPorts => {
  const { fs = {}, remote = 'git@github.com:feega/app.git', tracked = ['src/a.ts'], ...rest } = over;
  return {
    git: async (args) => {
      if (args[0] === 'remote') {
        if (!remote) {
          throw new Error('no remote');
        }
        return `${remote}\n`;
      }
      return files(tracked);
    },
    readText: async (path) => fs[path] ?? null,
    exists: async (path) => path in fs,
    visibilityOf: async () => Visibility.Public,
    ...rest
  };
};

describe('remoteOf', () => {
  it.each([
    ['git@github.com:Feega/App.git', 'github', 'Feega/App'],
    ['https://github.com/feega/app', 'github', 'feega/app'],
    ['https://user:token@github.com/feega/app.git', 'github', 'feega/app'],
    ['ssh://git@gitlab.com/group/proj.git', 'gitlab', 'group/proj'],
    ['https://bitbucket.org/team/repo.git', 'bitbucket', 'team/repo'],
    ['https://git.corp.example/team/repo.git', 'other', 'team/repo']
  ])('reads %s', (url, host, name) => {
    expect(remoteOf(url)).toMatchObject({ host, name });
  });

  it('is null for something that is not a remote', () => {
    expect(remoteOf('')).toBeNull();
    expect(remoteOf('/Users/me/repo')).toBeNull();
  });

  it('normalizes so the same project hashes the same however it is cloned', () => {
    expect(remoteOf('git@github.com:Feega/App.git')?.key).toBe(remoteOf('https://github.com/feega/app')?.key);
  });
});

describe('projectMetaOf', () => {
  it('reads the stack from the files', async () => {
    const meta = await projectMetaOf(
      ports({
        fs: { 'pnpm-lock.yaml': '', 'tsconfig.json': '', 'turbo.json': '', 'package.json': JSON.stringify({ devDependencies: { '@sveltejs/kit': '^2.5.1' } }) }
      }),
      'sveltekit'
    );

    expect(meta.dims).toEqual({ framework_version: '2', package_manager: 'pnpm', monorepo: true, typescript: true, size_bucket: '<50', component_bucket: '<50' });
  });

  it('is not a monorepo without a workspace marker, and has no typescript without tsconfig', async () => {
    const meta = await projectMetaOf(ports({ fs: { 'package-lock.json': '', 'package.json': '{}' } }), 'generic');

    expect(meta.dims).toMatchObject({ monorepo: false, typescript: false, package_manager: 'npm' });
    expect(meta.dims).not.toHaveProperty('framework_version');
  });

  it('sees package.json workspaces as a monorepo', async () => {
    const meta = await projectMetaOf(ports({ fs: { 'package.json': JSON.stringify({ workspaces: ['packages/*'] }) } }), null);

    expect(meta.dims.monorepo).toBe(true);
  });

  it('buckets file and component counts', async () => {
    const tracked = [...Array.from({ length: 300 }, (_, i) => `src/f${i}.ts`), ...Array.from({ length: 60 }, (_, i) => `src/C${i}.svelte`)];
    const meta = await projectMetaOf(ports({ tracked }), null);

    expect(meta.dims).toMatchObject({ size_bucket: '<1000', component_bucket: '<200' });
  });

  it('has no repo identity without a remote', async () => {
    const meta = await projectMetaOf(ports({ remote: '' }), null);

    expect(meta.repo).toBeNull();
    expect(projectFieldsOf(meta, false)).toMatchObject({ repo_host: 'none' });
  });

  it('only asks GitHub about GitHub remotes', async () => {
    const visibilityOf = vi.fn(async () => Visibility.Public as const);
    await projectMetaOf(ports({ remote: 'https://gitlab.com/g/p.git', visibilityOf }), null);

    expect(visibilityOf).not.toHaveBeenCalled();
  });
});

describe('projectFieldsOf', () => {
  const metaOf = (visibility: Visibility, remote = 'git@github.com:feega/app.git') =>
    projectMetaOf(ports({ remote, visibilityOf: async () => visibility }), null);

  it('sends the full name of a public repo and no hash', async () => {
    const fields = projectFieldsOf(await metaOf(Visibility.Public), false);

    expect(fields).toMatchObject({ repo_name: 'feega/app', repo_visibility: 'public', repo_host: 'github' });
    expect(fields).not.toHaveProperty('repo_hash');
  });

  it('sends only a hash for a private repo when signed out', async () => {
    const fields = projectFieldsOf(await metaOf(Visibility.Private), false);

    expect(fields).toMatchObject({ repo_visibility: 'private', repo_host: 'github' });
    expect(fields.repo_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(fields).not.toHaveProperty('repo_name');
    expect(JSON.stringify(fields)).not.toContain('feega');
  });

  it('sends the name of a private repo when signed in', async () => {
    expect(projectFieldsOf(await metaOf(Visibility.Private), true)).toMatchObject({ repo_name: 'feega/app', repo_visibility: 'private' });
  });

  it('never sends the name of a repo it could not classify, signed in or not', async () => {
    const meta = await metaOf(Visibility.Unknown);

    expect(projectFieldsOf(meta, true)).not.toHaveProperty('repo_name');
    expect(projectFieldsOf(meta, false)).toMatchObject({ repo_visibility: 'unknown' });
  });

  it('never sends a name for a host other than GitHub', async () => {
    const fields = projectFieldsOf(await metaOf(Visibility.Unknown, 'https://gitlab.com/group/proj.git'), true);

    expect(fields).toMatchObject({ repo_host: 'gitlab' });
    expect(fields).not.toHaveProperty('repo_name');
  });

  it('gives the same hash for the same project and a different one for another', async () => {
    const a = projectFieldsOf(await metaOf(Visibility.Private), false).repo_hash;
    const same = projectFieldsOf(await projectMetaOf(ports({ remote: 'https://github.com/Feega/App.git', visibilityOf: async () => Visibility.Private }), null), false).repo_hash;
    const other = projectFieldsOf(await metaOf(Visibility.Private, 'git@github.com:feega/other.git'), false).repo_hash;

    expect(same).toBe(a);
    expect(other).not.toBe(a);
  });
});

const memoryCache = (): VisibilityCache => {
  const map = new Map<string, string>();
  return { get: (key) => map.get(key), set: (key, value) => void map.set(key, value) };
};

const answer = (status: number) => vi.fn(async () => new Response(null, { status }));

describe('githubVisibility', () => {
  const today = () => '2026-12-05';

  it('maps 200 to public and 404 to private', async () => {
    expect(await githubVisibility({ fetch: answer(200), cache: memoryCache(), today })('a/b')).toBe('public');
    expect(await githubVisibility({ fetch: answer(404), cache: memoryCache(), today })('a/b')).toBe('private');
  });

  it('asks the unauthenticated repo endpoint with a timeout', async () => {
    const fetch = answer(200);
    await githubVisibility({ fetch, cache: memoryCache(), today })('Feega/App');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];

    expect(url).toBe('https://api.github.com/repos/Feega/App');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(init.headers ?? {})).not.toMatch(/authorization/i);
  });

  it('asks once per repo per day', async () => {
    const fetch = answer(200);
    const cache = memoryCache();
    const ask = githubVisibility({ fetch, cache, today });
    await ask('a/b');
    await ask('a/b');
    await githubVisibility({ fetch, cache, today: () => '2026-12-06' })('a/b');

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('is unknown, and not cached, when the network or the rate limit fails', async () => {
    const cache = memoryCache();
    const failing = vi.fn(async () => {
      throw new Error('offline');
    });

    expect(await githubVisibility({ fetch: failing, cache, today })('a/b')).toBe('unknown');
    expect(await githubVisibility({ fetch: answer(403), cache, today })('a/b')).toBe('unknown');
    expect(await githubVisibility({ fetch: answer(200), cache, today })('a/b')).toBe('public');
  });

  it('keeps no repo name in the cache', async () => {
    const cache = memoryCache();
    const keys: string[] = [];
    await githubVisibility({ fetch: answer(404), cache: { get: cache.get, set: (key, value) => (keys.push(key, value), cache.set(key, value)) }, today })('secret-org/secret-repo');

    expect(keys.join()).not.toContain('secret');
  });
});
