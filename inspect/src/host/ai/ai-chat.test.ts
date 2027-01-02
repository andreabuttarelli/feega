import { dropUndo, keepUndo, readUndo } from '../proposals/undo-store';
import type { ModelTokens } from '../usage/tokens';
import { viewBlock } from './view-block';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PushKind, type PushEvent } from '../../../../packages/share-protocol/src/push';
import { AdapterState, AiListReason, AiState, MessageOrigin, ToView, type AiCredits, type ChatRow, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { FindingKind } from '@feega/live-edit/turn-findings';
import { WriteRoute } from '../proposals/chat-route';
import { chatAuthorReader, chatFiles, type ChatFiles } from '../chats/chat-files';
import { chatLedger } from '../share/chat-ledger';
import { aiChat, LIVE_CHATS, MAX_LIVE, StartKind, type ChatRecord, type AiChatDeps, type ChatRuns, type GatewayAccess } from './ai-chat';
import { imageStore } from './image-store';
import { TurnEnd, TurnVerdict, type TurnEntry } from './turn-log';
import { placeFiles, removeAttachments } from './attachment-files';
import { artifactsDir, chatAttachmentsDir } from '../chat-folder';
import type { Adapters } from './adapters';
import { AgentEventKind, ConfigCategory, TaskKind, TaskState, ToolStatus, type AgentEvent, type Launch, type OpenAgent } from './agent-session';
import { PHONE_REQUEST_PREFIX } from '../../../../packages/chat-mirror/src';
import { openAcpAgent } from './acp-session';
import { cutOffAsk, ItemKind } from './transcript';
import { NO_LIMITS, spendGuard, type Limits, type SpendGuard } from '../governance/spend';
import { Isolation } from './delegate-text';
import { Policy } from './permission-policy';
import type { SavedProbes } from './provider-probes';
import { basename } from 'node:path';
import { nameOf } from '../../../../packages/faces/src';
import type { Alert } from './agent-alert';
import { lookForChat } from '../../../../packages/faces/src';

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

const SLOW_DISK_MS = 100;

const memoryProbes = () => {
  let saved: SavedProbes = { ready: {}, failed: {} };

  return { load: () => saved, save: (next: SavedProbes) => void (saved = next), saved: () => saved };
};

const ADAPTER_LAUNCH = { command: '/node', args: ['/adapter/index.js'], env: { ELECTRON_RUN_AS_NODE: '1' } };

type Options = { root?: string; feegaOnCredits?: boolean; signedIn?: boolean; credits?: AiCredits | null; gateway?: GatewayAccess | null; flags?: string[]; confirmed?: boolean; saved?: ChatRecord[]; ready?: AcpId[]; failing?: string; imagesDir?: string; runs?: ChatRuns; idleMs?: number; note?: string | null; skills?: (agent: AcpId) => Promise<string | null>; memory?: (slug: string | null) => Promise<string | null>; archive?: ChatFiles; projects?: string[]; spend?: SpendGuard; approvalMs?: number; check?: AiChatDeps['check']; propose?: AiChatDeps['propose']; cloud?: boolean; lacks?: string; settingUp?: () => boolean; open?: OpenAgent; policy?: Policy; keeper?: string; models?: AiChatDeps['models']; now?: () => number; costs?: AiChatDeps['costs'] };

let runnerAutos = 0;

function setup({ root = mkdtempSync(join(tmpdir(), 'ai-chat-')), feegaOnCredits, signedIn = false, credits = null, gateway = null, flags = [], confirmed = true, saved = [], ready = [], failing, runs, idleMs = 60_000, note = null, skills, memory, archive, projects, spend, approvalMs, check, propose, cloud = false, lacks, settingUp, open: customOpen, policy = Policy.Ask, imagesDir = join(mkdtempSync(join(tmpdir(), 'ai-chat-images-')), 'images'), keeper, models, now: customNow, costs }: Options = {}) {
  writeFileSync(join(root, 'a.txt'), 'x');
  const sent: ViewMessage[] = [];
  const writes: string[] = [];
  const recorded: string[] = [];
  const opened: (string | null)[] = [];
  const created: [number, number][] = [];
  const configured: [string, string][] = [];
  let stored: ChatRecord[] = saved;
  let storeSaves = 0;
  let logged: TurnEntry[] = [];
  let clock = 1000;
  let ids = 0;
  const raised: Alert[] = [];
  const phoned: PushEvent[] = [];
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
    launch: () => ADAPTER_LAUNCH,
    runtime: () => ({ kind: 'private' })
  };
  const closedSessions: string[] = [];
  const open: OpenAgent = async (launch, deps) => {
    opened.push(deps.fork ?? deps.resume);
    launched.push(launch);
    const session = await openAcpAgent({ command: process.execPath, args: [FAKE, ...flags] }, deps);
    const close = session.close;
    return { ...session, close: () => (closedSessions.push(session.id), close()) };
  };
  const chat = aiChat({
    ...(keeper && { keeper }),
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p !== lacks && (p === '/bin/opencode' || p === '/bin/grok' || p === '/bin/claude'), appName: '', extensions: [], feega: signedIn, ...(cloud && { onlyFeega: true }) }),
    open: customOpen ?? open,
    settingUp,
    confirm: async () => confirmed,
    where: () => 'project: /work/app\ndev server: http://localhost:5173',
    view: () => viewShown,
    review: async () => note,
    adapters,
    post: (message) => void sent.push(message),
    write: async (path) => void writes.push(path),
    record: async (path) => void recorded.push(path),
    check,
    propose,
    runs,
    policy: { get: () => policy, set: () => undefined, runnerAuto: () => void (runnerAutos += 1) },
    spend,
    turns: { load: () => logged, save: (turns) => void (logged = turns) },
    approvalExpiryMs: approvalMs === undefined ? undefined : () => approvalMs,
    store: {
      load: () => stored,
      save: (records) => {
        storeSaves += 1;
        stored = records;
      }
    },
    now: customNow ?? (() => ++clock),
    newId: () => `chat-${++ids}`,
    created: (chats, live) => void created.push([chats, live]),
    configured: (category, value) => void configured.push([category, value]),
    alerts: { raise: async (alert) => void raised.push(alert), clear: (id) => void cleared.push(id) },
    phone: (event) => void phoned.push(event),
    images: imageStore({ dir: imagesDir, maxBytes: IMAGE_CAP_BYTES }),
    attachments: (dir, id, files) => placeFiles({ root: dir, chat: id, files }),
    removeAttachments: (dir, id) => removeAttachments(dir, id),
    mcp: (_chat, agent) => (mcpFor.push(agent), [{ name: 'feega', command: '/usr/bin/node', args: ['/ext/mcp.cjs'], env: { FEEGA_PROJECT: root } }]),
    agents: async () => [],
    skills,
    memory,
    archive,
    models,
    projects: projects ? () => [root, ...projects] : undefined,
    gateway: async () => gateway,
    costs,
    credits: async () => {
      signedIn = feegaOnCredits ?? signedIn;

      return credits;
    },
    idleMs
  });
  const rows = (): ChatRow[] => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? [];
  const snapshot = () => sent.flatMap((m) => (m.kind === ToView.AiChat ? [m] : [])).at(-1);
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  return { phoned, archive, mcpFor, chat, closedSessions, writes, recorded, raised, cleared, sent, rows, storeSaves: () => storeSaves, snapshot, events, opened, created, configured, installs, launched, finish: () => release(), recover: () => ((reason = undefined), release()), saved: () => stored, turns: () => logged, root, imagesDir, imageFiles: () => (existsSync(imagesDir) ? readdirSync(imagesDir) : []) };
}

const shown = (t: ReturnType<typeof setup>) => nameOf(t.rows(), 'chat-1');

const done = (t: ReturnType<typeof setup>, count: number) => eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Done).length >= count);

let viewShown: string | null = null;

describe('attachments', () => {
  it('keeps the face of the chat itself at its first message', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null);
    await done(t, 1);

    const [born] = t.rows();
    expect(born!.face).toEqual(lookForChat(born!.id));
    expect(born!.name).toBeTruthy();
  });

  it('hands the agent the paths of the attached files, named like @file mentions', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null, [], undefined, undefined, [{ name: 'brief.pdf', data: Buffer.from('%PDF').toString('base64') }, { name: 'a.txt', path: join(t.root, 'a.txt') }, { name: 'assets', path: tmpdir() }]);
    await done(t, 1);

    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    const kept = join(chatAttachmentsDir(t.root, 'chat-1'), 'brief.pdf');
    expect(reply).toContain(`@${kept}`);
    expect(reply).toContain('@a.txt');
    expect(reply).toContain(`@${tmpdir()} (folder, explore it with your tools)`);
    expect(readFileSync(kept, 'utf8')).toBe('%PDF');
    expect(existsSync(join(t.root, '.feega/attachments'))).toBe(false);
    t.chat.close();
  });

  it('removes only the attachments of the deleted chat that Feega stored', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null, [], undefined, undefined, [{ name: 'one.txt', data: Buffer.from('one').toString('base64') }]);
    await done(t, 1);
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null, [], undefined, undefined, [{ name: 'two.txt', data: Buffer.from('two').toString('base64') }]);
    await done(t, 2);
    const kept = join(t.root, '.feega/attachments/chat-1/old.txt');
    mkdirSync(join(t.root, '.feega/attachments/chat-1'), { recursive: true });
    writeFileSync(kept, 'old');

    await t.chat.remove('chat-1');

    expect(existsSync(chatAttachmentsDir(t.root, 'chat-1'))).toBe(false);
    expect(existsSync(join(chatAttachmentsDir(t.root, 'chat-2'), 'two.txt'))).toBe(true);
    expect(readFileSync(kept, 'utf8')).toBe('old');
    t.chat.close();
    rmSync(join(t.root, '.feega/attachments'), { recursive: true, force: true });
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

describe('switching the provider of a chat nobody wrote in', () => {
  it('keeps the same chat, so a screen that shows it follows', async () => {
    const t = setup();
    const held = t.chat.hold(AcpId.OpenCode);

    await t.chat.switchAgent(AcpId.Grok, held);

    expect(t.snapshot()).toMatchObject({ chat: held, agent: AcpId.Grok, items: [] });
    expect(t.launched.at(-1)?.command).toBe('grok');
    t.chat.close();
  });

  it('names the new provider while the old one is still starting', async () => {
    const t = setup();
    const held = t.chat.hold(AcpId.OpenCode);
    t.chat.wake(held);
    const from = t.sent.length;

    await t.chat.switchAgent(AcpId.Grok, held);

    const named = t.sent.slice(from).flatMap((each) => (each.kind === ToView.AiState || each.kind === ToView.AiChat ? [each.agent] : []));
    expect(new Set(named)).toEqual(new Set([AcpId.Grok]));
    t.chat.close();
  });
});

describe('the model after a provider switch', () => {
  it('never reaches the new provider session or the saved choice', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.setConfig('model', 'haiku');
    const before = t.configured.length;

    await t.chat.switchAgent(AcpId.Grok);
    await t.chat.send('echo', null);
    await done(t, 1);

    expect(t.configured.slice(before)).toEqual([]);
    expect(t.saved()[0].chosen).toEqual({});
    t.chat.close();
  });
});

describe('switching a chat to a team agent and back', () => {
  const designer = { slug: 'designer', name: 'Designer', prompt: 'You are the Designer.', team: '' };

  it('gives the team agent its role and the earlier conversation, on the same provider', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('make the title shorter', null);
    await done(t, 1);

    await t.chat.switchAgent(AcpId.OpenCode, undefined, designer);
    await t.chat.send('echo', null);
    await done(t, 2);

    expect(t.rows()).toHaveLength(1);
    expect(t.rows()[0]).toMatchObject({ slug: 'designer' });
    expect(t.snapshot()!.items.flatMap((i) => (i.kind === ItemKind.Note ? [i.text] : []))).toEqual(['Switched to Designer']);
    const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(reply).toContain('You are the Designer.');
    expect(reply).toContain('make the title shorter');
    t.chat.close();
  });

  it('drops the role when the chat goes back to a plain provider', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode, designer);
    await t.chat.send('echo', null);
    await done(t, 1);

    await t.chat.switchAgent(AcpId.OpenCode);

    expect(t.rows()[0]?.slug ?? null).toBeNull();
    t.chat.close();
  });
});

