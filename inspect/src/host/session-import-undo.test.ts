import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';
import { quiet } from './quiet';
import { AcpId } from './ai/acp-agents';
import { AgentEventKind } from './ai/agent-session';
import { openAcpAgent } from './ai/acp-session';
import { Into } from './design-data/apply';
import { DesignOp, type DesignRequest } from './design-data/host';
import { DesignKind } from './design-data/types';
import { ItemKind, type Item } from './ai/transcript';
import type { BridgeState } from './local-bridge/server';

const FAKE = fileURLToPath(new URL('./ai/fake-acp-agent.mjs', import.meta.url));
const PEN = fileURLToPath(new URL('./design-data/fixtures/studio.pen', import.meta.url));
const WAIT_MS = 5000;
const PRICING = 'src/routes/pricing/+page.svelte';
const ABOUT = 'src/routes/about/+page.svelte';
const OLD = '<h1>Old pricing</h1>\n';
const MINE = '<h1>Mine</h1>\n';
const FRAME = '.feega/boards/old/frame.svelte';

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

type Send = (message: HostMessage) => unknown;

async function imported(during: (dir: string, send: Send) => unknown = () => undefined) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-import-undo-'));
  const put = (path: string, text: string) => (mkdirSync(dirname(join(dir, path)), { recursive: true }), writeFileSync(join(dir, path), text));
  put('package.json', '{"devDependencies":{"svelte":"^5","@sveltejs/kit":"^2","vite":"^5"}}');
  put('src/routes/+page.svelte', '<h1>Home</h1>\n');
  put(PRICING, OLD);
  put(FRAME, '<p>before</p>\n');
  put('src/app.css', ':root {\n  --ink: #111111;\n  --muted: #555555;\n  --paper: #ffffff;\n  --color-brand: #d9480f;\n  --color-wash: #f4f4f4;\n  --spacing-3: 12px;\n  --spacing-6: 24px;\n  --text-lg: 18px;\n  --radius-md: 12px;\n}\n');
  mkdirSync(join(dir, 'design'));
  cpSync(PEN, join(dir, 'design/studio.pen'));

  const sent: ViewMessage[] = [];
  let handle: (message: HostMessage) => unknown = () => undefined;
  let bridge: BridgeState | null = null;
  const platform = {
    version: '1',
    launcher: '/ext/dist/launcher',
    send: (message: ViewMessage) => {
      sent.push(message);
      if (message.kind === ToView.DesignAsk) {
        void handle({ kind: ToHost.DesignAnswer, id: message.id, yes: true });
      }
    },
    receive: (h: (message: HostMessage) => unknown) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    confirm: async () => true,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    awakeHolder: { hold: () => () => undefined },
    localBridge: async (_root: string, state: BridgeState) => ((bridge = state), { touch: () => undefined, stop: async () => undefined }),
    ai: {
      env: () => ({ path: ['/bin'], home: '/home/none', exists: (path: string) => path === '/bin/opencode', appName: '', extensions: [] }),
      open: (_launch: unknown, deps: Parameters<typeof openAcpAgent>[1]) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps),
      home: mkdtempSync(join(tmpdir(), 'import-undo-home-'))
    }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  const send = (message: HostMessage) => handle(message);
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));

  await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
  void send({ kind: ToHost.AiSend, text: 'slow 1500', context: null, images: [] });
  await eventually(() => bridge !== null && events().some((e) => e.kind === AgentEventKind.Text));

  const out = await bridge!.designs!.run(DesignOp.Apply, {
    source: DesignKind.Pencil,
    file: 'design/studio.pen',
    items: [
      { id: 'pricing', into: Into.Update, route: '/pricing' },
      { id: 'quote-card', into: Into.Page, route: '/about' }
    ]
  } as DesignRequest);
  expect(out.error).toBeUndefined();
  await during(dir, send);

  await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
  await quiet(sent);

  const read = (path: string) => (existsSync(join(dir, path)) ? readFileSync(join(dir, path), 'utf8') : null);
  const undo = async () => (await send({ kind: ToHost.Undo }), await quiet(sent));
  const takeBack = () => {
    const items = sent.flatMap((m) => (m.kind === ToView.AiChat ? [m.items] : [])).at(-1) ?? [];
    const asked = items.findLast((item) => item.kind === ItemKind.User);
    return asked?.kind === ItemKind.User ? asked.takeBack : undefined;
  };

  return { dir, sent, session, send, read, undo, takeBack };
}

