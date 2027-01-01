import { createHash } from 'node:crypto';

export type Seeded = string | Buffer | { symlink: string };

type Node = { mode: string; type: 'blob' | 'tree'; sha: string; size?: number; path: string };

type FlatFile = { mode: string; sha: string; size: number };

const INSTALLATION = 77;
export const FAKE_TOKEN = 'ghs_fake_installation_token';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const bytesOf = (seeded: Seeded): Buffer => (typeof seeded === 'string' ? Buffer.from(seeded) : Buffer.isBuffer(seeded) ? seeded : Buffer.from(seeded.symlink));

const modeOf = (seeded: Seeded): string => (typeof seeded === 'object' && !Buffer.isBuffer(seeded) ? '120000' : '100644');

const blobShaOf = (bytes: Buffer): string => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

export function fakeGithub(files: Record<string, Seeded>, { repo = 'acme/shop', installed = true } = {}) {
  const blobs = new Map<string, Buffer>();
  const trees = new Map<string, Node[]>();
  const commits = new Map<string, string>();
  const refs = new Map<string, string>();
  const asked: string[] = [];

  function treeOf(prefix: string): string {
    const names = new Set(Object.keys(files).filter((path) => path.startsWith(prefix)).map((path) => path.slice(prefix.length).split('/')[0]));
    const nodes = [...names].map((name): Node => {
      const seeded = files[`${prefix}${name}`];
      if (seeded === undefined) {
        return { path: name, mode: '040000', type: 'tree', sha: treeOf(`${prefix}${name}/`) };
      }
      const bytes = bytesOf(seeded);
      const sha = createHash('sha1').update(`${prefix}${name}`).digest('hex');
      blobs.set(sha, bytes);

      return { path: name, mode: modeOf(seeded), type: 'blob', sha, size: bytes.length };
    });
    const sha = createHash('sha1').update(`tree:${prefix}`).digest('hex');
    trees.set(sha, nodes);

    return sha;
  }

  const root = treeOf('');
  const initialCommit = createHash('sha1').update('commit:main').digest('hex');
  commits.set(initialCommit, root);
  refs.set('refs/heads/main', initialCommit);

  const flat = (sha: string, prefix = ''): Node[] => (trees.get(sha) ?? []).flatMap((node) => [{ ...node, path: `${prefix}${node.path}` }, ...(node.type === 'tree' ? flat(node.sha, `${prefix}${node.path}/`) : [])]);

  const flatMapOf = (treeSha: string): Map<string, FlatFile> =>
    new Map(
      flat(treeSha)
        .filter((node) => node.type === 'blob')
        .map((node) => [node.path, { mode: node.mode, sha: node.sha, size: node.size ?? blobs.get(node.sha)?.length ?? 0 }])
    );

  function buildTree(entries: Map<string, FlatFile>): string {
    const make = (list: [string, FlatFile][]): string => {
      const nodes: Node[] = [];
      const dirs = new Map<string, [string, FlatFile][]>();
      for (const [path, entry] of list) {
        const [head, ...rest] = path.split('/');
        if (rest.length === 0) {
          nodes.push({ path: head, mode: entry.mode, type: 'blob', sha: entry.sha, size: entry.size });
          continue;
        }
        const childPath = rest.join('/');
        const held = dirs.get(head) ?? [];
        held.push([childPath, entry]);
        dirs.set(head, held);
      }
      for (const [name, sub] of dirs) {
        const child = make(sub);
        nodes.push({ path: name, mode: '040000', type: 'tree', sha: child });
      }
      nodes.sort((a, b) => a.path.localeCompare(b.path));
      const sha = createHash('sha1').update(`writetree:${JSON.stringify(nodes.map((node) => [node.path, node.mode, node.sha]))}`).digest('hex');
      trees.set(sha, nodes);

      return sha;
    };

    return make([...entries]);
  }

  const ROUTES: [RegExp, (match: RegExpMatchArray, url: URL) => Response][] = [
    [new RegExp(`^/repos/${repo}/installation$`), () => (installed ? json(200, { id: INSTALLATION }) : json(404, {}))],
    [new RegExp(`^/app/installations/${INSTALLATION}/access_tokens$`), () => json(201, { token: FAKE_TOKEN })],
    [
      new RegExp(`^/repos/${repo}/commits/(.+)$`),
      (match) => {
        const ref = match[1];
        const commit = refs.get(`refs/heads/${ref}`) ?? refs.get(ref) ?? (commits.has(ref) ? ref : initialCommit);
        const tree = commits.get(commit) ?? root;

        return json(200, { sha: commit, commit: { tree: { sha: tree } } });
      }
    ],
    [
      new RegExp(`^/repos/${repo}/git/trees/(\\w+)$`),
      (match, url) => {
        const sha = commits.get(match[1]) ?? match[1];

        return json(200, { tree: url.searchParams.has('recursive') ? flat(sha) : (trees.get(sha) ?? []), truncated: false });
      }
    ],
    [new RegExp(`^/repos/${repo}/git/blobs/(\\w+)$`), (match) => json(200, { content: blobs.get(match[1])?.toString('base64') ?? '', encoding: 'base64' })]
  ];

  const WRITES: [string, RegExp, (match: RegExpMatchArray, body: any) => unknown][] = [
    ['GET', new RegExp(`^/repos/${repo}$`), () => ({ private: true, default_branch: 'main' })],
    [
      'GET',
      new RegExp(`^/repos/${repo}/git/commits/(\\w+)$`),
      (match) => {
        const commit = commits.has(match[1]) ? match[1] : refs.get(`refs/heads/${match[1]}`) ?? refs.get(match[1]) ?? initialCommit;
        const tree = commits.get(commit) ?? root;

        return { sha: commit, tree: { sha: tree }, parents: [] };
      }
    ],
    [
      'GET',
      new RegExp(`^/repos/${repo}/git/matching-refs/(.+)$`),
      (match) => {
        const wanted = `refs/${decodeURIComponent(match[1])}`;

        return [...refs.entries()].filter(([ref]) => ref === wanted || ref.startsWith(wanted)).map(([ref, sha]) => ({ ref, object: { sha } }));
      }
    ],
    [
      'POST',
      new RegExp(`^/repos/${repo}/git/blobs$`),
      (_match, body) => {
        const bytes = Buffer.from(String(body.content ?? ''), body.encoding === 'base64' ? 'base64' : 'utf8');
        const sha = blobShaOf(bytes);
        blobs.set(sha, bytes);

        return { sha };
      }
    ],
    [
      'POST',
      new RegExp(`^/repos/${repo}/git/trees$`),
      (_match, body) => {
        const entries = flatMapOf(String(body.base_tree ?? root));
        for (const entry of body.tree ?? []) {
          const path = String(entry.path);
          if (entry.sha === null) {
            entries.delete(path);
            continue;
          }
          const sha = String(entry.sha);
          entries.set(path, { mode: String(entry.mode ?? '100644'), sha, size: blobs.get(sha)?.length ?? 0 });
        }

        return { sha: buildTree(entries) };
      }
    ],
    [
      'POST',
      new RegExp(`^/repos/${repo}/git/commits$`),
      (_match, body) => {
        const tree = String(body.tree ?? root);
        const sha = createHash('sha1').update(`commit:${tree}:${String(body.parents?.[0] ?? '')}:${commits.size}`).digest('hex');
        commits.set(sha, tree);

        return { sha };
      }
    ],
    [
      'POST',
      new RegExp(`^/repos/${repo}/git/refs$`),
      (_match, body) => {
        refs.set(String(body.ref), String(body.sha));

        return {};
      }
    ],
    [
      'PATCH',
      new RegExp(`^/repos/${repo}/git/refs/(.+)$`),
      (match, body) => {
        refs.set(`refs/${match[1]}`, String(body.sha));

        return {};
      }
    ]
  ];

  const send = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    asked.push(url.pathname);
    const method = (init.method ?? 'GET').toUpperCase();
    let body: any = null;
    if (typeof init.body === 'string' && init.body !== '') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = null;
      }
    }
    const write = WRITES.find(([verb, pattern]) => verb === method && pattern.test(url.pathname));
    if (write) {
      return json(200, write[2](url.pathname.match(write[1])!, body));
    }
    const route = ROUTES.find(([pattern]) => pattern.test(url.pathname));

    return route ? route[1](url.pathname.match(route[0])!, url) : json(404, {});
  }) as typeof fetch;

  return { send, asked, installationId: INSTALLATION };
}