describe('names and faces on the rows the phone reads', () => {
  const record = (id: string, title: string, createdAt: number, updatedAt: number): ChatRecord => ({ id, agent: AcpId.OpenCode, title, createdAt, updatedAt, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] });

  it('gives an old titled chat the name the desktop showed and saves it without moving it', () => {
    const t = setup({ saved: [record('older', 'First', 1, 3), record('newer', 'Second', 2, 4)] });
    const expected = nameOf([{ id: 'older', title: 'First', createdAt: 1 }, { id: 'newer', title: 'Second', createdAt: 2 }], 'older');
    t.chat.list();

    expect(t.rows().find((row) => row.id === 'older')).toMatchObject({ name: expected, face: lookForChat('older') });
    expect(t.saved().find((one) => one.id === 'older')).toMatchObject({ name: expected, updatedAt: 3 });
    expect(t.saved().map((one) => one.id)).toEqual(['newer', 'older']);
  });

  it('gives the draft row a name and a face', () => {
    const t = setup();
    t.chat.hold(AcpId.OpenCode);
    const message = t.sent.findLast((one): one is Extract<ViewMessage, { kind: ToView.AiChats }> => one.kind === ToView.AiChats);

    expect(message?.draft).toMatchObject({ face: lookForChat('chat-1') });
    expect(message?.draft?.name).toBeTruthy();
  });

  it('writes no extra store record when a new empty draft is opened and rows are listed', () => {
    const t = setup();
    const before = t.storeSaves();
    t.chat.hold(AcpId.OpenCode);
    t.chat.list();

    expect(t.storeSaves() - before).toBeLessThanOrEqual(1);
  });
});

describe('chats that outlive the list', () => {
  const said = (t: ReturnType<typeof setup>) => t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
  const old = (i: number): ChatRecord => ({ id: `old-${i}`, agent: AcpId.OpenCode, title: `old ${i}`, createdAt: i, updatedAt: i, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [{ kind: ItemKind.User, text: `question ${i}`, context: null }] });

  it('keeps the raw transcript of a chat on disk once the turn ends', async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-files-')));
    const slow: typeof files = { ...files, save: async (meta, items) => (await new Promise((resolve) => setTimeout(resolve, SLOW_DISK_MS)), files.save(meta, items)) };
    const t = setup({ archive: slow });
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null);
    await done(t, 1);

    const said = async () => (await files.read('chat-1')).some((item) => item.kind === ItemKind.User && item.text === 'echo');
    const end = Date.now() + WAIT_MS;
    while (!(await said()) && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(await said()).toBe(true);
    t.chat.close();
  });

  it('hands the new provider a summary that points to the raw transcript', async () => {
    const t = setup({ archive: chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-files-'))) });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('make the title shorter', null);
    await done(t, 1);

    await t.chat.switchAgent(AcpId.Grok);
    await t.chat.send('echo', null);
    await done(t, 2);

    expect(said(t)).toContain('.feega/chats/chat-1.jsonl');
    expect(said(t)).toContain('make the title shorter');
    t.chat.close();
  });

  it('moves the chats past the live limit to the archive instead of dropping them', async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-files-')));
    const t = setup({ archive: files, saved: Array.from({ length: LIVE_CHATS + 2 }, (_, i) => old(i)) });
    t.chat.list();

    await t.chat.start(AcpId.OpenCode);
    await eventually(() => t.saved().length > 0);
    const archived = async () => Object.values(await files.index()).filter((row) => row.archived);
    for (let tries = 0; tries < 500 && (await archived()).length < 3; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    expect(t.saved()).toHaveLength(LIVE_CHATS);
    const index = await files.index();
    expect(Object.values(index).filter((row) => row.archived).map((row) => row.id).sort()).toEqual(['old-0', 'old-1', 'old-2']);
    expect(await files.read('old-0')).toHaveLength(1);
    expect((await files.search('question 1', 100)).map((hit) => [hit.id, hit.archived])).toContainEqual(['old-1', true]);
    t.chat.close();
  });
});

describe('a chat only in the chat files', () => {
  const LOOK = { shape: 'dome', color: '#ff5100', face: 'happy' };
  const earlierItems = [
    { kind: ItemKind.User as const, text: 'earlier question', context: null },
    { kind: ItemKind.Agent as const, text: 'earlier answer' }
  ];
  const diskMeta = { id: 'disk-1', agent: AcpId.OpenCode, slug: 'designer', role: 'You are Designer.', team: '', author: 'ada', title: 'Disk chat', createdAt: 1, updatedAt: 2, face: LOOK, name: 'Pippo', named: true };
  const diskFiles = async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-disk-')));
    await files.save(diskMeta, earlierItems);

    return files;
  };
  const old = (i: number): ChatRecord => ({ id: `old-${i}`, agent: AcpId.OpenCode, title: `old ${i}`, createdAt: i, updatedAt: i + 10, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [{ kind: ItemKind.User, text: `question ${i}`, context: null }] });

  it('opens from disk with its row and transcript, and shows it', async () => {
    const files = await diskFiles();
    const t = setup({ archive: files, keeper: 'ada' });

    await t.chat.open('disk-1', 'request-1', undefined, 'ada');

    expect(t.snapshot()).toMatchObject({ chat: 'disk-1', request: 'request-1' });
    expect(t.chat.transcripts.of('disk-1')?.items).toEqual(earlierItems);
    expect(t.rows()).toContainEqual(expect.objectContaining({ id: 'disk-1', title: 'Disk chat', slug: 'designer', author: 'ada', face: LOOK, name: 'Pippo' }));
    expect(t.saved().find((record) => record.id === 'disk-1')).toMatchObject({ title: 'Disk chat', slug: 'designer', role: 'You are Designer.', author: 'ada', face: LOOK, name: 'Pippo' });
    t.chat.close();
  });

  it('continues a chat opened from disk by handing over the earlier conversation', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const files = await diskFiles();
    const t = setup({ archive: files, flags: [`log=${log}`], keeper: 'ada' });

    await t.chat.open('disk-1', undefined, undefined, 'ada');
    await t.chat.send('next question', null);
    await done(t, 1);

    const prompts = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.stringify(JSON.parse(line)));
    expect(prompts.at(-1)).toContain('earlier question');
    expect(prompts.at(-1)).toContain('next question');
    t.chat.close();
  });

  it('keeps the cap, sending the oldest idle chat back to disk and never the working or open one', async () => {
    const files = await diskFiles();
    const t = setup({ archive: files, saved: Array.from({ length: LIVE_CHATS }, (_, i) => old(i)), keeper: 'ada' });
    t.chat.list();
    await t.chat.open('old-0');
    void t.chat.send('wait', null);
    await eventually(() => t.rows().find((row) => row.id === 'old-0')?.running === true);

    await t.chat.open('disk-1', undefined, undefined, 'ada');

    expect(t.rows()).toHaveLength(LIVE_CHATS);
    expect(t.rows().find((row) => row.id === 'old-0')?.running).toBe(true);
    expect(t.rows().some((row) => row.id === 'old-1')).toBe(false);
    expect(t.rows().some((row) => row.id === 'disk-1')).toBe(true);
    expect(t.saved()).toHaveLength(LIVE_CHATS);
    expect(t.saved().some((record) => record.id === 'old-1')).toBe(false);
    expect(await files.read('old-1')).toHaveLength(1);
    expect((await files.index())['old-1']?.archived).toBe(true);
    await t.chat.cancel('old-0');
    await done(t, 1);
    t.chat.close();
  });

  it('refuses a chat of someone else the same way as a missing chat', async () => {
    const files = await diskFiles();
    const t = setup({ archive: files, keeper: 'ada' });

    await t.chat.open('disk-1', 'request-x', undefined, 'bo');

    expect(t.snapshot()).toMatchObject({ chat: null, request: 'request-x' });
    expect(t.rows()).toEqual([]);
    expect(t.saved()).toEqual([]);
    t.chat.close();
  });

  it('refuses a colleague chat when no author is given, like a missing one', async () => {
    const files = await diskFiles();
    await files.save({ ...diskMeta, id: 'disk-bo', author: 'bo' }, earlierItems);
    const t = setup({ archive: files, keeper: 'ada' });

    await t.chat.open('disk-bo', 'request-z', undefined, undefined);
    expect(t.snapshot()).toMatchObject({ chat: null, request: 'request-z' });
    expect(t.rows()).toEqual([]);
    expect(t.saved()).toEqual([]);
    expect(await t.chat.present('disk-bo')).toBe(false);
    expect(await t.chat.present('disk-bo', 'ada')).toBe(false);
    expect(await t.chat.present('disk-bo', 'bo')).toBe(true);
    await t.chat.archive('disk-bo', true);
    expect((await files.index())['disk-bo']?.archived).not.toBe(true);

    await t.chat.open('disk-bo', undefined, undefined, 'bo');
    t.chat.rename('disk-bo', 'Stolen', 'ada');
    await t.chat.archive('disk-bo', true, 'ada');
    expect(t.rows().find((row) => row.id === 'disk-bo')?.title).toBe('Disk chat');
    expect((await files.index())['disk-bo']?.archived).not.toBe(true);
    t.chat.close();
  });

  it('gives a chat with no author written to the keeper, with no author given', async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-keeper-')));
    const { author: _author, ...noAuthor } = diskMeta;
    await files.save({ ...noAuthor, id: 'disk-mine' }, earlierItems);
    const t = setup({ archive: files, keeper: 'ada' });

    await t.chat.open('disk-mine', 'request-m', undefined, undefined);

    expect(t.snapshot()).toMatchObject({ chat: 'disk-mine', request: 'request-m' });
    expect(await t.chat.present('disk-mine')).toBe(true);
    expect(await t.chat.present('disk-mine', 'bo')).toBe(false);
    t.chat.close();
  });

  it('answers a missing chat with no chat and its request id', async () => {
    const files = await diskFiles();
    const t = setup({ archive: files, keeper: 'ada' });

    await t.chat.open('gone', 'request-y', undefined, 'ada');

    expect(t.snapshot()).toMatchObject({ chat: null, request: 'request-y' });
    t.chat.close();
  });
});

describe('archiving a chat through the host', () => {
  const started = async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-archive-')));
    const t = setup({ archive: files, keeper: 'ada' });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);

    return { files, t, id: t.rows()[0]!.id };
  };

  it('writes the person archive to the index, keeps it out of the saved live ones and brings it back', async () => {
    const { files, t, id } = await started();

    await t.chat.archive(id, true, 'ada');
    expect((await files.index())[id]).toMatchObject({ archived: true, archiveReason: 'person' });
    expect(t.saved().some((record) => record.id === id)).toBe(false);
    expect(t.rows().find((row) => row.id === id)?.archived).toBe(true);

    await t.chat.archive(id, false, 'ada');
    expect((await files.index())[id]).toMatchObject({ archived: false });
    expect(t.saved().some((record) => record.id === id)).toBe(true);
    t.chat.close();
  });

  it('refuses to archive a chat of someone else', async () => {
    const { files, t, id } = await started();

    await t.chat.archive(id, true, 'bo');

    expect((await files.index())[id]?.archived).not.toBe(true);
    expect(t.saved().some((record) => record.id === id)).toBe(true);
    t.chat.close();
  });

  it('opens an archived chat from disk and writing in it brings it back', async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-archive-open-')));
    const meta = { id: 'disk-1', agent: AcpId.OpenCode, slug: null, author: 'ada', title: 'Archived', createdAt: 1, updatedAt: 2 };
    await files.save(meta, [{ kind: ItemKind.User, text: 'earlier', context: null }]);
    await files.archive(meta, true);
    const t = setup({ archive: files, keeper: 'ada' });

    await t.chat.open('disk-1', undefined, undefined, 'ada');
    expect(t.snapshot()).toMatchObject({ chat: 'disk-1' });
    expect((await files.index())['disk-1']).toMatchObject({ archived: true, archiveReason: 'person' });

    await t.chat.send('echo', null);
    await done(t, 1);

    expect((await files.index())['disk-1']).toMatchObject({ archived: false });
    expect(t.rows().find((row) => row.id === 'disk-1')?.archived).not.toBe(true);
    t.chat.close();
  });
});

