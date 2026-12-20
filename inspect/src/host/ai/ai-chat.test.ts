import { viewBlock } from './view-block';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AdapterState, AiState, MessageOrigin, ToView, type ChatRow, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, MAX_LIVE, type ChatRecord, type ChatRuns } from './ai-chat';
import { imageStore } from './image-store';
import { placeFiles } from './attachment-files';
import type { Adapters } from './adapters';
import { AgentEventKind, type Launch, type OpenAgent } from './agent-session';
import { openAcpAgent } from './acp-session';
import { ItemKind } from './transcript';
import { Policy } from './permission-policy';
import { basename } from 'node:path';
import type { Alert } from './agent-alert';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;
const IMAGE_CAP_BYTES = 200 * 1024 * 1024;
const PNG = { mimeType: 'image/png', data: 'iVBORw0K' };
const JPG = { mimeType: 'image/jpeg', data: '/9j/4AAQ' };
const userOf = (items: { kind: ItemKind }[]) => items.find((i) => i.kind === ItemKind.User) as { images?: { hash: string; mimeType: string }[] } | undefined;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const ADAPTER_LAUNCH = { command: '/node', args: ['/adapter/index.js'], env: { ELECTRON_RUN_AS_NODE: '1' } };

type Options = { flags?: string[]; confirmed?: boolean; saved?: ChatRecord[]; ready?: AcpId[]; failing?: string; imagesDir?: string; runs?: ChatRuns; idleMs?: number; note?: string | null; skills?: (agent: AcpId) => Promise<string | null>; projects?: string[] };

function setup({ flags = [], confirmed = true, saved = [], ready = [], failing, runs, idleMs = 60_000, note = null, skills, projects, imagesDir = join(mkdtempSync(join(tmpdir(), 'ai-chat-images-')), 'images') }: Options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ai-chat-'));
  writeFileSync(join(root, 'a.txt'), 'x');
  const sent: ViewMessage[] = [];
  const writes: string[] = [];
  const recorded: string[] = [];
  const opened: (string | null)[] = [];
  const created: [number, number][] = [];
  const configured: [string, string][] = [];
  let stored: ChatRecord[] = saved;
  let clock = 1000;
  let ids = 0;
  const raised: Alert[] = [];
  const cleared: string[] = [];
  const installs: AcpId[] = [];
  const launched: Launch[] = [];
  const mcpFor: AcpId[] = [];
  const present = new Set<AcpId>(ready);
  let reason = failing;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const adapters: Adapters = {
    ready: (id) => present.has(id),
    install: async (id) => {
      installs.push(id);
      if (reason) {
        throw new Error(reason);
      }
      await gate;
      present.add(id);
    },
    launch: () => ADAPTER_LAUNCH
  };
  const closedSessions: string[] = [];
  const open: OpenAgent = async (launch, deps) => {
    opened.push(deps.resume);
    launched.push(launch);
    const session = await openAcpAgent({ command: process.execPath, args: [FAKE, ...flags] }, deps);
    const close = session.close;
    return { ...session, close: () => (closedSessions.push(session.id), close()) };
  };
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode' || p === '/bin/grok' || p === '/bin/claude', appName: '', extensions: [] }),
    open,
    confirm: async () => confirmed,
    where: () => 'project: /work/app\ndev server: http://localhost:5173',
    view: () => viewShown,
    review: async () => note,
    adapters,
    post: (message) => void sent.push(message),
    write: async (path) => void writes.push(path),
    record: async (path) => void recorded.push(path),
    runs,
    policy: { get: () => Policy.Ask, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: (chats, live) => void created.push([chats, live]),
    configured: (category, value) => void configured.push([category, value]),
    alerts: { raise: async (alert) => void raised.push(alert), clear: (id) => void cleared.push(id) },
    images: imageStore({ dir: imagesDir, maxBytes: IMAGE_CAP_BYTES }),
    attachments: (dir, id, files) => placeFiles({ root: dir, chat: id, files }),
    mcp: (_chat, agent) => (mcpFor.push(agent), [{ name: 'feega', command: '/usr/bin/node', args: ['/ext/mcp.cjs'], env: { FEEGA_PROJECT: root } }]),
    agents: async () => [],
    skills,
    projects: projects ? () => [root, ...projects] : undefined,
    idleMs
  });
  const rows = (): ChatRow[] => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? [];
  const snapshot = () => sent.flatMap((m) => (m.kind === ToView.AiChat ? [m] : [])).at(-1);
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  return { mcpFor, chat, closedSessions, writes, recorded, raised, cleared, sent, rows, snapshot, events, opened, created, configured, installs, launched, finish: () => release(), recover: () => ((reason = undefined), release()), saved: () => stored, root, imagesDir, imageFiles: () => (existsSync(imagesDir) ? readdirSync(imagesDir) : []) };
}

