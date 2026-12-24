import { execFile } from 'node:child_process';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Call, Handler } from './world';

const OWNER_LOGIN = 'journey-owner';
const FIRST_INSTALLATION_ID = 424242;
const NOT_FOUND = 404;
const FOUND = 302;
const CREATED = 201;
const MAX_BUFFER = 600_000_000;
const BAD_GATEWAY = 502;

export type Repo = { name: string; visibility: 'public' | 'private'; gitDir: string };

export type GithubWorld = { repos: Map<string, Repo>; calls: string[]; broken: Set<string>; archive: ArchiveMode };

export enum ArchiveMode {
  Serve = 'serve',
  Fail = 'fail'
}

export const newGithubWorld = (): GithubWorld => ({ repos: new Map(), calls: [], broken: new Set(), archive: ArchiveMode.Serve });

const lower = (text: string): string => text.toLowerCase();

function git(gitDir: string, args: string[], input?: Buffer, env: Record<string, string> = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile('git', ['--git-dir', gitDir, ...args], { encoding: 'buffer', maxBuffer: MAX_BUFFER, env: { ...process.env, ...env } }, (error, stdout, stderr) =>
      error ? reject(new Error(`git ${args[0]}: ${stderr.toString()}`)) : resolve(stdout)
    );
    input !== undefined && child.stdin?.end(input);
  });
}

const textOf = async (gitDir: string, args: string[], input?: Buffer, env?: Record<string, string>): Promise<string> => (await git(gitDir, args, input, env)).toString('utf8').trim();

const jsonBody = (call: Call): Record<string, any> => (call.body.length ? JSON.parse(call.body.toString('utf8')) : {});

const notFound = (): Response => Response.json({ message: 'Not Found' }, { status: NOT_FOUND });

const repoJson = (name: string, repo: Repo, branch: string) => ({
  id: 1,
  full_name: name,
  private: repo.visibility === 'private',
  default_branch: branch,
  pushed_at: '2026-12-01T00:00:00Z',
  permissions: { pull: true, push: true, admin: false }
});

const installation = (owner: string, index: number) => ({
  id: FIRST_INSTALLATION_ID + index,
  html_url: `https://github.com/settings/installations/${FIRST_INSTALLATION_ID + index}`,
  account: { login: owner },
  permissions: { contents: 'write', metadata: 'read' },
  repository_selection: 'all',
  suspended_at: null
});

async function headOf(repo: Repo, ref: string): Promise<string | null> {
  try {
    return await textOf(repo.gitDir, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  } catch {
    return null;
  }
}

async function treeEntries(repo: Repo, commit: string): Promise<{ path: string; sha: string; size: number }[]> {
  const listed = await textOf(repo.gitDir, ['ls-tree', '-r', '-l', '-z', commit]);

  return listed
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      const [, , sha, size] = meta.split(/\s+/);

      return { path, sha, size: Number(size) };
    });
}