describe('the chat list', () => {
  it('carries the last thing the agent said', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);

    expect(t.rows()[0]?.last).toContain('echo');
    t.chat.close();
  });

  it('has no last line before the agent has said anything', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    expect(t.rows()[0]?.last).toBe('');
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

describe('a chat opened before anything is written', () => {
  it('is not listed yet, and is already one of this computer', () => {
    const t = setup();
    const id = t.chat.hold(AcpId.OpenCode);

    expect(t.chat.rows()).toEqual([]);
    expect([t.chat.owns(id), t.chat.owns('other')]).toEqual([true, false]);
    t.chat.close();
  });

  it('is told to other screens apart from the list', () => {
    const t = setup();
    const id = t.chat.hold(AcpId.OpenCode);

    const told = t.sent.filter((message) => message.kind === ToView.AiChats).at(-1);
    expect(told).toMatchObject({ chats: [], draft: { id } });
    t.chat.close();
  });

  it('is the chat a phone starts, so both screens show the first message', async () => {
    const t = setup();
    const open = t.chat.hold(AcpId.OpenCode);

    expect(t.chat.hold(AcpId.OpenCode, null, 'phone-1')).toBe(open);
    expect(t.chat.hold(AcpId.OpenCode, { slug: 'designer', prompt: 'You design.', team: '' }, 'phone-2')).not.toBe(open);
    expect(t.chat.hold(AcpId.OpenCode, null, 'phone-3', '/work/landing')).not.toBe(open);
    t.chat.close();
  });

  it('stays on other screens next to a second and a third empty chat', () => {
    const t = setup();
    const first = t.chat.hold(AcpId.OpenCode);
    const more = [t.chat.hold(AcpId.OpenCode, null, undefined, undefined, StartKind.NewChat), t.chat.hold(AcpId.OpenCode, null, undefined, undefined, StartKind.NewChat)];

    const told = t.sent.flatMap((message) => (message.kind === ToView.AiChats ? [message] : [])).at(-1);
    expect([told?.draft?.id, told?.chats.map((row) => row.id).sort()]).toEqual([first, more.sort()]);
    t.chat.close();
  });

  it('is left alone by a phone once something was written in it', async () => {
    const t = setup();
    const open = t.chat.hold(AcpId.OpenCode);
    await t.chat.send('hello', null, [], open);

    expect(t.chat.hold(AcpId.OpenCode, null, 'phone-1')).not.toBe(open);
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

  it('gives the agent its memory on the first message and again only when the memory changed', async () => {
    let memory = 'MEMORY ONE';
    const t = setup({ memory: async () => memory });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);
    await t.chat.send('echo', null);
    await done(t, 2);
    memory = 'MEMORY TWO';
    await t.chat.send('echo', null);
    await done(t, 3);

    expect(said(t).split('MEMORY ONE')).toHaveLength(2);
    expect(said(t).split('MEMORY TWO')).toHaveLength(2);
    t.chat.close();
  });

  it('asks for the memory of the agent the chat belongs to', async () => {
    const asked: (string | null)[] = [];
    const t = setup({ memory: async (slug) => (asked.push(slug), null) });

    await t.chat.start(AcpId.OpenCode, { slug: 'designer', prompt: 'You are Designer', team: '' });
    await t.chat.send('echo', null);
    await done(t, 1);

    expect(asked).toEqual(['designer']);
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

  it('gives the agent the other projects and the chat folders, created before it opens', async () => {
    const t = setup({ projects: ['/work/landing'] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('dirs', null);
    await done(t, 1);

    const id = t.rows()[0]!.id;
    const folders = [chatAttachmentsDir(t.root, id), artifactsDir(t.root)];
    expect(JSON.parse(said(t))).toEqual(['/work/landing', ...folders.map((folder) => realpathSync(folder))]);
    expect(folders.every((folder) => existsSync(folder))).toBe(true);
    t.chat.close();
  });

  it('lets the agent read an attachment and write an artifact through the files methods', async () => {
    const t = setup({ policy: Policy.Auto });
    await t.chat.start(AcpId.OpenCode);
    const id = t.rows()[0]!.id;
    const [mention] = await placeFiles({ root: t.root, chat: id, files: [{ name: 'note.txt', data: Buffer.from('hello').toString('base64') }] });
    const artifact = join(artifactsDir(t.root), 'made.txt');

    await t.chat.send(`read ${mention!.slice(1)}`, null);
    await done(t, 1);
    expect(said(t)).toContain('hello');

    await t.chat.send(`write ${artifact}`, null);
    await done(t, 2);
    expect(readFileSync(artifact, 'utf8')).toBe('written by the agent\n');
    t.chat.close();
  });

  it('starts a chat in the project it is given', () => {
    const t = setup({ projects: ['/work/landing'] });
    const id = t.chat.hold(AcpId.OpenCode, null, undefined, '/work/landing', StartKind.NewChat);

    expect(t.chat.rows().find((row) => row.id === id)?.cwd).toBe('/work/landing');
    t.chat.close();
  });

  it('keeps the project of a chat after a restart', () => {
    const t = setup({ projects: ['/work/landing'] });
    t.chat.hold(AcpId.OpenCode, null, undefined, '/work/landing', StartKind.NewChat);

    expect(t.saved().map((record) => record.cwd)).toEqual(['/work/landing']);
    t.chat.close();
  });

  it('starts a chat in the workspace root when no project is given', () => {
    const t = setup({ projects: ['/work/landing'] });
    const id = t.chat.hold(AcpId.OpenCode, null, undefined, undefined, StartKind.NewChat);

    expect(t.chat.rows().find((row) => row.id === id)?.cwd).toBe(t.root);
    t.chat.close();
  });

  it('keeps a message sent from elsewhere when the agent cannot start, and says why', async () => {
    const t = setup();
    const id = t.chat.hold(AcpId.Feega, null, undefined, undefined, StartKind.NewChat);

    await t.chat.send('from the phone', null, [], id, { mids: ['m1'] });

    expect(t.chat.transcripts.of(id)?.items).toMatchObject([{ kind: 'user', text: 'from the phone' }, { text: expect.stringContaining('Feega') }]);
    t.chat.close();
  });

  it('keeps each chat its own reason when two cannot start at once', async () => {
    const t = setup({ failing: 'the download broke' });
    const slow = t.chat.hold(AcpId.Claude, null, undefined, undefined, StartKind.NewChat);
    const quick = t.chat.hold(AcpId.Cursor, null, undefined, undefined, StartKind.NewChat);

    await Promise.all([t.chat.send('one', null, [], slow, { mids: ['m1'] }), t.chat.send('two', null, [], quick, { mids: ['m2'] })]);

    const why = (id: string) => t.chat.transcripts.of(id)?.items.at(-1);
    expect(why(slow)).toMatchObject({ text: expect.stringContaining('the download broke') });
    expect(why(quick)).toMatchObject({ text: expect.stringContaining('Cursor') });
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

  it('keeps the exact bytes of a picture from the phone, for the agent and on disk', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x10, 0x80]);
    const picture = { mimeType: 'image/png', data: bytes.toString('base64') };
    const t = setup({ flags: ['images', `log=${log}`] });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('seen', null, [picture]);
    await done(t, 1);

    const [prompt] = JSON.parse(readFileSync(log, 'utf8').trim());
    expect(Buffer.from(prompt.data, 'base64').equals(bytes)).toBe(true);
    expect(readFileSync(join(t.imagesDir, t.imageFiles()[0]!)).equals(bytes)).toBe(true);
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

  it('takes a deleted chat out of the files every list reads', async () => {
    const files = chatFiles(mkdtempSync(join(tmpdir(), 'ai-chat-files-')));
    const t = setup({ archive: files });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('one', null, []);
    await done(t, 1);
    for (let tries = 0; tries < 500 && !(await files.index())['chat-1']; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 2));
    }

    await t.chat.remove('chat-1');

    expect(await files.index()).toEqual({});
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

  it('says so when an image is not available', async () => {
    const t = setup({ flags: ['images'] });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('one', null, [PNG]);
    await done(t, 1);

    await t.chat.image({ hash: 'f'.repeat(64), mimeType: 'image/png' });

    expect(t.sent.filter((m) => m.kind === ToView.AiImageMissing)).toEqual([{ kind: ToView.AiImageMissing, hash: 'f'.repeat(64) }]);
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

  it('runs Feega on the Claude adapter, pointed at a relay on this computer with a secret of its own, never the account token', async () => {
    const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' } });

    await t.chat.start(AcpId.Feega);

    const env = t.launched.at(-1)!.env!;
    expect(env.ANTHROPIC_BASE_URL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(env.ANTHROPIC_AUTH_TOKEN).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(t.launched)).not.toContain('jwt-123');
    t.chat.close();
  });

  it('counts the tokens of Feega under Feega, and never its dollars', async () => {
    const counts: [string, ModelTokens[]][] = [];
    const costs = { add: () => expect.unreachable(), count: (agent: string, _turn: string, used: ModelTokens[]) => void counts.push([agent, used]) };
    const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' }, costs });

    await t.chat.start(AcpId.Feega);
    await t.chat.send('billed', null);
    await done(t, 1);

    expect(counts).toEqual([['feega', [{ model: 'claude-sonnet-5-6', tokens: { input: 100, output: 20, cachedRead: 900, cachedWrite: 0 } }]]]);
    t.chat.close();
  });

  it('asks only for models Feega sells, for every size the agent may call', async () => {
    const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' } });

    await t.chat.start(AcpId.Feega);

    expect(t.launched.at(-1)!.env).toMatchObject({ ANTHROPIC_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-5-6', ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5', ANTHROPIC_SMALL_FAST_MODEL: 'claude-haiku-5-5', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000' });
    t.chat.close();
  });

  describe('with a model of another maker chosen', () => {
    const GATEWAY = { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' };
    const CHOSEN = { model: 'openai/gpt-6.2-sol' };
    const earlier = (): ChatRecord => ({ id: 'earlier', agent: AcpId.Feega, title: 'earlier', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: CHOSEN, items: [] });
    const sold = { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true, edits: { 'openai/gpt-6.2-sol': 5 } };

    it('runs OpenCode on the relay with the model, when the account is sold more than Claude', async () => {
      const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: GATEWAY, credits: sold, saved: [earlier()] });

      await t.chat.start(AcpId.Feega);

      const launch = t.launched.at(-1)!;
      const config = JSON.parse(launch.env!.OPENCODE_CONFIG_CONTENT);
      expect([launch.command, launch.args]).toEqual(['opencode', ['acp']]);
      expect(config.model).toBe('feega/openai/gpt-6.2-sol');
      expect(config.provider.feega.options.baseURL).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/v1$/);
      expect(Object.keys(launch.env!).filter((name) => name.startsWith('ANTHROPIC'))).toEqual([]);
      expect(JSON.stringify(t.launched)).not.toContain('jwt-123');
      t.chat.close();
    });

    describe('the picker and switching maker', () => {
      const EDITS = { 'claude-sonnet-5-6': 9, 'claude-haiku-5-5': 1, 'openai/gpt-6.2-sol': 5, 'openai/gpt-6.3-astra': 12, 'google/gemini-helium': 1 };
      const offer = { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true, edits: EDITS };
      const first = () => setup({ ready: [AcpId.Feega], signedIn: true, gateway: GATEWAY, credits: offer });
      const configEvents = (t: ReturnType<typeof setup>) => t.events().flatMap((e) => (e.kind === AgentEventKind.Config ? [e.options] : []));
      const modelValues = (t: ReturnType<typeof setup>) => configEvents(t).at(-1)!.find((c) => c.id === 'model')!.values;
      const notes = (t: ReturnType<typeof setup>) => t.snapshot()!.items.flatMap((i) => (i.kind === ItemKind.Note ? [i.text] : []));

      it('lists the models grouped by maker with what an edit costs', async () => {
        const t = first();

        await t.chat.start(AcpId.Feega);
        await eventually(() => configEvents(t).length > 0);

        expect(modelValues(t).map((value) => value.group)).toEqual(['Anthropic', 'Anthropic', 'OpenAI', 'OpenAI', 'Google']);
        expect(modelValues(t).find((value) => value.id === 'openai/gpt-6.2-sol')?.credits).toBe(5);
        t.chat.close();
      });

      it('moves to a fresh session on the other maker, hands it the earlier talk as text and says so in one line', async () => {
        const t = first();
        await t.chat.start(AcpId.Feega);
        await t.chat.send('make the title shorter', null);
        await done(t, 1);
        const before = t.launched.length;

        await t.chat.setConfig('model', 'openai/gpt-6.2-sol');
        await t.chat.send('echo', null);
        await done(t, 2);

        expect(t.launched).toHaveLength(before + 1);
        expect(t.launched.at(-1)!.command).toBe('opencode');
        expect(notes(t)).toEqual(['Switched to GPT-6.2 Sol']);
        expect(t.opened.at(-1)).toBeNull();
        const reply = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
        expect(reply).toContain('make the title shorter');
        expect(t.saved()[0].chosen.model).toBe('openai/gpt-6.2-sol');
        t.chat.close();
      });

      it('stays in the same session between two models of one maker', async () => {
        const t = first();
        await t.chat.start(AcpId.Feega);
        await t.chat.setConfig('model', 'openai/gpt-6.2-sol');
        await eventually(() => t.launched.length === 1 || t.launched.length === 2);
        const before = t.launched.length;

        await t.chat.setConfig('model', 'openai/gpt-6.3-astra');

        expect(t.launched).toHaveLength(before);
        expect(notes(t).filter((text) => text.includes('Astra'))).toEqual([]);
        expect(t.saved()[0].chosen.model).toBe('openai/gpt-6.3-astra');
        t.chat.close();
      });

      it('goes back to Claude through a fresh session on the adapter', async () => {
        const t = first();
        await t.chat.start(AcpId.Feega);
        await t.chat.send('make the title shorter', null);
        await done(t, 1);
        await t.chat.setConfig('model', 'openai/gpt-6.2-sol');
        await t.chat.send('echo', null);
        await done(t, 2);

        await t.chat.setConfig('model', 'sonnet');

        expect(t.launched.at(-1)!.env).toMatchObject({ ANTHROPIC_MODEL: 'claude-sonnet-5-6' });
        expect(notes(t).at(-1)).toBe('Switched to Claude');
        t.chat.close();
      });

      it('refuses to switch while an answer is coming', async () => {
        const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: GATEWAY, credits: offer });
        await t.chat.start(AcpId.Feega);
        void t.chat.send('wait', null);
        await eventually(() => t.sent.some((m) => m.kind === ToView.AiState && m.state === AiState.Busy));
        const before = t.launched.length;

        await t.chat.setConfig('model', 'openai/gpt-6.2-sol');

        expect(t.launched).toHaveLength(before);
        await t.chat.cancel();
        t.chat.close();
      });
    });

    describe('the model a new Cloud chat starts on', () => {
      const DEEPSEEK = 'deepseek/deepseek-v4.1-flash-1214';
      const offer = { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true, edits: { 'claude-sonnet-5-6': 9, [DEEPSEEK]: 1 } };
      const cloud = (options: Options = {}) => setup({ ready: [AcpId.Feega], signedIn: true, gateway: GATEWAY, credits: offer, cloud: true, ...options });
      const startedOn = (t: ReturnType<typeof setup>) => JSON.parse(t.launched.at(-1)!.env!.OPENCODE_CONFIG_CONTENT ?? 'null')?.model ?? 'claude';
      const kept = (extra: Partial<ChatRecord>): ChatRecord => ({ ...earlier(), chosen: {}, ...extra });

      it('is DeepSeek, without counting as a pick', async () => {
        const t = cloud();

        await t.chat.start(AcpId.Feega);

        expect(startedOn(t)).toBe(`feega/${DEEPSEEK}`);
        expect(t.saved()[0].chosen.model).toBeUndefined();
        t.chat.close();
      });

      it('is the same for a chat opened from the phone', async () => {
        const t = cloud();

        await t.chat.start(AcpId.Feega, null, undefined, `${PHONE_REQUEST_PREFIX}1`);

        expect(startedOn(t)).toBe(`feega/${DEEPSEEK}`);
        t.chat.close();
      });

      it('stays Claude when DeepSeek is not sold', async () => {
        const t = cloud({ credits: { ...offer, edits: { 'claude-sonnet-5-6': 9 } } });

        await t.chat.start(AcpId.Feega);

        expect(startedOn(t)).toBe('claude');
        t.chat.close();
      });

      it('stays Claude on a machine without OpenCode', async () => {
        const t = cloud({ lacks: '/bin/opencode' });

        await t.chat.start(AcpId.Feega);

        expect(startedOn(t)).toBe('claude');
        t.chat.close();
      });

      it('stays Claude on a computer of the person', async () => {
        const t = cloud({ cloud: false });

        await t.chat.start(AcpId.Feega);

        expect(startedOn(t)).toBe('claude');
        t.chat.close();
      });

      it('gives way to the model the person last picked', async () => {
        const t = cloud({ saved: [kept({ chosen: { model: 'opus' } })] });

        await t.chat.start(AcpId.Feega);

        expect(startedOn(t)).toBe('claude');
        t.chat.close();
      });

      it('leaves a chat that already had a session on its model', async () => {
        const t = cloud({ saved: [kept({ sessionId: 'old', configs: [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'default', values: [] }] })] });

        t.chat.list();
        t.chat.open('earlier');
        await t.chat.send('echo', null);

        expect(startedOn(t)).toBe('claude');
        t.chat.close();
      });

      it('moves to Claude when the person picks it', async () => {
        const t = cloud();
        await t.chat.start(AcpId.Feega);
        await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Config));

        await t.chat.setConfig('model', 'sonnet');

        expect(t.launched.at(-1)!.env).toMatchObject({ ANTHROPIC_MODEL: 'claude-sonnet-5-6' });
        expect(t.saved()[0].chosen.model).toBe('sonnet');
        t.chat.close();
      });
    });

    describe('a chat that runs with a reduced set of tools', () => {
      const DEEPSEEK = 'deepseek/deepseek-v4.1-flash-1214';
      const offer = { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true, edits: { 'claude-sonnet-5-6': 9, [DEEPSEEK]: 1 } };
      let reduced = false;
      const cloud = (options: Options = {}) => setup({ ready: [AcpId.Feega], signedIn: true, gateway: GATEWAY, credits: offer, cloud: true, settingUp: () => reduced, ...options });
      const onClaude = (t: ReturnType<typeof setup>) => t.launched.at(-1)!.env!.OPENCODE_CONFIG_CONTENT === undefined;
      const offered = (t: ReturnType<typeof setup>) => t.saved()[0].configs.find((config) => config.id === 'model')!.values.map((value) => value.id);
      const configured = (t: ReturnType<typeof setup>) => eventually(() => t.events().some((e) => e.kind === AgentEventKind.Config));

      beforeEach(() => void (reduced = true));

      it('starts on Claude and is not offered other makers', async () => {
        const t = cloud();

        await t.chat.start(AcpId.Feega);
        await configured(t);

        expect(onClaude(t)).toBe(true);
        expect(offered(t)).not.toContain(DEEPSEEK);
        t.chat.close();
      });

      it('stays on Claude even when another model was picked before', async () => {
        const t = cloud({ saved: [{ ...earlier(), chosen: { model: DEEPSEEK } }] });

        await t.chat.start(AcpId.Feega);

        expect(onClaude(t)).toBe(true);
        t.chat.close();
      });

      it('cannot be switched to another maker', async () => {
        const t = cloud();
        await t.chat.start(AcpId.Feega);
        await configured(t);
        const before = t.launched.length;

        await t.chat.setConfig('model', DEEPSEEK);

        expect(t.events().some((e) => e.kind === AgentEventKind.Failed && e.reason === 'This chat runs on Claude for now.')).toBe(true);
        expect(t.launched).toHaveLength(before);
        expect(t.saved()[0].chosen.model).toBeUndefined();
        t.chat.close();
      });

      it('moves a chat already running on another maker to Claude before it works', async () => {
        reduced = false;
        const t = cloud();
        await t.chat.start(AcpId.Feega);
        expect(onClaude(t)).toBe(false);

        reduced = true;
        await t.chat.send('echo', null);

        expect(onClaude(t)).toBe(true);
        t.chat.close();
      });
    });

    it('stays on Claude exactly as today when the account is sold only Claude', async () => {
      const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: GATEWAY, credits: { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true }, saved: [earlier()] });

      await t.chat.start(AcpId.Feega);

      expect(t.launched.at(-1)!.command).toBe(ADAPTER_LAUNCH.command);
      expect(t.launched.at(-1)!.env).toMatchObject({ ANTHROPIC_MODEL: 'claude-sonnet-5-6' });
      t.chat.close();
    });
  });

  it('asks the user to sign in instead of opening Feega with no account', async () => {
    const t = setup({ ready: [AcpId.Feega], signedIn: false, gateway: null });

    await t.chat.start(AcpId.Feega);

    const failed = t.events().filter((e) => e.kind === AgentEventKind.Failed).at(-1);
    expect(failed && failed.kind === AgentEventKind.Failed && failed.reason).toBe('Sign in to Feega to use Feega credits.');
    expect(t.launched).toEqual([]);
    t.chat.close();
  });

  it('asks for a new sign-in when the account has no usable token', async () => {
    const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: null });

    await t.chat.start(AcpId.Feega);

    const failed = t.events().filter((e) => e.kind === AgentEventKind.Failed).at(-1);
    expect(failed && failed.kind === AgentEventKind.Failed && failed.reason).toBe('Sign in to Feega to use Feega credits.');
    expect(t.launched).toEqual([]);
    t.chat.close();
  });

  it('never hands the account token to a provider that is not Feega', async () => {
    const t = setup({ ready: [AcpId.Claude], gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' } });

    await t.chat.start(AcpId.Claude);

    expect(t.launched).toEqual([ADAPTER_LAUNCH]);
    t.chat.close();
  });

  it('tells the panel the Feega balance and where to buy more when the list opens', async () => {
    const credits = { balance: 42, buyUrl: 'https://oh.test/app/settings/billing', enabled: true };
    const t = setup({ credits });

    t.chat.list();

    await eventually(() => t.sent.some((m) => m.kind === ToView.AiCredits));
    expect(t.sent.filter((m) => m.kind === ToView.AiCredits)).toEqual([{ kind: ToView.AiCredits, credits }]);
    t.chat.close();
  });

  it('shows Feega in the provider list once the balance answer says the models are on', async () => {
    const credits = { balance: 42, buyUrl: 'https://oh.test/app/settings/billing', enabled: true };
    const t = setup({ credits, feegaOnCredits: true });

    t.chat.list();

    await eventually(() => t.sent.some((m) => m.kind === ToView.AiCredits));
    const lists = t.sent.flatMap((m) => (m.kind === ToView.AiAgents ? [m.agents] : []));
    expect(lists.at(0)!.find((a) => a.id === AcpId.Feega)!.installed).toBe(false);
    expect(lists.at(-1)!.find((a) => a.id === AcpId.Feega)!.installed).toBe(true);
    t.chat.close();
  });

  it('reads the balance again when a Feega turn ends, and not after a turn of another provider', async () => {
    const credits = { balance: 9, buyUrl: 'https://oh.test/app/settings/billing', enabled: true };
    const t = setup({ ready: [AcpId.Feega, AcpId.OpenCode], signedIn: true, gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' }, credits });
    const balances = () => t.sent.filter((m) => m.kind === ToView.AiCredits).length;

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);
    await done(t, 1);
    const afterOther = balances();
    await t.chat.start(AcpId.Feega);
    await t.chat.send('echo', null);
    await done(t, 2);

    await eventually(() => balances() > afterOther);
    expect(afterOther).toBe(0);
    t.chat.close();
  });

  it('tells the panel the providers and the balance again when asked to refresh', async () => {
    const credits = { balance: 7, buyUrl: 'https://oh.test/app/settings/billing', enabled: true };
    const t = setup({ credits });

    t.chat.refreshProviders();

    await eventually(() => t.sent.some((m) => m.kind === ToView.AiCredits));
    expect(t.sent.map((m) => m.kind)).toEqual([ToView.AiAgents, ToView.AiCredits]);
    t.chat.close();
  });

  it('keeps the chat with the reason when the install fails, and connects on retry', async () => {
    const t = setup({ failing: 'Could not reach npm. Check your connection, then retry.' });

    await t.chat.start(AcpId.Claude);

    expect(t.opened).toEqual([]);
    expect(t.rows()).toMatchObject([{ id: 'chat-1', agent: AcpId.Claude }]);
    expect(t.snapshot()?.items).toEqual([{ kind: ItemKind.Error, text: 'Claude Code could not reach the network: check your connection and try again.\nCould not reach npm. Check your connection, then retry.' }]);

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

  it('keeps a message nobody answered yet after Feega is quit and reopened', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    void first.chat.send('slow 30000', null);
    await eventually(() => first.events().some((e) => e.kind === AgentEventKind.Text));
    first.chat.close();

    const second = setup({ saved: first.saved() });
    second.chat.list();

    const kinds = second.snapshot()?.items.map((i) => i.kind);
    expect(kinds).toContain(ItemKind.User);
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

    const second = setup({ root: first.root, flags: ['load'], saved: first.saved() });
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

  it('a chat halted by a stopped run is no longer running', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    void t.chat.send('wait', null);
    await eventually(() => t.rows()[0]?.running === true);

    await t.chat.halt('chat-1');

    expect(t.rows()[0]?.running).toBe(false);
    t.chat.close();
  });

  it('answers an open with the request id it came with', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    t.chat.open('chat-1', 'request-7');

    expect(t.snapshot()).toMatchObject({ chat: 'chat-1', request: 'request-7' });
    t.chat.close();
  });

  it('answers an open of a chat that is gone with its request id and no chat', async () => {
    const t = setup();

    await t.chat.open('nope', 'request-8');

    expect(t.snapshot()).toMatchObject({ chat: null, request: 'request-8' });
    t.chat.close();
  });

  it('tells a logged out agent how to sign in', async () => {
    const t = setup({ failing: 'Not authenticated. Please run /login' });

    await t.chat.start(AcpId.Claude);

    expect(t.snapshot()?.items).toEqual([{ kind: ItemKind.Error, text: 'Claude Code is not signed in: run `claude`, then /login, then try again.\nNot authenticated. Please run /login' }]);
    t.chat.close();
  });

  it('tells how to install an agent that is missing', async () => {
    const t = setup({ failing: 'spawn claude ENOENT' });

    await t.chat.start(AcpId.Claude);

    expect(t.snapshot()?.items).toEqual([{ kind: ItemKind.Error, text: 'Claude Code is not installed: install it with `npm i -g @anthropic-ai/claude-code` and try again.\nspawn claude ENOENT' }]);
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
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Text && e.text.endsWith('lo')));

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

    expect(t.raised).toEqual([{ kind: 'finished', chat: 'chat-1', agent: shown(t), title: `${shown(t)} finished`, text: `hello · ${basename(t.root)}` }]);
    t.chat.close();
  });

  it('raises one when an agent asks for permission and clears it once answered', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    void t.chat.send(`write ${t.root}/a.txt`, null);
    await eventually(() => t.raised.length === 1);
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission)!;
    expect(t.raised[0]).toEqual(expect.objectContaining({ kind: 'permission', chat: 'chat-1', title: `${shown(t)} needs permission to edit a file` }));

    t.chat.answer(ask.kind === AgentEventKind.Permission ? ask.id : '', null);

    expect(t.cleared).toEqual(['chat-1']);
    await done(t, 1);
    t.chat.close();
  });
});