const untouched = (read: (path: string) => string | null) => expect([read(PRICING), read(ABOUT)]).toEqual([OLD, null]);

describe('an import inside a Feego turn', () => {
  it('is one undo step that restores and removes every file', async () => {
    const t = await imported();
    expect(t.read(PRICING)).not.toBe(OLD);
    expect(t.read(ABOUT)).not.toBeNull();

    await t.undo();

    untouched(t.read);
    await t.session.stop();
  });

  it('keeps a later direct write as its own step, then undoes whole', async () => {
    const t = await imported((dir) => writeFileSync(join(dir, PRICING), MINE));
    const about = t.read(ABOUT);

    await t.undo();
    expect(t.read(PRICING)).toContain('Simple pricing');
    expect(t.read(ABOUT)).toBe(about);

    await t.undo();
    untouched(t.read);
    await t.session.stop();
  });

  it('never overwrites a later edit made after the turn', async () => {
    const t = await imported();
    const about = t.read(ABOUT);
    writeFileSync(join(t.dir, PRICING), MINE);

    await t.undo();

    expect([t.read(PRICING), t.read(ABOUT)]).toEqual([MINE, about]);
    await t.session.stop();
  });
});

const turnUndo = async (t: Awaited<ReturnType<typeof imported>>) => {
  const chat = t.sent.flatMap((m) => (m.kind === ToView.AiChat && m.chat ? [m.chat] : [])).at(-1)!;
  await t.send({ kind: ToHost.TurnUndo, chat, id: t.takeBack()! });
  await quiet(t.sent);
};

describe('undo this turn after an import', () => {
  it('restores and removes every file, later direct writes included', async () => {
    const t = await imported((dir) => writeFileSync(join(dir, PRICING), MINE));

    await turnUndo(t);

    untouched(t.read);
    await t.session.stop();
  });

  it('leaves everything when one of the files was edited after the turn', async () => {
    const t = await imported();
    const about = t.read(ABOUT);
    writeFileSync(join(t.dir, PRICING), MINE);

    await turnUndo(t);

    expect([t.read(PRICING), t.read(ABOUT)]).toEqual([MINE, about]);
    await t.session.stop();
  });
});

describe('when the chat cannot undo the turn', () => {
  it('says so in plain words', async () => {
    const t = await imported(async (_dir, send) => (await send({ kind: ToHost.Undo }), await send({ kind: ToHost.Redo })));

    const notes = t.sent.flatMap((m) => (m.kind === ToView.AiChat ? [m.items] : [])).at(-1)!.flatMap((item) => (item.kind === ItemKind.Note ? [item.text] : []));

    expect(t.takeBack()).toBeFalsy();
    expect(notes).toContain('This turn cannot be undone from the chat. Use Undo: it takes the import back in one step.');
    await t.session.stop();
  });
});

describe('the design check after an import', () => {
  const asked = (t: Awaited<ReturnType<typeof imported>>) =>
    t.sent.flatMap((m) => (m.kind === ToView.AiChat ? [m.items] : [])).at(-1)!.flatMap((item) => (item.kind === ItemKind.User ? [item.text] : []));

  it('leaves what the import wrote in its own colours', async () => {
    const t = await imported();

    expect(asked(t).filter((text) => text.startsWith('Design check'))).toEqual([]);
    await t.undo();
    untouched(t.read);
    await t.session.stop();
  });

  it('still reads a file the agent edits after the import', async () => {
    const t = await imported((dir) => writeFileSync(join(dir, PRICING), readFileSync(join(dir, PRICING), 'utf8') + '<p style="color: #111111">Mine</p>\n'));

    await eventually(() => asked(t).some((text) => text.startsWith('Design check')));
    expect(asked(t).find((text) => text.startsWith('Design check'))).toContain('#111111');
    await t.session.stop();
  });
});

describe('an agent edit of a board frame', () => {
  it('is undone like any other edit', async () => {
    const t = await imported((dir) => writeFileSync(join(dir, FRAME), '<p>after it</p>\n'));

    await t.undo();

    expect(t.read(FRAME)).toBe('<p>before</p>\n');
    await t.session.stop();
  });
});