const done = (t: ReturnType<typeof setup>, count: number) => eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Done).length >= count);

let viewShown: string | null = null;

describe('attachments', () => {
  it('hands the agent the paths of the attached files, named like @file mentions', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null, [], undefined, undefined, [{ name: 'brief.pdf', data: Buffer.from('%PDF').toString('base64') }, { name: 'a.txt', path: join(t.root, 'a.txt') }, { name: 'assets', path: tmpdir() }]);
    await done(t, 1);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toContain('@.feega/attachments/chat-1/brief.pdf');
    expect(reply).toContain('@a.txt');
    expect(reply).toContain(`@${tmpdir()} (folder, explore it with your tools)`);
    expect(readFileSync(join(t.root, '.feega/attachments/chat-1/brief.pdf'), 'utf8')).toBe('%PDF');
    t.chat.close();
  });

  it('shows the mentions in the transcript the user reads', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null, [], undefined, undefined, [{ name: 'a.txt', path: join(t.root, 'a.txt') }]);
    await done(t, 1);

    const user = t.saved()[0]?.items.find((i) => i.kind === ItemKind.User) as { text: string } | undefined;
    expect(user?.text).toBe('@a.txt\n\necho');
    t.chat.close();
  });
});

describe('switching the provider mid-chat', () => {
  it('keeps the chat, marks the switch and hands the new provider the earlier conversation', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('make the title shorter', null);
    await done(t, 1);
    const chatId = t.rows()[0]!.id;

    await t.chat.switchAgent(AcpId.Grok);
    await t.chat.send('echo', null);
    await done(t, 2);

    expect(t.rows()).toHaveLength(1);
    expect(t.rows()[0]).toMatchObject({ id: chatId, agent: AcpId.Grok });
    const items = t.snapshot()!.items;
    expect(items.some((i) => i.kind === ItemKind.User && i.text === 'make the title shorter')).toBe(true);
    expect(items.flatMap((i) => (i.kind === ItemKind.Note ? [i.text] : []))).toEqual(['Switched to Grok Build']);
    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toContain('make the title shorter');
    expect(t.launched.at(-1)?.command).toBe('grok');
    t.chat.close();
  });
});

describe('what a switched chat stores', () => {
  it('keeps the handoff and the selection out of the visible transcript', async () => {
    const t = setup();
    const selection = ['Feega selection', 'source: src/a.svelte:1:1', 'page: /'].join('\n');
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('hello', selection);
    await done(t, 1);

    await t.chat.switchAgent(AcpId.Grok);
    await t.chat.send('hello', selection);
    await done(t, 2);

    const stored = JSON.stringify(t.saved().length ? t.saved() : t.snapshot()!.items);
    const users = t.snapshot()!.items.flatMap((i) => (i.kind === ItemKind.User ? [i.text] : []));
    expect(users).toEqual(['hello', 'hello']);
    expect(stored).not.toContain('This chat continues');
    t.chat.close();
  });
});

describe('the context the agent receives', () => {
  it('lists the proposals waiting for review on every send', async () => {
    const t = setup({ note: "Proposals waiting for the user's review in Overview, not applied:\n- p1: Bigger hero (/)" });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toContain('waiting for the user');
    expect(reply).toContain('p1: Bigger hero');
    t.chat.close();
  });

  it('attaches the view on every send, even with nothing selected', async () => {
    const t = setup();
    viewShown = viewBlock({ mode: 'cms', collection: 'posts', entry: 'Launch day' });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toContain('Feega view');
    expect(reply).toContain('collection: posts');
    expect(reply).toContain('entry: Launch day');
    viewShown = null;
    t.chat.close();
  });

  it('carries the page, the focused component, the project and the dev server', async () => {
    const t = setup();
    const context = ['Feega page', 'page: /pricing', 'focused component: InstallCta (src/InstallCta.svelte:12:1)'].join('\n');

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', context);
    await done(t, 1);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toContain('focused component: InstallCta (src/InstallCta.svelte:12:1)');
    expect(reply).toContain('page: /pricing');
    expect(reply).toContain('project: /work/app');
    expect(reply).toContain('dev server: http://localhost:5173');
    t.chat.close();
  });

  it('prepends the role prompt once, on the first message of an agent chat', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode, { slug: 'copy-editor', prompt: 'You are Copy Editor: tightens words.', team: '' });
    await t.chat.send('echo', null);
    await done(t, 1);
    await t.chat.send('echo', null);
    await done(t, 2);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply.split('You are Copy Editor: tightens words.')).toHaveLength(2);
    expect(t.rows().find((row) => row.slug === 'copy-editor')).toBeDefined();
    t.chat.close();
  });

  it('sends the bare message when the user removed the context', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toBe('echo');
    t.chat.close();
  });
});