describe('events for the phone', () => {
  it('names the agent and the chat, never the title taken from the prompt', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('hello secret-prompt', null);
    await done(t, 1);

    expect(t.phoned).toEqual([{ kind: PushKind.Finished, agent: shown(t), chat: 'chat-1' }]);
    expect(JSON.stringify(t.phoned)).not.toContain('secret-prompt');
    t.chat.close();
  });

  it('adds the title once the user named the chat', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    t.chat.rename('chat-1', 'Header work');
    await t.chat.send('hello', null);
    await done(t, 1);

    expect(t.phoned).toEqual([{ kind: PushKind.Finished, agent: shown(t), chat: 'chat-1', title: 'Header work' }]);
    t.chat.close();
  });

  it('sends an answer event when an agent asks for permission', async () => {
    const t = setup();

    await t.chat.start(AcpId.OpenCode);
    void t.chat.send(`write ${t.root}/a.txt`, null);
    await eventually(() => t.phoned.length === 1);

    expect(t.phoned[0]).toMatchObject({ kind: PushKind.Answer, agent: shown(t), chat: 'chat-1' });
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission)!;
    t.chat.answer(ask.kind === AgentEventKind.Permission ? ask.id : '', null);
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

  it('does not start the agent when the panel lists chats', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    first.chat.close();

    const t = setup({ saved: first.saved() });
    t.chat.list();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(t.opened).toHaveLength(0);
    t.chat.close();
  });

  it('does not start in the background an agent that opens its sign-in page just by starting', async () => {
    const t = setup();
    const held = t.chat.hold(AcpId.OpenCode);

    await t.chat.choices(held);
    await vi.waitFor(
      async () => {
        const out = await t.chat.choices(held);
        expect(out.ok && out.providers.find((p) => p.provider === AcpId.OpenCode)?.models.length).toBeGreaterThan(0);
      },
      { timeout: WAIT_MS }
    );

    expect(t.launched.map((launch) => launch.command)).not.toContain('grok');
    t.chat.close();
  });

  it('still offers the models of an agent that opens its sign-in page, once it was used', async () => {
    const t = setup();
    await t.chat.start(AcpId.Grok);
    const held = t.chat.hold(AcpId.OpenCode);
    const starts = () => t.launched.filter((launch) => launch.command === 'grok').length;
    const before = starts();

    const out = await t.chat.choices(held);

    expect(out.ok && out.providers.find((p) => p.provider === AcpId.Grok)?.models.length).toBeGreaterThan(0);
    expect(starts()).toBe(before);
    t.chat.close();
  });

  it('remembers the models from a chat for another project without starting the agent again', async () => {
    const store = memoryProbes();
    const first = setup({ models: store });
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('echo one', null);
    await done(first, 1);
    first.chat.close();
    const second = setup({ models: store });
    const out = await second.chat.choices(second.chat.hold(AcpId.OpenCode));

    expect(out.ok && out.providers.find((p) => p.provider === AcpId.OpenCode)?.models.length).toBeGreaterThan(0);
    expect(second.launched).toEqual([]);
    second.chat.close();
  });

  it('keeps the newer answer for the computer when this project has an old chat', async () => {
    const store = memoryProbes();
    const first = setup({ models: store });
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('echo one', null);
    await done(first, 1);
    first.chat.close();
    const old: ChatRecord = { id: 'old', agent: AcpId.OpenCode, title: 'Old', createdAt: 1, updatedAt: 2, sessionId: null, mode: null, modes: [], configs: [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'ancient', values: [{ id: 'ancient', name: 'Ancient', description: '' }] }], chosen: {}, items: [] };
    const t = setup({ models: store, saved: [old] });
    const out = await t.chat.choices(t.chat.hold(AcpId.OpenCode));
    const models = (out.ok && out.providers.find((p) => p.provider === AcpId.OpenCode)?.models.map((m) => m.id)) || [];

    expect(models).toEqual(expect.arrayContaining(['sonnet', 'haiku']));
    expect(models).not.toContain('ancient');
    t.chat.close();
  });

  it('checks the CLI when its version changes instead of reusing an old chat', async () => {
    const store = memoryProbes();
    store.save({ ready: { [AcpId.OpenCode]: { at: 1, configs: [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'fresh', values: [{ id: 'fresh', name: 'Fresh', description: '' }] }], version: 'old' } }, failed: {} });
    const old: ChatRecord = { id: 'old', agent: AcpId.OpenCode, title: 'Old', createdAt: 1, updatedAt: 2, sessionId: null, mode: null, modes: [], configs: [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'ancient', values: [{ id: 'ancient', name: 'Ancient', description: '' }] }], chosen: {}, items: [] };
    const t = setup({ models: store, saved: [old] });
    await t.chat.choices(t.chat.hold(AcpId.OpenCode));
    await vi.waitFor(() => expect(store.saved().ready[AcpId.OpenCode]?.configs.find((config) => config.id === 'model')?.values.map((value) => value.id)).toContain('sonnet'));
    const models = store.saved().ready[AcpId.OpenCode]?.configs.find((config) => config.id === 'model')?.values.map((value) => value.id) ?? [];

    expect(t.launched).toHaveLength(1);
    expect(models).not.toContain('ancient');
    expect(models).toEqual(expect.arrayContaining(['sonnet', 'haiku']));
    t.chat.close();
  });

  it('starts no check when two delegations name the model of a ready provider', async () => {
    const store = memoryProbes();
    const first = setup({ models: store, ready: [AcpId.Claude] });
    await first.chat.start(AcpId.Claude);
    await first.chat.send('echo one', null);
    await done(first, 1);
    first.chat.close();
    const t = setup({ models: store, ready: [AcpId.Claude] });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo two', null);
    await done(t, 1);
    const parent = t.rows()[0]!.id;
    const before = t.launched.length;
    const one = await t.chat.delegate({ from: parent, task: 'park', provider: AcpId.Claude, model: 'sonnet', isolation: Isolation.Project });
    const two = await t.chat.delegate({ from: parent, task: 'park', provider: AcpId.Claude, model: 'sonnet', isolation: Isolation.Project });

    expect(one.ok && two.ok).toBe(true);
    await eventually(() => t.launched.length >= before + 2);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(t.launched.length).toBe(before + 2);
    t.chat.close();
  });

  it('does not keep a check whose adapter is not downloaded as an answer', async () => {
    const store = memoryProbes();
    const t = setup({ models: store });
    const held = t.chat.hold(AcpId.OpenCode);
    await t.chat.choices(held);
    await new Promise((done) => setTimeout(done, 100));

    expect(store.saved().failed[AcpId.Claude]).toBeUndefined();
    expect(t.installs).toEqual([]);
    t.chat.close();
  });

  it('still starts an agent the person picked when its background check is stuck', async () => {
    const t = setup({
      open: (launch, deps) => (deps.probe ? new Promise(() => undefined) : openAcpAgent({ command: process.execPath, args: [FAKE] }, deps))
    });
    const held = t.chat.hold(AcpId.OpenCode);
    await t.chat.choices(held);
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo after stuck', null);
    await done(t, 1);

    expect(t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toContain('after stuck');
    t.chat.close();
  });

  it('starts a signed out agent once more when the window gets focus, even three times', async () => {
    const store = memoryProbes();
    const clock = { at: 0 };
    const first = setup({ flags: ['login'], ready: [AcpId.Claude], models: store, now: () => clock.at });
    const held = first.chat.hold(AcpId.Claude);
    await first.chat.choices(held);
    await vi.waitFor(() => expect(store.saved().failed[AcpId.Claude]?.state).toBe('signed out'));
    first.chat.close();
    clock.at = 5 * 60 * 60 * 1000;
    const second = setup({ flags: ['login'], ready: [AcpId.Claude], models: store, now: () => clock.at });
    const again = second.chat.hold(AcpId.Claude);
    await second.chat.choices(again);

    expect(second.launched).toEqual([]);
    second.chat.list(AiListReason.Focus);
    await vi.waitFor(() => expect(store.saved().failed[AcpId.Claude]?.retried).toBe(true));
    second.chat.list(AiListReason.Focus);
    second.chat.list(AiListReason.Focus);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(second.launched).toHaveLength(1);
    second.chat.close();
  });

  it('does not mark an agent as failing when its background check failed', async () => {
    const t = setup({
      open: (launch, deps) => (deps.probe ? Promise.reject(new Error('probe broke')) : openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)),
      models: memoryProbes()
    });
    const held = t.chat.hold(AcpId.OpenCode);
    await t.chat.choices(held);
    await vi.waitFor(async () => {
      const out = await t.chat.choices(held);
      expect(out.ok && out.providers.find((p) => p.provider === AcpId.OpenCode)?.unknown).toContain('probe broke');
    });
    t.chat.refreshProviders();
    const agents = t.sent.flatMap((m) => (m.kind === ToView.AiAgents ? [m.agents] : [])).at(-1) ?? [];
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo after failure', null);
    await done(t, 1);

    expect(agents.find((agent) => agent.id === AcpId.OpenCode)?.failing).toBe(false);
    t.chat.close();
  });

  it('does not start an agent that opens its sign-in page when its CLI was updated', async () => {
    const store = memoryProbes();
    const configs = [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'kept', values: [{ id: 'kept', name: 'Kept', description: '' }] }];
    store.save({ ready: { [AcpId.Grok]: { at: 1, configs, version: 'old' } }, failed: {} });
    const t = setup({ models: store });
    const held = t.chat.hold(AcpId.Grok);
    await t.chat.choices(held);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const out = await t.chat.choices(held);

    expect(t.launched.filter((launch) => launch.command.endsWith('grok'))).toEqual([]);
    expect(out.ok && out.providers.find((p) => p.provider === AcpId.Grok)?.models.map((m) => m.id)).toEqual(['kept']);
    t.chat.close();
  });

  it('says that an agent whose adapter is not downloaded needs a first chat', async () => {
    const t = setup({ models: memoryProbes() });
    const out = await t.chat.choices(t.chat.hold(AcpId.OpenCode));

    expect(out.ok && out.providers.find((p) => p.provider === AcpId.Claude)?.unknown).toBe('open a chat with it once');
    t.chat.close();
  });

  it('says why the models of an agent that opens its sign-in page are not known before its first use', async () => {
    const t = setup();

    const out = await t.chat.choices(t.chat.hold(AcpId.OpenCode));

    expect(out.ok && out.providers.find((p) => p.provider === AcpId.Grok)?.unknown).toContain('chat');
    t.chat.close();
  });

  it('connects the open chat on the first sign of intent, so the first send finds it ready', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    first.chat.close();

    const t = setup({ saved: first.saved() });
    t.chat.list();
    t.chat.wake();
    await eventually(() => t.opened.length === 1);
    await eventually(() => t.sent.some((m) => m.kind === ToView.AiState && m.state === AiState.Ready));

    await t.chat.send('echo warm', null);
    await done(t, 1);

    expect(t.opened).toHaveLength(1);
    t.chat.close();
  });

  it('starts the agent on send when nothing woke it', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    first.chat.close();

    const t = setup({ saved: first.saved() });
    t.chat.list();
    await t.chat.send('echo cold', null);
    await done(t, 1);

    expect(t.opened).toHaveLength(1);
    t.chat.close();
  });

  it('does not connect on wake when the agent is not installed', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    first.chat.close();
    const records = first.saved().map((r) => ({ ...r, agent: AcpId.Goose }));

    const t = setup({ saved: records });
    t.chat.list();
    t.chat.wake();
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

  it('does not close a chat while a background task is live, and closes it after the task ends', async () => {
    let emit: (event: AgentEvent) => void = () => undefined;
    let closed = 0;
    const t = setup({
      idleMs: 100,
      open: async (_launch, deps) => {
        emit = (event) => deps.emit(event);
        return {
          id: 's1',
          resumed: false,
          images: false,
          working: false,
          seen: () => 0,
          send: async () => {
            deps.emit({ kind: AgentEventKind.Tool, tool: { id: 'bg-1', title: 'sleep 30', kind: 'execute', status: ToolStatus.Done, diffs: [], command: 'sleep 30', background: true } });
            deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' });
          },
          cancel: async () => undefined,
          setMode: async () => undefined,
          setConfig: async () => undefined,
          answer: () => undefined,
          close: () => (closed += 1),
          stop: () => undefined
        };
      }
    });
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('start', null);
    await done(t, 1);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(closed).toBe(0);

    emit({ kind: AgentEventKind.Task, task: { id: 'bg-1', kind: TaskKind.Command, title: 'sleep 30', status: 'sleep 30', command: 'sleep 30', state: TaskState.Done } });
    await eventually(() => closed === 1);
    t.chat.close();
  });
});

