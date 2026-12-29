import { execFileSync } from 'node:child_process';
import { FAKE_TOKEN } from './fake-github';
import { gitGithub } from '$lib/server/cloud-sandbox/testing/git-github';

const INSTALLATION = 77;
const REPO = 'acme/shop';
const TREE = '040000';

type Handler = (match: RegExpMatchArray, body: any, url: URL) => unknown;

class Refused extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export function writableGithub(files: Record<string, string | Buffer>, isPrivate = true) {
  const hub = gitGithub();
  hub.push(files);
  const asked: string[] = [];
  const git = (...args: string[]) => execFileSync('git', args, { cwd: hub.dir, maxBuffer: 50_000_000, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const reaches = (from: string, to: string): boolean => {
    try {
      git('merge-base', '--is-ancestor', from, to);

      return true;
    } catch {
      return false;
    }
  };
  const treeOf = (sha: string, recursive: boolean) =>
    git('ls-tree', '-l', ...(recursive ? ['-r', '-t'] : []), sha)
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [meta, path] = line.split('\t');
        const [mode, type, one, size] = meta.split(/\s+/);

        return { path, mode: mode.padStart(TREE.length, '0'), type, sha: one, ...(type === 'blob' && { size: Number(size) }) };
      });
  const at = (path: string) => new RegExp(`^/repos/${REPO}${path}$`);

  const ROUTES: [string, RegExp, Handler][] = [
    ['GET', at('/installation'), () => ({ id: INSTALLATION })],
    ['POST', new RegExp(`^/app/installations/${INSTALLATION}/access_tokens$`), () => ({ token: FAKE_TOKEN })],
    ['GET', at(''), () => ({ private: isPrivate, default_branch: 'main' })],
    ['GET', at('/commits/.+'), () => ({ sha: hub.head(), commit: { tree: { sha: git('rev-parse', 'main^{tree}') } } })],
    ['GET', at('/git/trees/(\\w+)'), ([, sha], _body, url) => ({ tree: treeOf(sha, url.searchParams.has('recursive')), truncated: false })],
    ['GET', at('/git/blobs/(\\w+)'), async ([, sha]) => ({ content: await hub.readBlob(REPO, sha), encoding: 'base64' })],
    ['GET', at('/git/commits/(\\w+)'), async ([, sha]) => ({ tree: { sha: await hub.baseTree(REPO, sha) }, committer: { date: new Date((await hub.commitInfo(REPO, sha)).atMs).toISOString() }, parents: [] })],
    ['GET', at('/git/matching-refs/(.+)'), async ([, prefix]) => (await hub.matchingRefs(REPO, `refs/${prefix}`)).map(({ ref, sha }) => ({ ref, object: { sha } }))],
    ['POST', at('/git/blobs'), async (_match, body) => ({ sha: await hub.blob(REPO, body.content) })],
    ['POST', at('/git/trees'), async (_match, body) => ({ sha: await hub.tree(REPO, body.base_tree, body.tree) })],
    ['POST', at('/git/commits'), async (_match, body) => ({ sha: await hub.commit(REPO, { message: body.message, tree: body.tree, parent: body.parents[0] }) })],
    ['POST', at('/git/refs'), async (_match, { ref, sha }) => hub.moveRef(REPO, ref, sha)],
    [
      'PATCH',
      at('/git/(refs/.+)'),
      async ([, ref], { sha, force }) => {
        if (!force && !reaches(git('rev-parse', ref), sha)) {
          throw new Refused(422, 'Update is not a fast forward');
        }
        await hub.moveRef(REPO, ref, sha);
      }
    ]
  ];

  const send = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    asked.push(`${method} ${url.pathname}`);
    const route = ROUTES.find(([verb, pattern]) => verb === method && pattern.test(url.pathname));
    if (!route) {
      return Response.json({}, { status: 404 });
    }

    try {
      return Response.json((await route[2](url.pathname.match(route[1])!, init.body ? JSON.parse(String(init.body)) : null, url)) ?? {});
    } catch (error) {
      return Response.json({ message: (error as Error).message }, { status: error instanceof Refused ? error.status : 500 });
    }
  }) as typeof fetch;

  return { hub, send, asked };
}