describe('what the agent can see', () => {
  const said = (t: ReturnType<typeof setup>) => t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');

  it('tells the agent about skills it does not load itself, on the first message only', async () => {
    const t = setup({ skills: async (agent) => `SKILLS FOR ${agent}` });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);
    await t.chat.send('echo', null);
    await done(t, 2);

    expect(said(t).split('SKILLS FOR opencode')).toHaveLength(2);
    t.chat.close();
  });

  it('asks for the tool servers of the provider the chat uses', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);

    expect(t.mcpFor).toEqual([AcpId.OpenCode]);
    t.chat.close();
  });

  it('adds the other projects of the workspace to the agent session', async () => {
    const t = setup({ projects: ['/work/landing'] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('dirs', null);
    await done(t, 1);

    expect(JSON.parse(said(t))).toEqual(['/work/landing']);
    t.chat.close();
  });

  it('starts the agent with the editor tools', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('mcp', null);
    await done(t, 1);

    expect(JSON.parse(said(t))).toMatchObject([{ name: 'feega', command: '/usr/bin/node' }]);
    t.chat.close();
  });

  it('sends the images with the message', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const t = setup({ flags: ['images', `log=${log}`] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('seen', null, [PNG, JPG]);
    await done(t, 1);

    const sent = JSON.parse(readFileSync(log, 'utf8').trim());
    expect(sent).toEqual([{ type: 'image', ...PNG }, { type: 'image', ...JPG }, { type: 'text', text: 'seen' }]);
    expect(said(t)).toBe('Received 2 images (png, jpg)');
    t.chat.close();
  });

  it('tells the panel whether the agent takes images', async () => {
    const takes = setup({ flags: ['images'] });
    const refuses = setup();

    await takes.chat.start(AcpId.OpenCode);
    await refuses.chat.start(AcpId.OpenCode);

    const imagesOf = (t: ReturnType<typeof setup>) => t.sent.flatMap((m) => (m.kind === ToView.AiState && m.state === AiState.Ready ? [m.images] : [])).at(-1);
    expect(imagesOf(takes)).toBe(true);
    expect(imagesOf(refuses)).toBe(false);
    takes.chat.close();
    refuses.chat.close();
  });

  it('saves the images as references, never as base64', async () => {
    const t = setup({ flags: ['images'] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('hello', null, [PNG, JPG]);
    await done(t, 1);

    const refs = userOf(t.saved()[0]!.items)!.images!;
    expect(refs.map((r) => r.mimeType)).toEqual(['image/png', 'image/jpeg']);
    expect(refs.every((r) => /^[0-9a-f]{64}$/.test(r.hash))).toBe(true);
    expect(JSON.stringify(t.saved())).not.toContain(PNG.data);
    expect(JSON.stringify(t.saved())).not.toContain(JPG.data);
    t.chat.close();
  });

  it('shows the thumbnails again after Feega is reopened', async () => {
    const first = setup({ flags: ['images'] });
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('hello', null, [PNG]);
    await done(first, 1);
    first.chat.close();

    const second = setup({ saved: first.saved(), imagesDir: first.imagesDir });
    second.chat.list();
    const [ref] = userOf(second.snapshot()!.items)!.images!;
    await second.chat.image(ref!);

    expect(second.sent.find((m) => m.kind === ToView.AiImageData)).toEqual({ kind: ToView.AiImageData, ...ref, data: PNG.data });
  });

  it('posts the data of new images so the thumbnails need no round trip', async () => {
    const t = setup({ flags: ['images'] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('hello', null, [PNG]);
    await done(t, 1);

    expect(t.sent.filter((m) => m.kind === ToView.AiImageData)).toMatchObject([{ mimeType: 'image/png', data: PNG.data }]);
    t.chat.close();
  });

  it('stores an image sent twice once', async () => {
    const t = setup({ flags: ['images'] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('one', null, [PNG]);
    await done(t, 1);
    await t.chat.send('two', null, [PNG, PNG]);
    await done(t, 2);

    expect(t.imageFiles()).toHaveLength(1);
    t.chat.close();
  });

  it('deletes the images no other chat uses when a chat is deleted', async () => {
    const t = setup({ flags: ['images'] });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('one', null, [PNG]);
    await done(t, 1);
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('two', null, [PNG, JPG]);
    await done(t, 2);
    expect(t.imageFiles()).toHaveLength(2);

    await t.chat.remove('chat-2');
    expect(t.imageFiles()).toHaveLength(1);

    await t.chat.remove('chat-1');
    expect(t.imageFiles()).toEqual([]);
    t.chat.close();
  });

  it('serves nothing for an image no chat references', async () => {
    const t = setup({ flags: ['images'] });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('one', null, [PNG]);
    await done(t, 1);

    await t.chat.image({ hash: 'f'.repeat(64), mimeType: 'image/png' });

    expect(t.sent.filter((m) => m.kind === ToView.AiImageData && m.hash === 'f'.repeat(64))).toEqual([]);
    t.chat.close();
  });
});

describe('the adapter in the chat', () => {
  it('installs a missing adapter on first open, showing Connecting, and asks nothing', async () => {
    const t = setup();

    const starting = t.chat.start(AcpId.Claude);
    await eventually(() => t.installs.length === 1);

    expect(t.sent.some((m) => m.kind === ToView.AiState && m.state === AiState.Starting)).toBe(true);
    expect(t.opened).toEqual([]);
    t.finish();
    await starting;
    expect(t.opened).toEqual([null]);
    expect(t.installs).toEqual([AcpId.Claude]);
    t.chat.close();
  });

  it('launches the installed adapter, not npx', async () => {
    const t = setup({ ready: [AcpId.Claude] });

    await t.chat.start(AcpId.Claude);

    expect(t.installs).toEqual([]);
    expect(t.launched).toEqual([ADAPTER_LAUNCH]);
    t.chat.close();
  });

  it('keeps the chat with the reason when the install fails, and connects on retry', async () => {
    const t = setup({ failing: 'Could not reach npm. Check your connection, then retry.' });

    await t.chat.start(AcpId.Claude);

    expect(t.opened).toEqual([]);
    expect(t.rows()).toMatchObject([{ id: 'chat-1', agent: AcpId.Claude }]);
    expect(t.snapshot()?.items).toEqual([{ kind: ItemKind.Error, text: 'Could not reach npm. Check your connection, then retry.' }]);

    t.recover();
    await t.chat.retry();

    expect(t.opened).toEqual([null]);
    expect(t.snapshot()?.state).toBe(AiState.Ready);
    expect(t.snapshot()?.items).toEqual([]);
    t.chat.close();
  });

  it('never installs for an agent that needs no adapter', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);

    expect(t.installs).toEqual([]);
    t.chat.close();
  });
});

describe('preparing the adapters for onboarding', () => {
  const rowsOf = (t: ReturnType<typeof setup>) => t.sent.flatMap((m) => (m.kind === ToView.Adapters ? [m.rows] : []));

  it('downloads the adapter of each installed agent and reports progress', async () => {
    const t = setup();

    const preparing = t.chat.prepare();
    await eventually(() => t.installs.length === 1);
    t.finish();
    await preparing;

    const states = rowsOf(t).map((rows) => rows.map((r) => [r.agent, r.state]));
    expect(states).toEqual([[[AcpId.Claude, AdapterState.Installing]], [[AcpId.Claude, AdapterState.Ready]]]);
    expect(rowsOf(t)[0][0].label).toBe('Claude Code');
  });

  it('reports the reason when the download fails', async () => {
    const t = setup({ failing: 'offline' });

    await t.chat.prepare();

    expect(rowsOf(t).at(-1)).toEqual([{ agent: AcpId.Claude, label: 'Claude Code', state: AdapterState.Failed, reason: 'offline' }]);
  });

  it('downloads nothing that is already there', async () => {
    const t = setup({ ready: [AcpId.Claude] });

    await t.chat.prepare();

    expect(t.installs).toEqual([]);
    expect(rowsOf(t).at(-1)).toMatchObject([{ agent: AcpId.Claude, state: AdapterState.Ready }]);
  });
});

describe('the AI chats', () => {
  it('lists a chat titled by its first prompt', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('hello', null);
    await done(t, 1);

    expect(t.rows()).toMatchObject([{ id: 'chat-1', agent: AcpId.OpenCode, title: 'hello', running: false }]);
    t.chat.close();
  });

  it('restores the transcript after Feega is reopened', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('hello', null);
    await done(first, 1);
    first.chat.close();

    const second = setup({ saved: first.saved() });
    second.chat.list();

    const snapshot = second.snapshot();
    expect(snapshot?.state).toBe(AiState.Ready);
    expect(snapshot?.items.map((i) => i.kind)).toEqual([ItemKind.User, ItemKind.Agent]);
    expect(second.rows()).toHaveLength(1);
  });

  it('restores the context usage after Feega is reopened', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('usage', null);
    await done(first, 1);
    first.chat.close();

    const second = setup({ saved: first.saved() });
    second.chat.list();

    expect(second.snapshot()?.usage).toEqual({ used: 53000, size: 200000 });
  });

  it('resumes the agent session when it can load one', async () => {
    const first = setup({ flags: ['load'] });
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('hello', null);
    await done(first, 1);
    first.chat.close();

    const second = setup({ flags: ['load'], saved: first.saved() });
    second.chat.list();
    await second.chat.send('again', null);
    await done(second, 1);

    expect(second.opened).toEqual(['fake-session']);
    expect(second.snapshot()?.items.some((i) => i.kind === ItemKind.Note)).toBeFalsy();
    second.chat.close();
  });

  it('replays the transcript when the agent cannot load the old session', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const first = setup({ flags: [`log=${log}`] });
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('hello', null);
    await done(first, 1);
    first.chat.close();

    const second = setup({ flags: [`log=${log}`], saved: first.saved() });
    second.chat.list();
    await second.chat.send('again', null);
    await done(second, 1);

    const prompts = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.stringify(JSON.parse(line)));
    expect(prompts.at(-1)).toContain('User: hello');
    expect(prompts.at(-1)).toContain('again');
    second.chat.close();
  });

  it('shows no notice when the transcript is replayed', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('hello', null);
    await done(first, 1);
    first.chat.close();

    const second = setup({ saved: first.saved() });
    second.chat.list();
    await second.chat.send('again', null);
    await done(second, 1);

    expect(second.snapshot()?.items.some((i) => i.kind === ItemKind.Note)).toBeFalsy();
    second.chat.close();
  });

  it('keeps a chat running while another one is opened', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    void t.chat.send('wait', null);
    await eventually(() => t.rows()[0]?.running === true);

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('hello', null);
    await done(t, 1);

    expect(t.rows().map((r) => r.running)).toEqual([false, true]);
    await t.chat.open('chat-1');
    expect(t.snapshot()?.state).toBe(AiState.Busy);
    await t.chat.cancel();
    await done(t, 2);
    t.chat.close();
  });

  it('tells a logged out agent how to sign in', async () => {
    const t = setup({ failing: 'Not authenticated. Please run /login' });

    await t.chat.start(AcpId.Claude);

    expect(t.snapshot()?.items).toEqual([{ kind: ItemKind.Error, text: 'Claude Code is not signed in. Run `claude`, then /login, then try again.' }]);
    t.chat.close();
  });

  it('tells how to install an agent that is missing', async () => {
    const t = setup({ failing: 'spawn claude ENOENT' });

    await t.chat.start(AcpId.Claude);

    expect(t.snapshot()?.items).toEqual([{ kind: ItemKind.Error, text: 'Claude Code is not installed. Install it with `npm i -g @anthropic-ai/claude-code`, then try again.' }]);
    t.chat.close();
  });

  it('refuses a chat beyond the running limit with a clear message', async () => {
    const t = setup();
    for (let i = 0; i < MAX_LIVE; i++) {
      await t.chat.start(AcpId.OpenCode);
      void t.chat.send('wait', null);
      await eventually(() => t.rows().filter((r) => r.running).length === i + 1);
    }

    await t.chat.start(AcpId.OpenCode);

    const failed = t.events().filter((e) => e.kind === AgentEventKind.Failed).at(-1);
    expect(failed && failed.kind === AgentEventKind.Failed && failed.reason).toBe(`${MAX_LIVE} chats are already working. Stop one or wait for it to finish.`);
    expect(t.rows()).toHaveLength(MAX_LIVE);
    t.chat.close();
  });

  it('renames a chat', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    t.chat.rename('chat-1', 'Hero spacing');

    expect(t.rows()[0].title).toBe('Hero spacing');
    expect(t.saved()[0].title).toBe('Hero spacing');
    t.chat.close();
  });

  it('deletes a chat only after the user confirms', async () => {
    const no = setup({ confirmed: false });
    await no.chat.start(AcpId.OpenCode);
    await no.chat.remove('chat-1');
    expect(no.rows()).toHaveLength(1);
    no.chat.close();

    const yes = setup();
    await yes.chat.start(AcpId.OpenCode);
    await yes.chat.remove('chat-1');
    expect(yes.rows()).toHaveLength(0);
    expect(yes.saved()).toEqual([]);
    expect(yes.snapshot()?.chat).toBeNull();
  });

  it('counts chats and live sessions without their text', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    await t.chat.start(AcpId.OpenCode);

    expect(t.created).toEqual([[1, 1], [2, 2]]);
    t.chat.close();
  });

  const currents = (t: ReturnType<typeof setup>) => t.events().flatMap((e) => (e.kind === AgentEventKind.Config ? [e.options] : [])).at(-1)?.map((o) => o.current);

  it('shows the model and effort of the agent in the chat', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);

    expect(currents(t)).toEqual(['sonnet', 'medium']);
    t.chat.close();
  });

  it('moves to another model and asks again when the account cannot use the chosen one', async () => {
    const t = setup({ flags: ['reject=sonnet'] });
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('hello', null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Text && e.text === 'lo'));

    expect(currents(t)?.[0]).toBe('haiku');
    expect(t.saved()[0].chosen).toEqual({ model: 'haiku' });
    t.chat.close();
  });

  it('keeps the choice in the chat and reports only its category and value', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.setConfig('model', 'haiku');

    expect(t.saved()[0].chosen).toEqual({ model: 'haiku' });
    expect(t.configured).toEqual([['model', 'haiku']]);
    t.chat.close();
  });

  it('restores the choice when the chat is reopened', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    await first.chat.setConfig('effort', 'high');
    first.chat.close();

    const second = setup({ saved: first.saved() });
    second.chat.list();
    await second.chat.send('hello', null);
    await done(second, 1);

    expect(currents(second)).toEqual(['sonnet', 'high']);
    second.chat.close();
  });

  it('starts a new chat with the values last used with that agent', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.setConfig('model', 'haiku');

    await t.chat.start(AcpId.OpenCode);

    expect(currents(t)).toEqual(['haiku', 'medium']);
    t.chat.close();
  });

  it('does not carry the values of one agent into another', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.setConfig('model', 'haiku');

    await t.chat.start(AcpId.Grok);

    expect(currents(t)).toEqual(['sonnet', 'medium']);
    t.chat.close();
  });
});