describe('a pick made while the agent is warming', () => {
  const warming = async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('echo earlier', null);
    await done(first, 1);
    first.chat.close();

    const t = setup({ saved: first.saved() });
    t.chat.list();
    t.chat.wake();

    return t;
  };

  it('keeps the model picked before the session is up', async () => {
    const t = await warming();

    await t.chat.setConfig('model', 'haiku');

    expect(t.saved()[0]!.chosen.model).toBe('haiku');
    t.chat.close();
  });

  it('never replaces the transcript with one that lacks the message just sent', async () => {
    const t = await warming();

    const before = t.sent.length;
    await t.chat.send('echo now', null);

    const after = t.sent.slice(before).flatMap((m) => (m.kind === ToView.AiChat ? [m.items] : []));
    expect(after.filter((items) => !items.some((i) => i.kind === ItemKind.User && i.text === 'echo now'))).toEqual([]);
    t.chat.close();
  });

  it('keeps the mode picked before the session is up', async () => {
    const t = await warming();

    await t.chat.setMode('plan');

    expect(t.saved()[0]!.mode).toBe('plan');
    t.chat.close();
  });

  it('switches the provider picked before the session is up, and sends to it', async () => {
    const t = await warming();

    const switching = t.chat.switchAgent(AcpId.Grok);
    const sending = t.chat.send('echo now', null);
    await Promise.all([switching, sending]);

    expect(t.saved()[0]!.agent).toBe(AcpId.Grok);
    expect(t.launched.at(-1)?.command).toBe('grok');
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

const guardOf = (limits: Limits): SpendGuard => spendGuard({ limits: () => limits, now: () => Date.parse('2026-12-20T10:00:00Z'), load: () => undefined, save: () => undefined });

const noticesOf = (t: ReturnType<typeof setup>) => t.events().flatMap((e) => (e.kind === AgentEventKind.Notice ? [e.text] : []));

describe('spending caps', () => {
  it('pauses an agent past its daily runs and shows a notice', async () => {
    const t = setup({ spend: guardOf({ ...NO_LIMITS, agents: { [AcpId.OpenCode]: { runs: 1 } } }) });
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null);
    await done(t, 1);
    const second = await t.chat.send('echo again', null);

    expect(second).toEqual({ error: expect.stringMatching(/Daily cap reached.*1 of 1 runs/) });
    expect(noticesOf(t)).toHaveLength(1);
    expect(t.events().filter((e) => e.kind === AgentEventKind.Done)).toHaveLength(1);
    t.chat.close();
  });

  it('stops counting against an agent that has no cap', async () => {
    const t = setup({ spend: guardOf({ ...NO_LIMITS, agents: { other: { runs: 1 } } }) });
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo', null);
    await t.chat.send('echo', null);

    expect(noticesOf(t)).toEqual([]);
    t.chat.close();
  });

  it('shows a notice when a turn spends more tokens than the project cap', async () => {
    const t = setup({ spend: guardOf({ ...NO_LIMITS, project: { tokens: 50_000 } }) });
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('usage', null);

    expect(noticesOf(t)).toEqual([expect.stringMatching(/the project used 53000 of 50000 tokens/)]);
    expect(await t.chat.send('echo', null)).toEqual({ error: expect.stringMatching(/Daily cap reached/) });
    t.chat.close();
  });
});

describe('approvals', () => {
  const asked = (t: ReturnType<typeof setup>) => t.events().some((e) => e.kind === AgentEventKind.Permission);

  it('lists a permission the agent is waiting on, with the options it offered', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    void t.chat.send(`write ${join(t.root, 'a.txt')}`, null);
    await eventually(() => asked(t));

    expect(t.chat.approvals()).toEqual([expect.objectContaining({ chat: 'chat-1', agent: AcpId.OpenCode, allowId: 'allow', denyId: 'reject' })]);
    t.chat.close();
  });

  it('tells the policy when the runner started in its own auto mode, and shows the policy again', async () => {
    runnerAutos = 0;
    const t = setup({ flags: ['auto-start'] });
    await t.chat.start(AcpId.OpenCode);

    expect(runnerAutos).toBe(1);
    expect(t.sent.some((m) => m.kind === ToView.AiPolicy)).toBe(true);
    t.chat.close();
  });

  it('denies a permission nobody answered in time, says so, and stops listing it', async () => {
    const t = setup({ approvalMs: 60 });
    await t.chat.start(AcpId.OpenCode);

    void t.chat.send(`write ${join(t.root, 'a.txt')}`, null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Text && e.text === 'denied'));

    expect(noticesOf(t)).toEqual([expect.stringMatching(/expired.*denied/i)]);
    expect(t.chat.approvals()).toEqual([]);
    expect(readFileSync(join(t.root, 'a.txt'), 'utf8')).toBe('x');
    t.chat.close();
  });

  it('lists a chat as waiting while a permission is unanswered, and not after', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    void t.chat.send(`write ${join(t.root, 'a.txt')}`, null);
    await eventually(() => asked(t));
    expect(t.rows()[0]).toMatchObject({ waiting: true });
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission);
    if (ask?.kind === AgentEventKind.Permission) {
      t.chat.answer(ask.id, 'allow');
    }
    await done(t, 1);

    expect(t.rows()[0]).toMatchObject({ waiting: false });
    t.chat.close();
  });

  it('does not deny what the user allowed before the time ran out', async () => {
    const t = setup({ approvalMs: 200 });
    await t.chat.start(AcpId.OpenCode);

    void t.chat.send(`write ${join(t.root, 'a.txt')}`, null);
    await eventually(() => asked(t));
    const ask = t.events().find((e) => e.kind === AgentEventKind.Permission);
    if (ask?.kind === AgentEventKind.Permission) {
      t.chat.answer(ask.id, 'allow');
    }
    await done(t, 1);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(noticesOf(t)).toEqual([]);
    expect(t.chat.approvals()).toEqual([]);
    t.chat.close();
  });
});

