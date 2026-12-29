import { createHash } from 'node:crypto';

export type Seeded = string | Buffer | { symlink: string };

type Node = { mode: string; type: 'blob' | 'tree'; sha: string; size?: number; path: string };

const INSTALLATION = 77;
export const FAKE_TOKEN = 'ghs_fake_installation_token';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const bytesOf = (seeded: Seeded): Buffer => (typeof seeded === 'string' ? Buffer.from(seeded) : Buffer.isBuffer(seeded) ? seeded : Buffer.from(seeded.symlink));

const modeOf = (seeded: Seeded): string => (typeof seeded === 'object' && !Buffer.isBuffer(seeded) ? '120000' : '100644');

export function fakeGithub(files: Record<string, Seeded>, { repo = 'acme/shop', installed = true } = {}) {
  const blobs = new Map<string, Buffer>();
  const trees = new Map<string, Node[]>();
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

  const flat = (sha: string, prefix = ''): Node[] => (trees.get(sha) ?? []).flatMap((node) => [{ ...node, path: `${prefix}${node.path}` }, ...(node.type === 'tree' ? flat(node.sha, `${prefix}${node.path}/`) : [])]);

  const ROUTES: [RegExp, (match: RegExpMatchArray, url: URL) => Response][] = [
    [new RegExp(`^/repos/${repo}/installation$`), () => (installed ? json(200, { id: INSTALLATION }) : json(404, {}))],
    [new RegExp(`^/app/installations/${INSTALLATION}/access_tokens$`), () => json(201, { token: FAKE_TOKEN })],
    [new RegExp(`^/repos/${repo}/commits/.+$`), () => json(200, { commit: { tree: { sha: root } } })],
    [new RegExp(`^/repos/${repo}/git/trees/(\\w+)$`), (match, url) => json(200, { tree: url.searchParams.has('recursive') ? flat(match[1]) : (trees.get(match[1]) ?? []), truncated: false })],
    [new RegExp(`^/repos/${repo}/git/blobs/(\\w+)$`), (match) => json(200, { content: blobs.get(match[1])?.toString('base64') ?? '', encoding: 'base64' })]
  ];

  const send = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    asked.push(url.pathname);
    const route = ROUTES.find(([pattern]) => pattern.test(url.pathname));

    return route ? route[1](url.pathname.match(route[0])!, url) : json(404, {});
  }) as typeof fetch;

  return { send, asked, installationId: INSTALLATION };
}