describe('alerts for the user who is away', () => {
  it('raises one when a turn finishes, naming the agent and the project', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('hello', null);
    await done(t, 1);

    expect(t.raised).toEqual([{ kind: 'finished', chat: 'chat-1', text: `OpenCode finished in ${basename(t.root)}` }]);
    t.chat.close();
  });

  it('raises one when an agent asks for permission and clears it once answered', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    void t.chat.send(`write ${t.root}/a.txt`, null);
    await eventually(() => t.raised.length === 1);
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission)!;
    expect(t.raised[0]).toEqual({ kind: 'permission', chat: 'chat-1', text: 'OpenCode needs permission to edit a file' });

    t.chat.answer(ask.kind === AgentEventKind.Permission ? ask.id : '', null);

    expect(t.cleared).toEqual(['chat-1']);
    await done(t, 1);
    t.chat.close();
  });
});

describe('several chats at once', () => {
  const textOf = (t: ReturnType<typeof setup>, chat: string) => t.sent.flatMap((m) => (m.kind === ToView.AiEvent && m.chat === chat && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');

  it('streams each chat into its own id without crosstalk', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    const first = t.snapshot()!.chat!;
    await t.chat.start(AcpId.OpenCode);
    const second = t.snapshot()!.chat!;
    await Promise.all([t.chat.send('echo alpha', null, [], first), t.chat.send('echo beta', null, [], second)]);
    await done(t, 2);

    expect(textOf(t, first)).toContain('alpha');
    expect(textOf(t, first)).not.toContain('beta');
    expect(textOf(t, second)).toContain('beta');
    expect(textOf(t, second)).not.toContain('alpha');
    t.chat.close();
  });

  it('frees the session of a chat when its column closes, and reconnects on the next send', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    const id = t.snapshot()!.chat!;
    await t.chat.send('echo one', null, [], id);
    await done(t, 1);
    const sessions = t.opened.length;
    t.chat.release(id);
    await t.chat.send('echo two', null, [], id);
    await done(t, 2);

    expect(t.opened.length).toBe(sessions + 1);
    t.chat.close();
  });
});