describe('importing a conversation', () => {
  const HISTORY = [
    { kind: ItemKind.User as const, text: 'Shrink the hero', context: null },
    { kind: ItemKind.Agent as const, text: 'Done.' }
  ];

  it('continues an imported chat in a copy of the old session and shows its history', async () => {
    const t = setup({ flags: ['fork'] });

    await t.chat.importChat({ agent: AcpId.OpenCode, title: 'Hero', items: HISTORY, session: 'old-session', from: null });

    expect(t.opened).toEqual(['old-session']);
    expect(t.saved()[0]?.sessionId).toBe('forked-session');
    expect(t.snapshot()?.items).toEqual(HISTORY);
    expect(t.rows()[0]?.title).toBe('Hero');
    t.chat.close();
  });

  it('reopens an imported chat on its own copy, never on the old session', async () => {
    const first = setup({ flags: ['fork', 'load'] });
    await first.chat.importChat({ agent: AcpId.OpenCode, title: 'Hero', items: HISTORY, session: 'old-session', from: null });
    first.chat.close();

    const second = setup({ root: first.root, flags: ['fork', 'load'], saved: first.saved() });
    second.chat.list();
    await second.chat.send('again', null);

    expect(second.opened).toEqual(['forked-session']);
    second.chat.close();
  });

  it('falls back to the summary when the agent cannot load the session', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const t = setup({ flags: [`log=${log}`] });
    await t.chat.importChat({ agent: AcpId.OpenCode, title: 'Hero', items: HISTORY, session: 'old-session', from: null });

    await t.chat.send('keep going', null);
    await done(t, 1);

    const last = readFileSync(log, 'utf8').trim().split('\n').at(-1)!;
    expect(last).toContain('User: Shrink the hero');
    expect(last).toContain('keep going');
    t.chat.close();
  });

  it('starts a new session with the summary of a pasted transcript', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const t = setup({ flags: ['load', `log=${log}`] });
    await t.chat.importChat({ agent: AcpId.OpenCode, title: 'Pasted', items: HISTORY, session: null, from: 'ChatGPT' });

    await t.chat.send('keep going', null);
    await done(t, 1);

    const last = readFileSync(log, 'utf8').trim().split('\n').at(-1)!;
    expect(t.opened).toEqual([null]);
    expect(last).toContain('This chat continues a conversation held with ChatGPT');
    expect(last.indexOf('</earlier_conversation>')).toBeGreaterThan(last.indexOf('Shrink the hero'));
    expect(last.indexOf('keep going')).toBeGreaterThan(last.indexOf('Answer the new message below.'));
    expect(last).toContain('User: Shrink the hero');
    t.chat.close();
  });

  it('keeps the imported chat across a restart', async () => {
    const first = setup({ flags: ['load'] });
    await first.chat.importChat({ agent: AcpId.OpenCode, title: 'Hero', items: HISTORY, session: 'old-session', from: null });
    first.chat.close();

    const second = setup({ flags: ['load'], saved: first.saved() });
    second.chat.list();

    expect(second.rows().map((row) => row.title)).toEqual(['Hero']);
  });
});

describe('adopting a conversation from the phone', () => {
  const ITEMS = [
    { role: 'user' as const, text: 'Shrink the hero', mid: 'm1' },
    { role: 'agent' as const, text: 'Done.' }
  ];

  it('makes one chat with the items and runs no prompt', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const t = setup({ flags: [`log=${log}`] });

    const id = t.chat.adopt(AcpId.OpenCode, ITEMS, 'phone-1');

    expect(t.rows()).toHaveLength(1);
    expect(t.rows()[0]).toMatchObject({ id, title: 'Shrink the hero' });
    expect(t.snapshot()?.items).toMatchObject([
      { kind: ItemKind.User, text: 'Shrink the hero', mids: ['m1'] },
      { kind: ItemKind.Agent, text: 'Done.' }
    ]);
    expect(existsSync(log)).toBe(false);
    expect(t.events().some((e) => e.kind === AgentEventKind.Text)).toBe(false);
    t.chat.close();
  });

  it('leaves the chat open on screen as it is', async () => {
    const t = setup();
    const open = await t.chat.start(AcpId.OpenCode);

    const id = t.chat.adopt(AcpId.OpenCode, ITEMS, 'req-1');

    expect(id).not.toBe(open);
    expect(t.chat.activeId()).toBe(open);
    t.chat.close();
  });

  it('returns the same chat when adopted again with the same mid', async () => {
    const t = setup();

    const first = t.chat.adopt(AcpId.OpenCode, ITEMS, 'phone-1');
    const second = t.chat.adopt(AcpId.OpenCode, ITEMS, 'phone-2');

    expect(second).toBe(first);
    expect(t.rows()).toHaveLength(1);
    t.chat.close();
  });

  it('keeps what came after when the first delivery was repeated without its chat', async () => {
    const t = setup();
    const later = [...ITEMS, { role: 'user' as const, text: 'Now the footer', mid: 'm2' }, { role: 'agent' as const, text: 'Footer done.' }];

    const first = t.chat.adopt(AcpId.Feega, ITEMS, 'phone-1');
    const second = t.chat.adopt(AcpId.Feega, later, 'phone-2');

    expect(second).toBe(first);
    expect(t.snapshot()?.items.map((item) => (item as { text: string }).text)).toEqual(['Shrink the hero', 'Done.', 'Now the footer', 'Footer done.']);
    t.chat.close();
  });

  it('hands the earlier conversation to the agent on the next send', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const t = setup({ flags: [`log=${log}`] });

    const id = t.chat.adopt(AcpId.OpenCode, ITEMS, 'phone-1');
    await t.chat.send('keep going', null, [], id);
    await done(t, 1);

    const last = readFileSync(log, 'utf8').trim().split('\n').at(-1)!;
    expect(last).toContain('Shrink the hero');
    expect(last).toContain('keep going');
    t.chat.close();
  });

  it('appends to an existing Feega chat, skips held mids, and hands turns on next send', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const t = setup({ flags: [`log=${log}`], ready: [AcpId.Feega], signedIn: true, gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' } });
    const existing = t.chat.adopt(AcpId.Feega, ITEMS, 'phone-1');
    const more = [
      ...ITEMS,
      { role: 'user' as const, text: 'Make it green', mid: 'm2' },
      { role: 'agent' as const, text: 'Green now.' }
    ];

    const returned = t.chat.adopt(AcpId.Feega, more, 'phone-2', undefined, existing);

    expect(returned).toBe(existing);
    expect(t.rows()).toHaveLength(1);
    expect(t.snapshot()?.items).toMatchObject([
      { kind: ItemKind.User, text: 'Shrink the hero', mids: ['m1'] },
      { kind: ItemKind.Agent, text: 'Done.' },
      { kind: ItemKind.User, text: 'Make it green', mids: ['m2'] },
      { kind: ItemKind.Agent, text: 'Green now.' }
    ]);

    const repeated = t.chat.adopt(AcpId.Feega, more, 'phone-3', undefined, existing);
    expect(repeated).toBe(existing);
    expect(t.snapshot()?.items).toHaveLength(4);

    await t.chat.send('now add border', null, [], existing);
    await done(t, 1);

    const last = readFileSync(log, 'utf8').trim().split('\n').at(-1)!;
    expect(last).toContain('Make it green');
    expect(last).toContain('now add border');
    t.chat.close();
  });

  it('adds the answers after the turn that is running, not in the middle of it', async () => {
    const t = setup({ ready: [AcpId.Feega], signedIn: true, gateway: { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' } });
    const id = t.chat.adopt(AcpId.Feega, ITEMS, 'phone-1');
    void t.chat.send('slow 300', null, [], id);
    await vi.waitFor(() => expect(t.rows()[0].running).toBe(true));

    t.chat.adopt(AcpId.Feega, [{ role: 'user', text: 'Late', mid: 'm9' }, { role: 'agent', text: 'Late answer.' }], 'phone-2', undefined, id);
    expect(JSON.stringify(t.snapshot()?.items)).not.toContain('Late');

    await vi.waitFor(() => expect(t.snapshot()?.items.slice(-2)).toMatchObject([{ kind: ItemKind.User, text: 'Late' }, { kind: ItemKind.Agent, text: 'Late answer.' }]), { timeout: 5000 });
    t.chat.close();
  });

  it('falls back to a new chat when target chat is unknown or not Feega', async () => {
    const t = setup();
    const other = (await t.chat.start(AcpId.OpenCode))!;

    const fromUnknown = t.chat.adopt(AcpId.Feega, ITEMS, 'phone-1', undefined, 'missing-chat');
    const fromOther = t.chat.adopt(
      AcpId.Feega,
      [{ role: 'user', text: 'Next', mid: 'm2' }, { role: 'agent', text: 'Sure.' }],
      'phone-2',
      undefined,
      other ?? undefined
    );

    expect(fromUnknown).not.toBe('missing-chat');
    expect(fromOther).not.toBe(other);
    expect(t.rows()).toHaveLength(3);
    t.chat.close();
  });
});

describe('loading models for held and switched providers', () => {
  it('installs and connects an adapted agent on wake so its models arrive', async () => {
    const t = setup();
    const id = t.chat.hold(AcpId.Claude);

    t.chat.wake(id);
    await eventually(() => t.installs.includes(AcpId.Claude));
    t.finish();
    await eventually(() => t.sent.some((m) => m.kind === ToView.AiEvent && m.chat === id && m.event.kind === AgentEventKind.Config));

    expect(t.opened).toHaveLength(1);
    t.chat.close();
  });

  it('wakes a specific held chat by id and emits its models', async () => {
    const t = setup();
    const first = t.chat.hold(AcpId.OpenCode);
    t.chat.hold(AcpId.Grok);

    t.chat.wake(first);
    await eventually(() => t.sent.some((m) => m.kind === ToView.AiEvent && m.chat === first && m.event.kind === AgentEventKind.Config));

    expect(t.launched.at(-1)?.command).toBe('opencode');
    t.chat.close();
  });

  it('connects the new provider after switchAgent mid-chat so its models load', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo earlier', null);
    await done(t, 1);

    const before = t.sent.length;
    await t.chat.switchAgent(AcpId.Grok);
    await eventually(() => t.sent.slice(before).some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Config));

    expect(t.launched.at(-1)?.command).toBe('grok');
    t.chat.close();
  });
});