async function newTree(repo: Repo, baseTree: string | null, entries: { path: string; sha: string | null; mode: string }[]): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'journey-index-'));
  const index = join(dir, 'index');
  const env = { GIT_INDEX_FILE: index };
  try {
    baseTree && (await git(repo.gitDir, ['read-tree', baseTree], undefined, env));
    for (const entry of entries) {
      const args = entry.sha === null ? ['update-index', '--force-remove', entry.path] : ['update-index', '--add', '--cacheinfo', `${entry.mode},${entry.sha},${entry.path}`];
      await git(repo.gitDir, args, undefined, env);
    }

    return await textOf(repo.gitDir, ['write-tree'], undefined, env);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function cloneForWrites(source: string, target: string): Promise<string> {
  existsSync(target) && rmSync(target, { recursive: true, force: true });
  await new Promise<void>((resolve, reject) => execFile('git', ['clone', '--bare', '--quiet', source, target], (error) => (error ? reject(error) : resolve())));

  return target;
}

type Route = { method: string; pattern: RegExp; run: (match: RegExpMatchArray, call: Call, world: GithubWorld) => Promise<Response> };

const ofRepo = (world: GithubWorld, owner: string, name: string): Repo | undefined => world.repos.get(lower(`${owner}/${name}`));

const ownersOf = (world: GithubWorld): string[] => [...new Set([...world.repos.keys()].map((name) => name.split('/')[0]))];

const REPO_PATH = '/repos/([^/]+)/([^/]+)';

async function defaultBranch(repo: Repo): Promise<string> {
  return textOf(repo.gitDir, ['symbolic-ref', '--short', 'HEAD']);
}

const withRepo = (run: (repo: Repo, match: RegExpMatchArray, call: Call, name: string) => Promise<Response>) => async (match: RegExpMatchArray, call: Call, world: GithubWorld) => {
  const repo = ofRepo(world, match[1], match[2]);

  return repo ? run(repo, match, call, `${match[1]}/${match[2]}`) : notFound();
};

const ROUTES: Route[] = [
  { method: 'GET', pattern: /^\/user$/, run: async () => Response.json({ id: 4242, login: OWNER_LOGIN, avatar_url: '' }) },
  { method: 'GET', pattern: /^\/users\/([^/]+)$/, run: async (match) => Response.json({ id: 4242, login: match[1] }) },
  { method: 'GET', pattern: /^\/user\/installations$/, run: async (_match, _call, world) => Response.json({ total_count: ownersOf(world).length, installations: ownersOf(world).map(installation) }) },
  {
    method: 'GET',
    pattern: /^\/user\/installations\/\d+\/repositories$/,
    run: async (_match, _call, world) => Response.json({ total_count: world.repos.size, repositories: [...world.repos.entries()].map(([name, repo]) => repoJson(name, repo, 'main')) })
  },
  { method: 'POST', pattern: /^\/app\/installations\/\d+\/access_tokens$/, run: async () => Response.json({ token: 'ghs_journey', expires_at: '2099-01-01T00:00:00Z' }, { status: CREATED }) },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}$`),
    run: withRepo(async (repo, _match, _call, name) => Response.json(repoJson(name, repo, await defaultBranch(repo))))
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}/commits/(.+)$`),
    run: withRepo(async (repo, match) => {
      const sha = await headOf(repo, decodeURIComponent(match[3]));

      return sha ? Response.json({ sha }) : Response.json({ message: 'No commit found' }, { status: 422 });
    })
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}/branches$`),
    run: withRepo(async (repo) => {
      const names = (await textOf(repo.gitDir, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])).split('\n').filter(Boolean);

      return Response.json(names.map((name) => ({ name })));
    })
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}/tarball/(.+)$`),
    run: withRepo(async (_repo, match) => new Response(null, { status: FOUND, headers: { location: `https://codeload.github.com/${match[1]}/${match[2]}/legacy.tar.gz/${match[3]}` } }))
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}/git/commits/([0-9a-f]+)$`),
    run: withRepo(async (repo, match) => {
      const tree = await textOf(repo.gitDir, ['rev-parse', `${match[3]}^{tree}`]);

      return Response.json({ sha: match[3], tree: { sha: tree } });
    })
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}/git/trees/([0-9a-f]+)$`),
    run: withRepo(async (repo, match) => Response.json({ sha: match[3], truncated: false, tree: (await treeEntries(repo, match[3])).map((entry) => ({ ...entry, type: 'blob', mode: '100644' })) }))
  },
  {
    method: 'POST',
    pattern: new RegExp(`^${REPO_PATH}/git/blobs$`),
    run: withRepo(async (repo, _match, call) => {
      const { content, encoding } = jsonBody(call);
      const sha = await textOf(repo.gitDir, ['hash-object', '-w', '--stdin'], Buffer.from(content, encoding === 'base64' ? 'base64' : 'utf8'));

      return Response.json({ sha }, { status: CREATED });
    })
  },
  {
    method: 'POST',
    pattern: new RegExp(`^${REPO_PATH}/git/trees$`),
    run: withRepo(async (repo, _match, call) => {
      const { base_tree, tree } = jsonBody(call);
      const sha = await newTree(repo, base_tree ?? null, tree);

      return Response.json({ sha }, { status: CREATED });
    })
  },
  {
    method: 'POST',
    pattern: new RegExp(`^${REPO_PATH}/git/commits$`),
    run: withRepo(async (repo, _match, call) => {
      const { message, tree, parents } = jsonBody(call);
      const env = { GIT_AUTHOR_NAME: 'Journey', GIT_AUTHOR_EMAIL: 'journey@journey.test', GIT_COMMITTER_NAME: 'Journey', GIT_COMMITTER_EMAIL: 'journey@journey.test' };
      const sha = await textOf(repo.gitDir, ['commit-tree', tree, ...(parents as string[]).flatMap((parent) => ['-p', parent]), '-m', message], undefined, env);

      return Response.json({ sha }, { status: CREATED });
    })
  },
  {
    method: 'POST',
    pattern: new RegExp(`^${REPO_PATH}/git/refs$`),
    run: withRepo(async (repo, _match, call) => {
      const { ref, sha } = jsonBody(call);
      if (await headOf(repo, ref)) {
        return Response.json({ message: 'Reference already exists' }, { status: 422 });
      }
      await git(repo.gitDir, ['update-ref', ref, sha]);

      return Response.json({ ref, object: { sha } }, { status: CREATED });
    })
  },
  {
    method: 'PATCH',
    pattern: new RegExp(`^${REPO_PATH}/git/(refs/.+)$`),
    run: withRepo(async (repo, match, call) => {
      const { sha } = jsonBody(call);
      await git(repo.gitDir, ['update-ref', match[3], sha]);

      return Response.json({ ref: match[3], object: { sha } });
    })
  },
  {
    method: 'DELETE',
    pattern: new RegExp(`^${REPO_PATH}/git/(refs/.+)$`),
    run: withRepo(async (repo, match) => {
      await git(repo.gitDir, ['update-ref', '-d', match[3]]);

      return new Response(null, { status: 204 });
    })
  },
  {
    method: 'GET',
    pattern: new RegExp(`^${REPO_PATH}/pulls$`),
    run: async () => Response.json([])
  }
];