describe('a run chat in its own worktree', () => {
  function runSetup(flags: string[] = [], { projects, extra }: { projects?: string[]; extra?: string } = {}) {
    const worktree = mkdtempSync(join(tmpdir(), 'ai-chat-worktree-'));
    mkdirSync(join(worktree, 'src'));
    writeFileSync(join(worktree, 'src/Page.svelte'), 'in worktree\n');
    const log: string[] = [];
    const endings: { chat: string; summary: string; plan: string[] }[] = [];
    let attached: [string, string] | null = null;
    const runs: ChatRuns = {
      begin: async (agent, prompt) => (log.push(`begin ${agent}: ${prompt}`), { id: 'run-1', dir: worktree }),
      attach: (run, chat) => void (attached = [run, chat]),
      dirOf: (chat) => (attached?.[1] === chat ? worktree : null),
      dirsOf: (chat) => (attached?.[1] === chat ? [worktree, ...(extra ? [extra] : [])] : []),
      began: (chat) => void log.push(`began ${chat}`),
      ended: async (chat, ending) => void endings.push({ chat, ...ending }),
      reject: async (run) => void log.push(`reject ${run}`)
    };
    const t = setup({ flags, runs, projects });
    writeFileSync(join(t.root, 'src.txt'), 'in project');

    return { ...t, worktree, log, endings, runs };
  }

  it('starts the chat inside the worktree, so an agent that writes to disk never touches the project', async () => {
    const t = runSetup();

    expect(await t.chat.sendRun(AcpId.OpenCode, 'disk src/Page.svelte', null)).toBe(true);
    await done(t, 1);

    expect(readFileSync(join(t.worktree, 'src/Page.svelte'), 'utf8')).toBe('written by the agent\n');
    expect(existsSync(join(t.root, 'src/Page.svelte'))).toBe(false);
    expect(t.recorded).toEqual([]);
    expect(t.log[0]).toBe('begin OpenCode: disk src/Page.svelte');
  });

  it('serves the file reads and writes of the agent from the worktree and never from the project', async () => {
    const t = runSetup();
    writeFileSync(join(t.root, 'a.txt'), 'project copy');
    writeFileSync(join(t.worktree, 'a.txt'), 'worktree copy');

    await t.chat.sendRun(AcpId.OpenCode, 'read a.txt', null);
    await done(t, 1);

    expect(t.events().some((e) => e.kind === AgentEventKind.Text && e.text === 'worktree copy')).toBe(true);
  });

  it('reads files of the other projects of the workspace at their roots', async () => {
    const other = mkdtempSync(join(tmpdir(), 'ai-chat-other-'));
    writeFileSync(join(other, 'api.ts'), 'export const route = 1;');
    const t = runSetup([], { projects: [other] });

    await t.chat.sendRun(AcpId.OpenCode, `read ${join(other, 'api.ts')}`, null);
    await done(t, 1);

    expect(t.events().some((e) => e.kind === AgentEventKind.Text && e.text === 'export const route = 1;')).toBe(true);
  });

  it('refuses a read outside the project, its worktrees and the other projects', async () => {
    const stray = mkdtempSync(join(tmpdir(), 'ai-chat-stray-'));
    writeFileSync(join(stray, 'secret.txt'), 'nope');
    const t = runSetup([], { projects: [] });

    await t.chat.sendRun(AcpId.OpenCode, `read ${join(stray, 'secret.txt')}`, null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Failed || e.kind === AgentEventKind.Done));

    expect(t.events().some((e) => e.kind === AgentEventKind.Text && e.text === 'nope')).toBe(false);
  });

  it('writes into the extra worktree a run opened in another repo', async () => {
    const extra = mkdtempSync(join(tmpdir(), 'ai-chat-extra-'));
    const t = runSetup([], { extra });

    void t.chat.sendRun(AcpId.OpenCode, `write ${join(extra, 'api.ts')}`, null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Permission));
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission)!;
    await t.chat.answer(ask.kind === AgentEventKind.Permission ? ask.id : '', 'allow');
    await done(t, 1);

    expect(readFileSync(join(extra, 'api.ts'), 'utf8')).toBe('written by the agent\n');
    expect(t.writes).toEqual([]);
  });

  it('writes an ACP file write into the worktree, without the project history', async () => {
    const t = runSetup();

    void t.chat.sendRun(AcpId.OpenCode, 'write src/Page.svelte', null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Permission));
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission)!;
    await t.chat.answer(ask.kind === AgentEventKind.Permission ? ask.id : '', 'allow');
    await done(t, 1);

    expect(readFileSync(join(t.worktree, 'src/Page.svelte'), 'utf8')).toBe('written by the agent\n');
    expect(t.writes).toEqual([]);
    expect(existsSync(join(t.root, 'src/Page.svelte'))).toBe(false);
  });

  it('tells the registry when a turn begins and, with the reply as summary, when it ends', async () => {
    const t = runSetup();

    await t.chat.sendRun(AcpId.OpenCode, 'hello', null);
    await done(t, 1);
    await eventually(() => t.endings.length === 1);

    expect(t.endings[0]).toMatchObject({ summary: 'Hello', plan: [] });
    expect(t.log).toContain(`began ${t.endings[0].chat}`);

    await t.chat.send('again', null, [], t.endings[0].chat);
    await eventually(() => t.endings.length === 2);

    expect(t.log.filter((l) => l.startsWith('began'))).toHaveLength(2);
  });

  it('moves a run to another model when the account cannot use the chosen one, and ends it once', async () => {
    const t = runSetup(['reject=sonnet']);

    await t.chat.sendRun(AcpId.OpenCode, 'hello', null);
    await eventually(() => t.endings.length >= 1);
    await new Promise((wake) => setTimeout(wake, 200));

    expect(t.endings).toHaveLength(1);
    expect(t.endings[0].summary).toBe('Hello');
  });

  it('carries the plan of the agent to the review', async () => {
    const t = runSetup();

    await t.chat.sendRun(AcpId.OpenCode, 'plan', null);
    await done(t, 1);
    await eventually(() => t.endings.length === 1);

    expect(t.endings[0].plan).toEqual(['step one']);
  });

  it('reports nothing started when there is no git to isolate in, so the caller can fall back', async () => {
    const t = setup({ runs: { begin: async () => null, attach: () => undefined, dirOf: () => null, began: () => undefined, ended: async () => undefined, reject: async () => undefined } });

    expect(await t.chat.sendRun(AcpId.OpenCode, 'hello', null)).toBe(false);
    expect(t.rows()).toEqual([]);
  });

  it('drops the run when the agent cannot start', async () => {
    const t = runSetup();
    const missing = AcpId.Codex;

    expect(await t.chat.sendRun(missing, 'hello', null)).toBe(true);
    await eventually(() => t.log.includes('reject run-1'));

    expect(t.rows()).toEqual([]);
  });
});

