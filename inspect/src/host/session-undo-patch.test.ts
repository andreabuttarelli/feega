import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { LiveProp } from '@feega/live-edit/live-fields';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { memorySupportStore } from './support';
import { SIBLING_FILES, fixture } from './workspace-fixtures';

const dev = vi.hoisted(() => ({ upstreams: new Map<string, string>() }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDevNow: async (_workspace: string, _launcher: string, _hooks: unknown, _command: string, _attach: unknown, app: string | null) => {
    const upstream = dev.upstreams.get(app ?? '')!;

    return { url: upstream, upstream, plan: { framework: 'sveltekit', appDir: app ?? '' }, launch: 'vite', attached: false, pid: null, command: 'vite', stop: () => undefined, exited: () => undefined };
  }
}));

const { inspectSession } = await import('./session');

const CARD = { 'src/Card.tsx': "import styles from './Card.module.css';\n\nexport function Card() {\n  return <div className={styles.card}>card</div>;\n}\n", 'src/Card.module.css': '.card {\n  padding: 4px;\n}\n' };
const FILES = { ...SIBLING_FILES, ...Object.fromEntries(Object.entries(CARD).map(([path, text]) => [`app.example/${path}`, text])) };
const BLUE = { at: 'src/Card.tsx:4:10', prop: LiveProp.Color, value: 'blue', css: { color: 'blue' }, undoCss: { color: 'rgb(0, 0, 0)' }, route: '/', selector: '.card', viewport: 1280, breakpoint: ALL_SIZES };
const TEXT = { at: 'src/Card.tsx:4:10', prop: LiveProp.Text, value: 'hello', was: 'card', route: '/', selector: '.card', viewport: 1280 };

const open: Server[] = [];
const sessions: ReturnType<typeof inspectSession>[] = [];

async function listening(): Promise<string> {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));

  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

beforeEach(async () => {
  for (const name of ['app.example', 'landing']) {
    dev.upstreams.set(name, await listening());
  }
});

afterEach(async () => {
  await Promise.all(sessions.splice(0).map((session) => session.stop()));
  open.splice(0).forEach((server) => server.close());
});

type Seen = { message: ViewMessage; cssThen: string };

async function opened() {
  const seen: Seen[] = [];
  const folder = fixture(FILES);
  const cssNow = () => readFileSync(join(folder, 'app.example/src/Card.module.css'), 'utf8');
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void seen.push({ message: m, cssThen: cssNow() }),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    chooseApp: async () => null,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, folder);
  sessions.push(session);
  await session.start();
  const send = async (m: HostMessage) => {
    await handle(m);
    await new Promise((r) => setTimeout(r, 30));
  };
  const patches = () => seen.filter((s) => s.message.kind === ToView.Patch);

  return { send, seen, patches, cssNow };
}

describe('undo and redo paint before the file is written', () => {
  it('sends the previous style to the frame while the file still holds the edit', async () => {
    const t = await opened();
    await t.send({ kind: ToHost.Edit, ask: BLUE });

    await t.send({ kind: ToHost.Undo });

    expect(t.patches()).toHaveLength(1);
    expect(t.patches()[0].message).toMatchObject({ kind: ToView.Patch, at: 'src/Card.tsx:4:10', css: { color: 'rgb(0, 0, 0)' }, route: '/' });
    expect(t.patches()[0].cssThen).toContain('color: blue');
    expect(t.cssNow()).not.toContain('color: blue');
  });

  it('says nothing is wrong when there is nothing to undo or redo', async () => {
    const t = await opened();

    await t.send({ kind: ToHost.Undo });
    await t.send({ kind: ToHost.Redo });

    expect(t.seen.some((s) => s.message.kind === ToView.Edited && !s.message.ok)).toBe(false);
  });

  it('sends the edit again on redo, before the write', async () => {
    const t = await opened();
    await t.send({ kind: ToHost.Edit, ask: BLUE });
    await t.send({ kind: ToHost.Undo });

    await t.send({ kind: ToHost.Redo });

    expect(t.patches()).toHaveLength(2);
    expect(t.patches()[1].message).toMatchObject({ css: { color: 'blue' } });
    expect(t.patches()[1].cssThen).not.toContain('color: blue');
    expect(t.cssNow()).toContain('color: blue');
  });

  it('sends the text it had before an undone text edit', async () => {
    const t = await opened();
    await t.send({ kind: ToHost.Edit, ask: TEXT });

    await t.send({ kind: ToHost.Undo });

    expect(t.patches()[0].message).toMatchObject({ kind: ToView.Patch, text: 'card' });
  });

  it('still reports what was undone', async () => {
    const t = await opened();
    await t.send({ kind: ToHost.Edit, ask: BLUE });

    await t.send({ kind: ToHost.Undo });

    expect(t.seen.some((s) => s.message.kind === ToView.Undone && /^Undid: /.test(s.message.label))).toBe(true);
  });
});
