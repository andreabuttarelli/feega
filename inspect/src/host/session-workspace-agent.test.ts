import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToHost, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { memorySupportStore } from './support';
import { SIBLING_FILES, fixture } from './workspace-fixtures';
import { AcpId } from './ai/acp-agents';
import { AgentEventKind, type AgentDeps, type AgentSession, type OpenAgent } from './ai/agent-session';
import type { AgentEnv } from './agents';
import { PROJECTS_VAR } from './ai/editor-mcp';

const dev = vi.hoisted(() => ({ upstreams: new Map<string, string>() }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async (_workspace: string, _launcher: string, _hooks: unknown, _command: string, _attach: unknown, app: string | null) => {
    const upstream = dev.upstreams.get(app ?? '')!;

    return { url: upstream, upstream, plan: { framework: 'sveltekit', appDir: app ?? '' }, launch: 'vite', attached: false, pid: null, command: 'vite', stop: () => undefined, exited: () => undefined };
  }
}));

const { inspectSession } = await import('./session');

const WAIT_MS = 5000;
const FILES = { ...SIBLING_FILES, '.feega/workspace.json': JSON.stringify({ hosts: { 'landing.example': 'landing' } }) };
const open: Server[] = [];
const sessions: ReturnType<typeof inspectSession>[] = [];

async function listening(): Promise<string> {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));

  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

beforeEach(async () => {
  for (const name of ['', 'app.example', 'landing']) {
    dev.upstreams.set(name, await listening());
  }
});

afterEach(async () => {
  await Promise.all(sessions.splice(0).map((session) => session.stop()));
  open.splice(0).forEach((server) => server.close());
});

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const put = (root: string, path: string, content: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};

async function started(files: Record<string, string>, stored: Record<string, unknown> = {}) {
  const sent: ViewMessage[] = [];
  const memory = new Map<string, unknown>(Object.entries(stored));
  const prompts: string[] = [];
  const launched: AgentDeps[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] };
  const session: AgentSession = { id: 's', resumed: false, images: false, working: false, seen: () => 0, send: async (prompt) => void prompts.push(prompt), cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined, stop: () => undefined };
  const opener: OpenAgent = async (_launch, deps) => (launched.push(deps), deps.emit({ kind: AgentEventKind.Done, reason: 'ready' }), session);
  const home = mkdtempSync(join(tmpdir(), 'feega-ws-agent-home-'));
  const platform = {
    version: '1',
    launcher: '/ext/launcher',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => memory.get(key),
    store: async (key: string, value: unknown) => void memory.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    chooseApp: async () => null,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    awakeHolder: { hold: () => () => undefined },
    support: memorySupportStore(),
    chatImagesDir: join(mkdtempSync(join(tmpdir(), 'feega-ws-agent-images-')), 'images'),
    ai: { env: () => env, open: opener, adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }) }, home }
  } as unknown as Platform;
  const folder = fixture(files);
  const running = inspectSession(platform, folder);
  sessions.push(running);
  await running.start();
  const send = async (m: HostMessage) => {
    await handle(m);
    await new Promise((r) => setTimeout(r, 30));
  };
  const ask = async (text: string) => {
    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text, context: null, images: [] });
    await eventually(() => prompts.length > 0);
  };

  return { folder, home, send, ask, prompts, launched, root: () => running.root() };
}

describe('an agent opened in a workspace', () => {
  it('is told the projects with their roots, dev server URLs, the current one and the hosts map', async () => {
    const t = await started(FILES);
    await t.ask('change the title');

    const prompt = t.prompts[0];
    expect(prompt).toContain('siblings');
    expect(prompt).toContain(`${join(t.folder, 'app.example')} · ${dev.upstreams.get('app.example')} · current`);
    expect(prompt).toContain(`${join(t.folder, 'landing')} · not running`);
    expect(prompt).toContain('landing.example → landing');
  });

  it('says the other project is current once the user moves to it', async () => {
    const t = await started(FILES);
    await t.send({ kind: ToHost.PickApp, app: 'landing' });
    await t.ask('change the title');

    expect(t.prompts[0]).toContain(`${join(t.folder, 'landing')} · ${dev.upstreams.get('landing')} · current`);
  });

  it('can read every other project of the workspace', async () => {
    const t = await started(FILES);
    await t.ask('hello');

    expect(t.launched[0].directories).toEqual([join(t.folder, 'landing')]);
  });

  it('gets the server of the editor with every project of the workspace', async () => {
    const t = await started(FILES);
    await t.ask('hello');

    const feega = t.launched[0].mcp.find((spec) => spec.name === 'feega');
    const projects = feega && 'env' in feega ? JSON.parse(feega.env[PROJECTS_VAR]) : [];
    expect(projects).toEqual([join(t.folder, 'app.example'), join(t.folder, 'landing')]);
  });

  it('is offered the skills of the other projects', async () => {
    const t = await started(FILES);
    put(join(t.folder, 'landing'), '.claude/skills/pricing-copy/SKILL.md', '---\nname: pricing-copy\ndescription: write pricing\n---\n');
    await t.ask('hello');

    expect(t.prompts[0]).toContain('pricing-copy');
  });

  it('gets the tool servers of the other projects', async () => {
    const t = await started(FILES);
    put(join(t.folder, 'landing'), '.mcp.json', JSON.stringify({ mcpServers: { cms: { command: 'cms' } } }));
    put(t.home, '.claude.json', JSON.stringify({ projects: { [join(t.folder, 'landing')]: { enabledMcpjsonServers: ['cms'] } } }));
    await t.ask('hello');

    expect(t.launched[0].mcp.map((spec) => spec.name)).toContain('cms');
  });
});

describe('an agent opened in a single project', () => {
  it('gets no workspace block', async () => {
    const t = await started({ 'package.json': JSON.stringify({ name: 'solo', scripts: { dev: 'x' }, dependencies: { next: '15' } }) });
    await t.ask('hello');

    expect(t.prompts[0]).not.toContain('Feega workspace');
    expect(t.launched[0].directories).toEqual([]);
  });
});