describe('connecting in the background', () => {
  it('queues a message sent while the agent connects and delivers it once ready', async () => {
    const t = setup();
    const starting = t.chat.start(AcpId.Claude);
    await eventually(() => t.installs.length === 1);

    const sending = t.chat.send('echo queued hello', null);
    t.finish();
    await starting;
    await sending;
    await done(t, 1);

    expect(t.opened).toHaveLength(1);
    expect(t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toContain('queued hello');
    t.chat.close();
  });

  it('connects the open chat when the panel lists chats, so the first send finds it ready', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    first.chat.close();

    const t = setup({ saved: first.saved() });
    t.chat.list();
    await eventually(() => t.opened.length === 1);
    await eventually(() => t.sent.some((m) => m.kind === ToView.AiState && m.state === AiState.Ready));

    await t.chat.send('echo warm', null);
    await done(t, 1);

    expect(t.opened).toHaveLength(1);
    t.chat.close();
  });

  it('does not connect on list when the agent is not installed', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    first.chat.close();
    const records = first.saved().map((r) => ({ ...r, agent: AcpId.Goose }));

    const t = setup({ saved: records });
    t.chat.list();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(t.opened).toHaveLength(0);
  });

  it('closes a connected chat nobody uses after the idle time', async () => {
    const t = setup({ idleMs: 100 });
    await t.chat.start(AcpId.OpenCode);

    await eventually(() => t.closedSessions.length === 1);

    await t.chat.send('echo again', null);
    await done(t, 1);
    expect(t.opened).toHaveLength(2);
    t.chat.close();
  });

  it('keeps a working chat alive past the idle time', async () => {
    const t = setup({ idleMs: 100 });
    await t.chat.start(AcpId.OpenCode);
    const sending = t.chat.send('wait', null);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(t.closedSessions).toHaveLength(0);
    await t.chat.cancel();
    await sending;
    t.chat.close();
  });
});

describe('messages Feega wrote', () => {
  it('keeps the origin and the task card in the stored transcript, and the title of the chat from the task', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    const task = { title: 'Fixing 2 problems on /', rows: [], queued: 1 };

    await t.chat.send('Fix a problem on the page /', null, [], undefined, { origin: MessageOrigin.Feega, task });
    await done(t, 1);

    expect(t.snapshot()!.items.find((i) => i.kind === ItemKind.User)).toMatchObject({ origin: MessageOrigin.Feega });
    t.chat.close();
    const reopened = setup({ saved: t.saved() });
    reopened.chat.list();
    const user = reopened.snapshot()!.items.find((i) => i.kind === ItemKind.User);
    expect(user).toMatchObject({ text: 'Fix a problem on the page /', origin: MessageOrigin.Feega, task });
    expect(reopened.rows()[0]!.title).toBe('Fixing 2 problems on /');
  });
});