describe('an answer cut off by a restart', () => {
  const PICTURE = { mimeType: 'image/png', data: 'aGVsbG8=' };

  const cutOff = async (text = 'slow 30000') => {
    const first = setup({ flags: ['images'] });
    await first.chat.start(AcpId.OpenCode);
    void first.chat.send(text, 'the title', [PICTURE]);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    const saved = structuredClone(first.saved());
    first.chat.close();

    return { saved, imagesDir: first.imagesDir };
  };
  const asked = (t: ReturnType<typeof setup>) => t.saved()[0]!.items.filter((item) => item.kind === ItemKind.User);
  const offers = (t: ReturnType<typeof setup>) => cutOffAsk(t.saved()[0]!.items) !== null;

  it('says so when the agent ended with the editor, and sends nothing by itself', async () => {
    const t = setup(await cutOff());
    await t.chat.reattach();
    t.chat.list();

    expect(t.saved()[0]!.items.at(-1)).toMatchObject({ kind: ItemKind.Note, text: expect.stringMatching(/interrupted/i) });
    expect(offers(t)).toBe(true);
    expect(asked(t)).toHaveLength(1);
    expect(t.opened).toEqual([]);
    t.chat.close();
  });

  it('sends the same message once, picture included, when the person asks twice', async () => {
    const { saved, imagesDir } = await cutOff();
    saved[0]!.items = saved[0]!.items.map((item) => (item.kind === ItemKind.User ? { ...item, text: 'echo' } : item));
    const t = setup({ saved, imagesDir, flags: ['images'] });
    await t.chat.reattach();

    await Promise.all([t.chat.retry(), t.chat.retry()]);
    await done(t, 1);

    const [before, again, ...more] = asked(t);
    expect(more).toEqual([]);
    expect(again).toEqual(before);
    expect(again).toMatchObject({ context: 'the title', images: [{ mimeType: PICTURE.mimeType }] });
    expect(offers(t)).toBe(false);
    t.chat.close();
  });

  it('says nothing about an answer that had ended', async () => {
    const first = setup();
    await first.chat.start(AcpId.OpenCode);
    await first.chat.send('echo', null);
    await done(first, 1);
    const saved = structuredClone(first.saved());
    first.chat.close();

    const t = setup({ saved });
    await t.chat.reattach();

    expect(t.saved()[0]!.items.some((item) => item.kind === ItemKind.Note)).toBe(false);
    t.chat.close();
  });
});

describe('undo under a turn', () => {
  it('keeps what the files the agent wrote held, under the message that asked', async () => {
    const t = setup();
    writeFileSync(join(t.root, 'page.html'), '<h1>Mine</h1>');

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('disk page.html', null);
    await done(t, 1);
    t.chat.close();

    const asked = t.saved()[0]!.items.find((item) => item.kind === ItemKind.User);
    const id = asked?.kind === ItemKind.User ? asked.takeBack! : '';
    expect(await readUndo(t.root, id)).toMatchObject([{ path: 'page.html', before: '<h1>Mine</h1>' }]);
  });
});

describe('the turn record a message points to', () => {
  async function turned() {
    const t = setup();
    writeFileSync(join(t.root, 'page.html'), '<h1>Mine</h1>');
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('disk page.html', null);
    await done(t, 1);
    const [record] = t.saved();
    const asked = record!.items.find((item) => item.kind === ItemKind.User);

    return { t, chat: record!.id, id: asked?.kind === ItemKind.User ? asked.takeBack! : '' };
  }

  it('is the only one that message can apply', async () => {
    const { t, chat } = await turned();
    await keepUndo(t.root, 'a-proposal', [{ path: 'page.html', before: 'x', after: 'y' }], null);
    const apply = vi.fn();

    expect(await t.chat.takeBack(chat, 'a-proposal', apply)).toBeNull();
    expect(apply).not.toHaveBeenCalled();
    expect(await readUndo(t.root, 'a-proposal')).not.toBeNull();
    t.chat.close();
  });

  it('is taken back once, however fast the button is pressed', async () => {
    const { t, chat, id } = await turned();
    const apply = vi.fn(async () => ({ ok: true as const }));

    await Promise.all([t.chat.takeBack(chat, id, apply), t.chat.takeBack(chat, id, apply)]);

    expect(apply).toHaveBeenCalledTimes(1);
    expect(await readUndo(t.root, id)).toBeNull();
    t.chat.close();
  });

  it('says so in the chat when it is gone', async () => {
    const { t, chat, id } = await turned();
    await dropUndo(t.root, id);

    expect(await t.chat.takeBack(chat, id, vi.fn())).toMatchObject({ ok: false });
    expect(t.saved()[0]!.items.at(-1)).toMatchObject({ kind: ItemKind.Note, text: 'This turn can no longer be undone.' });
    t.chat.close();
  });

  it('says a refusal once, however often it is pressed', async () => {
    const { t, chat, id } = await turned();
    const refuse = async () => ({ ok: false as const, reason: 'page.html changed since. Nothing was put back.' });

    await t.chat.takeBack(chat, id, refuse);
    await t.chat.takeBack(chat, id, refuse);

    expect(t.saved()[0]!.items.filter((item) => item.kind === ItemKind.Note)).toHaveLength(1);
    t.chat.close();
  });

  it('is dropped with its chat', async () => {
    const { t, chat, id } = await turned();

    await t.chat.remove(chat);

    expect(await readUndo(t.root, id)).toBeNull();
    t.chat.close();
  });
});

describe('the design check at the end of a turn', () => {
  const invented = { kind: FindingKind.Scale, file: 'src/a.svelte', line: 3, col: 5, literal: '17px', text: '17px', context: 'padding: 17px;', replacement: 'var(--spacing-4)', message: '17px is not from the design system: use var(--spacing-4)' };
  const asked = (t: ReturnType<typeof setup>) => t.saved()[0]!.items.filter((item) => item.kind === ItemKind.User) as { text: string }[];
  const proposals = () => {
    const resume = vi.fn(async () => undefined);
    const explain = vi.fn(async () => undefined);

    return { resume, explain, write: async () => WriteRoute.Direct, read: async () => null, settle: async () => ({ proposal: 'p1', changes: [] }) };
  };

  it('hands the agent the list once and keeps its reply on the proposal', async () => {
    const check = vi.fn(async () => [invented]);
    const propose = proposals();
    const t = setup({ check, propose });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);

    expect(asked(t)).toHaveLength(2);
    expect(asked(t)[1]!.text).toContain('src/a.svelte:3');
    expect(check).toHaveBeenCalledTimes(2);
    expect(propose.resume).toHaveBeenCalledWith('chat-1', 'p1', expect.any(String));
    expect(propose.explain).toHaveBeenCalledWith('p1', [invented], expect.any(String), expect.any(String));
  });

  it('asks nothing when the turn holds', async () => {
    const t = setup({ check: async () => [], propose: proposals() });

    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('echo', null);

    expect(asked(t)).toHaveLength(1);
  });
});

describe('the record of a turn', () => {
  it('keeps how it ran and what the user did after, never what was said', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    await t.chat.send('usage', null);
    await done(t, 1);
    await t.chat.setConfig('model', 'haiku');

    expect(t.turns()).toEqual([{ chat: 'chat-1', provider: AcpId.OpenCode, model: 'sonnet', effort: 'medium', helper: false, context: 53000, ms: expect.any(Number), end: TurnEnd.Done, verdict: TurnVerdict.Switched }]);

    const sending = t.chat.send('wait', null);
    await eventually(() => t.rows()[0]?.running === true);
    await new Promise((resolve) => setTimeout(resolve, SLOW_DISK_MS));
    await t.chat.cancel();
    await sending;

    expect(t.turns()[1]).toMatchObject({ model: 'haiku', end: TurnEnd.Stopped });
    expect(JSON.stringify(t.turns())).not.toMatch(/wait|a\.txt/);
    t.chat.close();
  });
});