export function githubWorld(world: GithubWorld): Handler {
  return async (call) => {
    const path = call.path.split('?')[0];
    world.calls.push(`${call.method} ${path}`);
    const route = ROUTES.find((one) => one.method === call.method && one.pattern.test(path));
    const response = route ? await route.run(path.match(route.pattern)!, call, world) : notFound();
    const key = `${call.method} ${path}`;

    return world.broken.has(key) ? Response.json({ message: 'journey injected failure' }, { status: 502 }) : response;
  };
}

const TOKEN_LIFETIME_S = 28_800;
const REFRESH_LIFETIME_S = 15_000_000;

export const githubWebWorld = (): Handler => async () =>
  Response.json({ access_token: 'ghu_journey', expires_in: TOKEN_LIFETIME_S, refresh_token: 'ghr_journey', refresh_token_expires_in: REFRESH_LIFETIME_S });

export function codeloadWorld(world: GithubWorld): Handler {
  return async (call) => {
    const match = call.path.split('?')[0].match(/^\/([^/]+)\/([^/]+)\/legacy\.tar\.gz\/(.+)$/);
    const repo = match ? ofRepo(world, match[1], match[2]) : undefined;
    if (!match || !repo) {
      return notFound();
    }

    world.calls.push(`CODELOAD ${match[1]}/${match[2]} ${match[3]}`);
    if (world.archive === ArchiveMode.Fail) {
      return Response.json({ message: 'journey injected failure' }, { status: BAD_GATEWAY });
    }
    const sha = (await headOf(repo, match[3])) ?? match[3];
    const prefix = `${match[1]}-${match[2]}-${sha.slice(0, 7)}/`;
    const archive = await git(repo.gitDir, ['archive', '--format=tar.gz', `--prefix=${prefix}`, sha]);

    return new Response(new Uint8Array(archive), { status: 200, headers: { 'content-type': 'application/gzip', 'content-length': String(archive.length) } });
  };
}

const COMMITTER = { GIT_AUTHOR_NAME: 'Journey', GIT_AUTHOR_EMAIL: 'journey@journey.test', GIT_COMMITTER_NAME: 'Journey', GIT_COMMITTER_EMAIL: 'journey@journey.test' };
const FILE_MODE = '100644';

export async function pushCommit(repo: Repo, branch: string, files: Record<string, string>, message: string): Promise<string> {
  const parent = (await headOf(repo, branch)) ?? '';
  const baseTree = await textOf(repo.gitDir, ['rev-parse', `${parent}^{tree}`]);
  const entries = await Promise.all(Object.entries(files).map(async ([path, content]) => ({ path, mode: FILE_MODE, sha: await textOf(repo.gitDir, ['hash-object', '-w', '--stdin'], Buffer.from(content, 'utf8')) })));
  const tree = await newTree(repo, baseTree, entries);
  const sha = await textOf(repo.gitDir, ['commit-tree', tree, '-p', parent, '-m', message], undefined, COMMITTER);
  await git(repo.gitDir, ['update-ref', `refs/heads/${branch}`, sha]);

  return sha;
}

export const sourceOf = (repo: Repo, ref: string, path: string): Promise<string> => textOf(repo.gitDir, ['show', `${ref}:${path}`]);
