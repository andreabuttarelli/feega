import { cp, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Framework } from '@feega/figma-components/import-plan';
import { Styling } from '@feega/figma-components/emit-style';
import { Routing } from '@feega/figma-components/page-files';
import { RootPage, type ProjectView } from '../figma-components';
import { designImport, type DesignDeps } from '../design-data/host';
import { DesignKind } from '../design-data/types';
import { startBridge, type Bridge } from './server';

const FIXTURE = join(__dirname, '../design-data/fixtures/studio.pen');
const PEN_FILE = 'design/studio.pen';
const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;

const emptyProject: ProjectView = {
  tokens: [],
  existing: [],
  framework: Framework.Svelte,
  styling: Styling.ScopedCss,
  directory: 'src/lib/components/figma',
  publicDir: 'static',
  pages: { routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [], boards: [], root: RootPage.Yours }
};

let open: Bridge | null = null;
let root: string | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
  if (root) {
    await rm(root, { recursive: true, force: true });
    root = null;
  }
});

const depsFor = (dir: string): DesignDeps => ({
  root: () => dir,
  kept: join(dir, '.kept'),
  figma: () => undefined,
  penpot: async () => ({}),
  project: async () => emptyProject,
  stored: async () => ({}),
  scan: async () => [],
  download: async () => ({ ok: false, reason: 'offline' }),
  read: async () => null,
  confirm: async () => true,
  plan: async () => [],
  write: async () => ({ ok: true, count: 0, skipped: [] })
});

async function startDesignBridge(): Promise<Bridge> {
  root = await mkdtemp(join(tmpdir(), 'feega-design-bridge-'));
  await mkdir(join(root, 'design'));
  await cp(FIXTURE, join(root, PEN_FILE));
  const { run } = designImport(depsFor(root));
  open = await startBridge({
    selection: () => null,
    changes: () => [],
    screenshot: async () => null,
    context: async () => null,
    designs: { run }
  });

  return open;
}

describe('design bridge routes', () => {
  it('returns the pencil fixture outline over HTTP', async () => {
    const bridge = await startDesignBridge();

    const reply = await fetch(`http://${bridge.host}:${bridge.port}/designs?op=outline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${bridge.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ source: DesignKind.Pencil, file: PEN_FILE })
    });
    const body = (await reply.json()) as { items: { name: string }[] };

    expect(reply.status).toBe(HTTP_OK);
    expect(body.items.map((item) => item.name)).toEqual(['Pricing', 'Quote card', 'Logo mark']);
  });

  it('rejects outline requests without the bearer token', async () => {
    const bridge = await startDesignBridge();

    const reply = await fetch(`http://${bridge.host}:${bridge.port}/designs?op=outline`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: DesignKind.Pencil, file: PEN_FILE })
    });

    expect(reply.status).toBe(HTTP_UNAUTHORIZED);
  });
});