describe('old Cloud chats started with an own account', () => {
  const GATEWAY = { url: 'https://oh.test/api/v1/ai', token: 'jwt-123' };

  it.each([AcpId.Claude, AcpId.Codex, AcpId.OpenCode])('opens a %s chat with its history and continues on Feega with no error', async (savedAgent) => {
    const saved: ChatRecord = {
      id: `old-${savedAgent}`,
      agent: savedAgent,
      title: 'Old chat',
      createdAt: 1,
      updatedAt: 2,
      sessionId: `sess-${savedAgent}`,
      mode: null,
      modes: [],
      configs: [],
      chosen: {},
      items: [
        { kind: ItemKind.User, text: 'hello before', context: null },
        { kind: ItemKind.Agent, text: 'hi before' }
      ]
    };
    const t = setup({ cloud: true, signedIn: true, gateway: GATEWAY, ready: [AcpId.Feega], credits: { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true }, saved: [saved] });

    t.chat.list();
    t.chat.open(saved.id);

    const opened = [...t.sent].reverse().find((m) => m.kind === ToView.AiChat && m.chat === saved.id);
    expect(opened && opened.kind === ToView.AiChat ? opened.items.map((item) => item.kind === ItemKind.User || item.kind === ItemKind.Agent ? item.text : '') : []).toEqual(['hello before', 'hi before']);
    expect(opened && opened.kind === ToView.AiChat ? opened.agent : null).toBe(AcpId.Feega);

    await t.chat.send('continue now', null);
    await done(t, 1);

    expect(t.chat.rows().find((row) => row.id === saved.id)?.agent).toBe(AcpId.Feega);
    const errors = t.sent.filter((m) => m.kind === ToView.AiEvent && m.chat === saved.id && m.event.kind === AgentEventKind.Failed);
    expect(errors).toEqual([]);
    const asks = t.sent.filter((m) => m.kind === ToView.AiEvent && m.chat === saved.id && m.event.kind === AgentEventKind.Permission);
    expect(asks).toEqual([]);
    t.chat.close();
  });

  it('imports a computer chat with an external session onto Feega without forking it', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ai-chat-log-')), 'prompts.jsonl');
    const history = [
      { kind: ItemKind.User as const, text: 'Shrink the hero', context: null },
      { kind: ItemKind.Agent as const, text: 'Done.' }
    ];
    const t = setup({ flags: ['fork', `log=${log}`], cloud: true, signedIn: true, gateway: GATEWAY, ready: [AcpId.Feega], credits: { balance: 100, buyUrl: 'https://oh.test/buy', enabled: true } });

    await t.chat.importChat({ agent: AcpId.Claude, title: 'Hero', items: history, session: 'old-session', from: null });
    await t.chat.send('keep going', null);
    await done(t, 1);

    expect(t.opened).toEqual([null]);
    expect(t.rows()[0]?.agent).toBe(AcpId.Feega);
    const last = readFileSync(log, 'utf8').trim().split('\n').at(-1)!;
    expect(last).toContain('User: Shrink the hero');
    expect(last).toContain('keep going');
    t.chat.close();
  });
});

describe('permit', () => {
  it('resolves true when allowed and does not forward to the live agent', async () => {
    const forwarded: [string, string | null][] = [];
    const t = setup({
      open: async (_launch, deps) => ({
        id: 's1',
        resumed: false,
        images: false,
        working: false,
        seen: () => 0,
        modes: [],
        mode: null,
        configs: [],
        send: async () => void deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' }),
        cancel: async () => undefined,
        setMode: async () => undefined,
        setConfig: async () => undefined,
        answer: (id, optionId) => void forwarded.push([id, optionId]),
        close: () => undefined,
        stop: () => undefined
      })
    });
    const chatId = await t.chat.start(AcpId.OpenCode);
    const asking = t.chat.permit(chatId!, 'Look in other?');
    const event = t.events().findLast((e) => e.kind === AgentEventKind.Permission);
    expect(event?.kind).toBe(AgentEventKind.Permission);
    if (event?.kind !== AgentEventKind.Permission) {
      throw new Error('missing permission event');
    }
    expect(event.id.startsWith('permit-')).toBe(true);
    expect(event.options).toEqual([
      { id: 'yes', name: 'Allow', allows: true },
      { id: 'no', name: 'Not now', allows: false }
    ]);
    t.chat.answer(event.id, 'yes', chatId!);
    expect(await asking).toBe(true);
    expect(forwarded).toEqual([]);
    t.chat.close();
  });

  it('resolves false when denied', async () => {
    const t = setup();
    const chatId = t.chat.hold(AcpId.OpenCode);
    const asking = t.chat.permit(chatId, 'Look in other?');
    const event = t.events().findLast((e) => e.kind === AgentEventKind.Permission);
    if (event?.kind !== AgentEventKind.Permission) {
      throw new Error('missing permission event');
    }
    t.chat.answer(event.id, 'no', chatId);
    expect(await asking).toBe(false);
    t.chat.close();
  });

  it('resolves false when the approval expires', async () => {
    const t = setup({ approvalMs: 30 });
    const chatId = t.chat.hold(AcpId.OpenCode);
    const asking = t.chat.permit(chatId, 'Look in other?');
    expect(await asking).toBe(false);
    t.chat.close();
  });

  it('resolves false and closes the card when the turn ends or stops', async () => {
    let emit: ((event: { kind: AgentEventKind; reason?: string }) => void) | null = null;
    let finishSend: () => void = () => undefined;
    let sent = false;
    const t = setup({
      open: async (_launch, deps) => {
        emit = (event) => deps.emit(event as never);
        return {
          id: 's1',
          resumed: false,
          images: false,
          working: false,
          seen: () => 0,
          modes: [],
          mode: null,
          configs: [],
          send: async () => new Promise<void>((resolve) => {
            finishSend = resolve;
            sent = true;
          }),
          cancel: async () => {
            emit?.({ kind: AgentEventKind.Done, reason: 'cancelled' });
            finishSend();
          },
          setMode: async () => undefined,
          setConfig: async () => undefined,
          answer: () => undefined,
          close: () => undefined,
          stop: () => undefined
        };
      }
    });
    const chatId = await t.chat.start(AcpId.OpenCode);
    const sending = t.chat.send('hello', null, [], chatId!);
    await eventually(() => sent);
    const asking = t.chat.permit(chatId!, 'Look in other?');
    await t.chat.cancel(chatId!);
    expect(await asking).toBe(false);
    await sending;
    const items = t.chat.transcripts.of(chatId!)?.items ?? [];
    const card = items.find((item) => item.kind === ItemKind.Permission);
    expect(card).toBeUndefined();
    t.chat.close();
  });

  it('asks even when the approval policy is Auto', async () => {
    const t = setup({ policy: Policy.Auto });
    const chatId = t.chat.hold(AcpId.OpenCode);
    const asking = t.chat.permit(chatId, 'Look in other?');
    const event = t.events().findLast((e) => e.kind === AgentEventKind.Permission);
    expect(event?.kind).toBe(AgentEventKind.Permission);
    if (event?.kind !== AgentEventKind.Permission) {
      throw new Error('missing permission event');
    }
    t.chat.answer(event.id, 'yes', chatId);
    expect(await asking).toBe(true);
    t.chat.close();
  });

  it('returns false for an unknown chat', async () => {
    const t = setup();
    expect(await t.chat.permit('missing-chat', 'Look in other?')).toBe(false);
    t.chat.close();
  });
});

describe('two owners on one machine', () => {
  it('sends a message with no chat to the sender own new chat, never to the active chat of another owner', async () => {
    const t = setup();
    const ada = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'ada'))!;
    await t.chat.send('echo from ada', null, [], ada);
    await done(t, 1);

    await t.chat.send('echo from bo', null, [], undefined, undefined, undefined, undefined, undefined, 'bo');
    await done(t, 2);

    const bo = t.rows().find((row) => row.author === 'bo');
    expect(bo?.id).toBeTruthy();
    expect(bo?.id).not.toBe(ada);
    expect(JSON.stringify(t.chat.transcripts.of(ada)?.items)).not.toContain('echo from bo');
    expect(t.chat.transcripts.of(bo!.id)?.items).toMatchObject([{ kind: ItemKind.User, text: 'echo from bo' }, { kind: ItemKind.Agent }]);
    t.chat.close();
  });

  it('sends a message with no chat to the sender own latest chat when another owner chat was active', async () => {
    const t = setup();
    const ada = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'ada'))!;
    const bo = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'bo'))!;
    await t.chat.send('echo from bo', null, [], bo);
    await done(t, 1);
    t.chat.open(ada);

    await t.chat.send('echo more from bo', null, [], undefined, undefined, undefined, undefined, undefined, 'bo');
    await done(t, 2);

    expect(JSON.stringify(t.chat.transcripts.of(ada)?.items)).not.toContain('echo more from bo');
    expect(JSON.stringify(t.chat.transcripts.of(bo)?.items)).toContain('echo more from bo');
    expect(t.rows().filter((row) => row.author === 'bo')).toHaveLength(1);
    t.chat.close();
  });

  it('does nothing when someone with no chat cancels or answers', async () => {
    const t = setup();
    const ada = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'ada'))!;
    void t.chat.send('wait', null, [], ada);
    await eventually(() => t.rows().find((row) => row.id === ada)?.running === true);

    await t.chat.cancel(undefined, 'bo');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(t.rows().find((row) => row.id === ada)?.running).toBe(true);
    await t.chat.cancel(ada);
    await done(t, 1);
    t.chat.close();

    const asked = setup();
    const own = (await asked.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'ada'))!;
    void asked.chat.send(`write ${asked.root}/a.txt`, null, [], own);
    await eventually(() => asked.events().some((event) => event.kind === AgentEventKind.Permission));
    const ask = asked.events().find((event) => event.kind === AgentEventKind.Permission)!;
    const id = ask.kind === AgentEventKind.Permission ? ask.id : '';

    asked.chat.answer(id, 'allow', undefined, 'bo');
    asked.chat.answer(id, 'allow', own, 'bo');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(asked.rows()[0]).toMatchObject({ waiting: true });
    expect(asked.chat.approvals()).toMatchObject([{ chat: own }]);

    asked.chat.answer(id, 'allow', undefined, 'ada');
    await done(asked, 1);
    expect(asked.rows()[0]).toMatchObject({ waiting: false });
    asked.chat.close();
  });

  it('keeps a chat picture to its author and answers a lookup only for the chat author', async () => {
    const t = setup({ flags: ['images'], keeper: 'ada' });
    const ada = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'ada'))!;
    const bo = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'bo'))!;
    await t.chat.send('hello', null, [PNG], ada);
    await done(t, 1);
    const ref = userOf(t.chat.transcripts.of(ada)!.items)!.images![0]!;
    expect(t.sent.find((message) => message.kind === ToView.AiImageData && message.chat === ada)).toMatchObject({ kind: ToView.AiImageData, chat: ada, data: PNG.data });
    expect(t.sent.find((message) => message.kind === ToView.AiImageData && message.chat === bo)).toBeUndefined();

    t.sent.length = 0;
    await t.chat.image(ref, 'bo');
    expect(t.sent.find((message) => message.kind === ToView.AiImageData)).toBeUndefined();
    expect(t.sent.find((message) => message.kind === ToView.AiImageMissing)).toEqual({ kind: ToView.AiImageMissing, hash: ref.hash, for: 'bo' });

    t.sent.length = 0;
    await t.chat.image(ref, 'ada');
    expect(t.sent.find((message) => message.kind === ToView.AiImageData)).toMatchObject({ chat: ada, data: PNG.data });
    t.chat.close();
  });

  it('never reuses the phone draft of another owner', () => {
    const t = setup();
    const ada = t.chat.hold(AcpId.OpenCode, null, 'phone-1', undefined, StartKind.Opening, 'ada');
    const bo = t.chat.hold(AcpId.OpenCode, null, 'phone-2', undefined, StartKind.Opening, 'bo');

    expect(bo).not.toBe(ada);
    expect(t.chat.hold(AcpId.OpenCode, null, 'phone-3', undefined, StartKind.Opening, 'bo')).toBe(bo);
    expect(t.chat.hold(AcpId.OpenCode, null, 'phone-4', undefined, StartKind.Opening, 'ada')).toBe(ada);
    t.chat.close();
  });

  it('records the author before the first event of a new chat', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ai-chat-first-event-'));
    const t = setup({ root, archive: chatFiles(root) });
    const ledger = chatLedger({ authorOf: chatAuthorReader(() => root), fallbackOwner: 'ada' });

    const bo = (await t.chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, 'bo'))!;
    const first = t.sent.find((message) => message.kind === ToView.AiChat && message.chat === bo)!;

    expect(ledger.hears('bo', JSON.stringify(first)!)).not.toBeNull();
    expect(ledger.hears('ada', JSON.stringify(first)!)).toBeNull();
    t.chat.close();
  });

  it('lets the keeper open, write, rename and delete an old chat with no author, and nobody else', async () => {
    const old = { id: 'old', agent: AcpId.OpenCode, title: 'Old', createdAt: 1, updatedAt: 2, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] } satisfies ChatRecord;
    const t = setup({ keeper: 'ada', saved: [old] });

    t.chat.open('old', undefined, undefined, 'bo');
    expect(t.snapshot()).toBeUndefined();
    await t.chat.send('from bo', null, [], 'old', undefined, undefined, undefined, undefined, 'bo');
    t.chat.rename('old', 'Stolen', 'bo');
    await t.chat.remove('old', 'bo');
    expect(t.chat.rows()).toMatchObject([{ id: 'old', title: 'Old', author: 'ada' }]);
    expect(t.chat.transcripts.of('old')?.items).toEqual([]);

    t.chat.open('old', undefined, undefined, 'ada');
    expect(t.snapshot()?.chat).toBe('old');
    t.chat.rename('old', 'Mine', 'ada');
    expect(t.chat.rows().find((row) => row.id === 'old')?.title).toBe('Mine');
    await t.chat.send('echo', null, [], 'old', undefined, undefined, undefined, undefined, 'ada');
    await done(t, 1);
    expect(JSON.stringify(t.chat.transcripts.of('old')?.items)).toContain('echo');
    await t.chat.remove('old', 'ada');
    expect(t.chat.rows().some((row) => row.id === 'old')).toBe(false);
    t.chat.close();
  });
});
