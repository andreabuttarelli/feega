import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AdapterState, AiState, Approver, OnboardingStep, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';
import { inspectSession } from './session';
import { writeFirstRequest } from './first-request';
import { quiet } from './quiet';
import { Scope } from '../memory/memory-log';
import { AcpId } from './ai/acp-agents';
import { NO_PROJECT } from './ai/project-dir';
import { Policy } from './ai/permission-policy';
import { AgentEventKind, type Launch, type OpenAgent } from './ai/agent-session';
import { openAcpAgent } from './ai/acp-session';
import type { BridgeState } from './local-bridge/server';
import { ShowSource } from '../agents/show-steps';
import { PHONE_TIP } from './ai/phone-tip';
import { PHONE_BOOK_ENV, fileStorage, openBook } from './phone/device-book';
import type { AgentEnv } from './agents';

const FAKE = fileURLToPath(new URL('./ai/fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;
const NOT_SIGNED_IN = 'not signed in';
const ADAPTER_LAUNCH = { command: '/node', args: ['/adapter.js'] };

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function setup(installed: string[] = ['/bin/opencode'], confirmed = true, flags: string[] = [], policy?: Policy, adapterDir?: string, extra: Partial<Platform> = {}) {
  const imagesDir = join(mkdtempSync(join(tmpdir(), 'feega-chat-images-')), 'images');
  const dir = mkdtempSync(join(tmpdir(), 'feega-session-ai-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'src/Page.svelte'), '<h1>Hi</h1>\n');
  const sent: ViewMessage[] = [];
  const asked: string[] = [];
  let handle: (message: HostMessage) => unknown = () => undefined;
  const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (p) => installed.includes(p), appName: '', extensions: [] };
  const installs: AcpId[] = [];
  const launched: Launch[] = [];
  const present = new Set<AcpId>();
  const adapters = { ready: (id: AcpId) => present.has(id), install: async (id: AcpId) => void (installs.push(id), present.add(id)), launch: () => ADAPTER_LAUNCH };
  const open: OpenAgent = async (launch, deps) => {
    launched.push(launch);
    if (flags.includes(NOT_SIGNED_IN)) {
      throw new Error(NOT_SIGNED_IN);
    }

    return openAcpAgent({ command: process.execPath, args: [FAKE, ...flags] }, deps);
  };
  const platform = {
    version: '1',
    adapterDir,
    launcher: '/ext/dist/launcher',
    send: (message: ViewMessage) => void sent.push(message),
    receive: (h: (message: HostMessage) => unknown) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => (key === Stored.AiPolicy ? policy : undefined),
    store: async () => undefined,
    log: () => undefined,
    confirm: async (question: string) => (asked.push(question), confirmed),
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    chatImagesDir: imagesDir,
    awakeHolder: { hold: () => () => undefined },
    ai: { env: () => env, open, adapters, home: mkdtempSync(join(tmpdir(), 'session-ai-home-')) },
    ...extra
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  const states = () => sent.flatMap((m) => (m.kind === ToView.AiState ? [m.state] : []));
  return { dir, imagesDir, installs, launched, session, send: (m: HostMessage) => handle(m), sent, events, states, asked, read: (p: string) => readFileSync(join(dir, p), 'utf8'), exists: (p: string) => existsSync(join(dir, p)), changes: () => (sent.flatMap((m) => (m.kind === ToView.History ? [m.changes] : [])).at(-1) ?? []) };
}

describe('the AI panel in the session', () => {
  it('lists the agents with the installed ones marked', async () => {
    const { send, sent } = setup();

    await send({ kind: ToHost.AiList });

    const listed = sent.find((m) => m.kind === ToView.AiAgents);
    expect(listed && listed.kind === ToView.AiAgents && listed.agents.filter((a) => a.installed).map((a) => a.id)).toEqual([AcpId.OpenCode]);
  });

  it('answers what an agent has loaded: the skills and tool servers of the project', async () => {
    const { send, sent, dir, session } = setup();
    mkdirSync(join(dir, '.claude/skills/deploy'), { recursive: true });
    writeFileSync(join(dir, '.claude/skills/deploy/SKILL.md'), '---\nname: deploy\ndescription: ship\n---\n');
    writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { db: { command: 'db' } } }));

    await send({ kind: ToHost.AgentToolsAsk, agent: AcpId.Claude });
    await eventually(() => sent.some((m) => m.kind === ToView.AgentTools));

    const answer = sent.find((m) => m.kind === ToView.AgentTools);
    expect(answer && answer.kind === ToView.AgentTools && [answer.tools.skills.map((s) => s.name), answer.tools.mcp.map((m) => m.name)]).toEqual([['deploy'], ['db']]);
    await session.stop();
  });

  it('shows the memory of an agent, saves what the user types, and gives it to the next chat', async () => {
    const { send, sent, events, read, session } = setup();
    const memories = () => sent.flatMap((m) => (m.kind === ToView.Memory ? [m.memory] : []));

    await send({ kind: ToHost.MemoryAsk, slug: 'designer' });
    await eventually(() => memories().length === 1);
    const opened = memories()[0];
    await send({ kind: ToHost.MemorySave, slug: 'designer', scope: Scope.Shared, text: '- the footer stays dark\n', base: opened.shared.version });
    await eventually(() => memories().length === 2);

    expect(memories()[1].shared.text).toBe('- the footer stays dark\n');
    expect(read('.feega/MEMORY.md')).toBe('- the footer stays dark\n');

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'echo', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));

    expect(events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toContain('- the footer stays dark');
    await session.stop();
  });

  it('counts a first request as asked by the person, so the agent may move the view', async () => {
    const bridges: BridgeState[] = [];
    const localBridge = async (_root: string, state: BridgeState) => (bridges.push(state), { touch: () => undefined, stop: async () => undefined });
    const { send, dir, events, sent, session } = setup(undefined, undefined, undefined, undefined, undefined, { localBridge });
    writeFirstRequest(dir, { agent: AcpId.OpenCode, request: 'echo a poster', prompt: '' });

    await send({ kind: ToHost.Ready });
    await send({ kind: ToHost.ChatReady });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    const chat = sent.flatMap((m) => (m.kind === ToView.AiChat && m.chat ? [m.chat] : [])).at(-1)!;

    expect(await bridges[0].show!.who(chat)).toMatchObject({ source: ShowSource.Feego });
    await session.stop();
  });

  it('hands a first request left in the project to the agent through the chat, once', async () => {
    const { send, dir, events, exists, session, sent } = setup();
    writeFirstRequest(dir, { agent: AcpId.OpenCode, request: 'echo the first page', prompt: 'with this design system' });

    await send({ kind: ToHost.Ready });
    await send({ kind: ToHost.ChatReady });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    await send({ kind: ToHost.Ready });
    await send({ kind: ToHost.ChatReady });

    expect(events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toContain('the first page');
    expect(events().filter((e) => e.kind === AgentEventKind.Done)).toHaveLength(1);
    expect(exists('.feega/first-request.json')).toBe(false);
    expect(sent.some((m) => m.kind === ToView.ShowChat)).toBe(true);
    const snaps = sent.flatMap((m) => (m.kind === ToView.AiChat ? [m] : []));
    expect(snaps.at(-1)?.items.map((item) => item.kind)).toEqual(['user', 'agent']);
    await session.stop();
  });

  it('keeps a first request with its attachments when the agent cannot start, and sends it once when it can', async () => {
    const flags = [NOT_SIGNED_IN, 'images'];
    const { send, dir, imagesDir, events, exists, sent, session } = setup(['/bin/opencode'], true, flags);
    const data = Buffer.from('picture').toString('base64');
    writeFirstRequest(dir, { agent: AcpId.OpenCode, request: 'echo the first page', prompt: '', images: [{ mimeType: 'image/png', data }], files: [{ name: 'brief.txt', data: Buffer.from('blue').toString('base64') }] });

    await send({ kind: ToHost.Ready });
    await send({ kind: ToHost.ChatReady });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Failed));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(exists('.feega/first-request.json')).toBe(true);

    flags.shift();
    await send({ kind: ToHost.AiRetry });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    await send({ kind: ToHost.AiRetry });
    await send({ kind: ToHost.ChatReady });
    await new Promise((resolve) => setTimeout(resolve, 200));

    const asked = sent.flatMap((m) => (m.kind === ToView.AiChat ? [m] : [])).at(-1)!.items.filter((item) => item.kind === 'user');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ text: expect.stringContaining('brief.txt') });
    expect(readdirSync(imagesDir)).toHaveLength(1);
    expect(exists('.feega/first-request.json')).toBe(false);
    await session.stop();
  });

  it('does not greet a person whose project started from a request, even after a reload', async () => {
    const { send, dir, events, sent, session } = setup();
    writeFirstRequest(dir, { agent: AcpId.OpenCode, request: 'echo the first page', prompt: 'with this design system' });

    await send({ kind: ToHost.Ready });
    await send({ kind: ToHost.ChatReady });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    const before = sent.length;
    await send({ kind: ToHost.Ready });
    await new Promise((resolve) => setTimeout(resolve, 200));

    const greeted = sent.slice(before).flatMap((m) => (m.kind === ToView.Welcome ? [m.welcome.phase] : []));
    expect(greeted.filter((phase) => phase === 'new')).toEqual([]);
    await session.stop();
  });

  it('reopens the first request chat instead of starting an empty one when the window asks', async () => {
    const { send, dir, events, sent, session } = setup();
    writeFirstRequest(dir, { agent: AcpId.OpenCode, request: 'slow 600', prompt: 'with this design system' });

    await send({ kind: ToHost.Ready });
    void send({ kind: ToHost.ChatReady });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Text));
    const before = sent.length;
    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode, slug: 'designer' });
    await new Promise((resolve) => setTimeout(resolve, 200));

    const lists = sent.slice(before).flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : []));
    expect(lists.at(-1)?.length ?? 1).toBe(1);
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    await session.stop();
  });

  it('leaves no empty chat behind when the window started one before the first request', async () => {
    const { send, dir, events, sent, session } = setup();
    writeFirstRequest(dir, { agent: AcpId.OpenCode, request: 'echo the first page', prompt: 'with this design system' });

    await send({ kind: ToHost.Ready });
    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode, slug: 'designer' });
    await send({ kind: ToHost.ChatReady });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    await new Promise((resolve) => setTimeout(resolve, 200));

    const lists = sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : []));
    expect(lists.at(-1)).toHaveLength(1);
    await session.stop();
  });

  it('keeps an opened agent out of the chat list until a message is sent', async () => {
    const { send, sent, events, session } = setup();
    const lists = () => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : []));

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode, slug: 'designer' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(lists().at(-1) ?? []).toHaveLength(0);

    await send({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));
    expect(lists().at(-1)).toHaveLength(1);
    await session.stop();
  });

  it('lists a chat at once when the person asks for a new one', async () => {
    const { send, sent, session } = setup();
    const lists = () => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : []));

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode, slug: 'designer', newChat: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(lists().at(-1)).toHaveLength(1);
    await session.stop();
  });

  it('creates the chat without starting the agent until someone writes', async () => {
    const { send, events, states, session } = setup();

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode, request: 'claim-1' });
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(states()).not.toContain(AiState.Starting);

    await send({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));

    expect(states()).toContain(AiState.Starting);
    await session.stop();
  });

  it('starts a chat with no project in a folder of its own and tells the agent so', async () => {
    const home = mkdtempSync(join(tmpdir(), 'session-ai-free-'));
    const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (path) => path === '/bin/opencode', appName: '', extensions: [] };
    const open: OpenAgent = async (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps);
    const { send, sent, events, session } = setup(undefined, undefined, undefined, undefined, undefined, { ai: { env: () => env, open, home } } as unknown as Partial<Platform>);
    const rows = () => sent.flatMap((m) => (m.kind === ToView.AiChats ? [...m.chats, ...(m.draft ? [m.draft] : [])] : []));

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode, project: NO_PROJECT });
    await send({ kind: ToHost.AiSend, text: 'echo', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));

    expect(rows().at(-1)).toMatchObject({ free: true, cwd: join(home, 'Feega') });
    expect(existsSync(join(home, 'Feega'))).toBe(true);
    expect(events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toContain('belongs to no project');
    await session.stop();
  });

  it('takes in a conversation held elsewhere without starting an agent', async () => {
    const { send, sent, states, session } = setup();

    await send({ kind: ToHost.AiAdopt, agent: AcpId.OpenCode, request: 'phone-1', items: [{ role: 'user', text: 'hi', mid: 'm1' }, { role: 'agent', text: 'hello' }] });

    const answers = sent.flatMap((m) => (m.kind === ToView.AiChat && m.request === 'phone-1' ? [m] : []));
    expect(answers).toHaveLength(1);
    expect(answers[0].chat).toBeTruthy();
    expect(answers[0].items).toHaveLength(2);
    expect(states()).not.toContain(AiState.Starting);
    await session.stop();
  });

  it('opens the agent, streams a reply and returns to ready', async () => {
    const { send, events, states, session } = setup();

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));

    expect(events().filter((e) => e.kind === AgentEventKind.Text).map((e) => (e.kind === AgentEventKind.Text ? e.text : '')).join('')).toBe('Hello');
    expect(states()).toEqual([AiState.Ready, AiState.Starting, AiState.Busy, AiState.Ready]);
    await session.stop();
  });

  it('keeps an attached image beside the chats and serves it to the panel', async () => {
    const { send, sent, dir, imagesDir, session } = setup(['/bin/opencode'], true, ['images']);
    const picture = { mimeType: 'image/png', data: 'iVBORw0K' };

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'seen', context: null, images: [picture] });
    await eventually(() => sent.some((m) => m.kind === ToView.AiImageData));
    const posted = sent.find((m) => m.kind === ToView.AiImageData);
    sent.length = 0;
    await send({ kind: ToHost.AiImageGet, image: { hash: (posted as { hash: string }).hash, mimeType: 'image/png' } });
    await eventually(() => sent.some((m) => m.kind === ToView.AiImageData));

    expect(sent.find((m) => m.kind === ToView.AiImageData)).toEqual(posted);
    expect(existsSync(join(imagesDir, `${(posted as { hash: string }).hash}.png`))).toBe(true);
    expect(existsSync(join(dir, 'images'))).toBe(false);
    await session.stop();
  });

  it('puts the selection context before the question', async () => {
    const { send, events, session, dir } = setup();
    writeFileSync(join(dir, 'ctx.txt'), 'x');

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'read ctx.txt', context: `Feega selection\nsource: src/Page.svelte:1:1`, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done || e.kind === AgentEventKind.Failed));

    expect(events().some((e) => e.kind === AgentEventKind.Text && e.text === 'x')).toBe(true);
    await session.stop();
  });

  it('asks, then writes through the edit history so the change is listed and undoable', async () => {
    const { send, events, sent, session, read } = setup(['/bin/opencode'], true, [], Policy.Ask);
    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });

    await send({ kind: ToHost.AiSend, text: 'write src/Page.svelte', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Permission));
    const ask = events().find((e) => e.kind === AgentEventKind.Permission)!;
    expect(read('src/Page.svelte')).toBe('<h1>Hi</h1>\n');
    await send({ kind: ToHost.AiAnswer, id: ask.kind === AgentEventKind.Permission ? ask.id : '', optionId: 'allow' });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Done));

    expect(read('src/Page.svelte')).toBe('written by the agent\n');
    const histories = sent.flatMap((m) => (m.kind === ToView.History ? [m.changes] : []));
    expect(histories.at(-1)).toMatchObject([{ prop: 'agent', value: 'OpenCode', files: ['src/Page.svelte'] }]);
    await session.stop();
  });

  it('tells the agent the project and the page it is looking at', async () => {
    const { send, sent, dir, session } = setup();

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'echo', context: 'Feega page\npage: /pricing', images: [] });
    await eventually(() => sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Done));

    const reply = sent.flatMap((m) => (m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');
    expect(reply).toContain('page: /pricing');
    expect(reply).toContain(`project: ${dir}`);
    await session.stop();
  });

  it('starts the agent with the Feega tools of this project', async () => {
    const { send, sent, dir, session } = setup();

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'mcp', context: null, images: [] });
    await eventually(() => sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Done));

    const reply = sent.flatMap((m) => (m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');
    expect(JSON.parse(reply)).toEqual([{ name: 'feega', command: process.execPath, args: ['/ext/dist/launcher/mcp.cjs'], env: expect.arrayContaining([{ name: 'FEEGA_PROJECT', value: dir }, { name: 'ELECTRON_RUN_AS_NODE', value: '1' }]) }]);
    await session.stop();
  });

  it('refuses an agent that is not installed', async () => {
    const { send, events } = setup([]);

    await send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await send({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] });
    await eventually(() => events().some((e) => e.kind === AgentEventKind.Failed));

    const failed = events().find((e) => e.kind === AgentEventKind.Failed);
    expect(failed && failed.kind === AgentEventKind.Failed && failed.reason).toContain('npm i -g opencode-ai');
  });

  it('installs the adapter without asking and opens the agent through it', async () => {
    const { send, installs, launched, states } = setup(['/home/none/.claude']);

    await send({ kind: ToHost.AiStart, agent: AcpId.Claude });
    await send({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] });
    await eventually(() => launched.length > 0);

    expect(installs).toEqual([AcpId.Claude]);
    expect(launched).toEqual([ADAPTER_LAUNCH]);
  });

  it('downloads the adapters of the agents found here when the app starts', async () => {
    const { installs } = setup(['/home/none/.claude'], true, [], undefined, '/adapters');

    await eventually(() => installs.length > 0);

    expect(installs).toEqual([AcpId.Claude]);
  });

  it('downloads the adapter of an agent installed while the app is open', async () => {
    const found: string[] = [];
    const { send, installs } = setup(found, true, [], undefined, '/adapters');

    found.push('/home/none/.claude');
    await send({ kind: ToHost.AiList });
    await eventually(() => installs.length > 0);

    expect(installs).toEqual([AcpId.Claude]);
  });

  it('downloads the adapters when onboarding reaches the agents step', async () => {
    const { send, installs, sent } = setup(['/home/none/.claude']);

    await send({ kind: ToHost.OnboardingStep, step: OnboardingStep.Agents });

    await eventually(() => sent.some((m) => m.kind === ToView.Adapters && m.rows[0]?.state === AdapterState.Ready));
    expect(installs).toEqual([AcpId.Claude]);
  });

  it('tells the agent when no phone is paired, and stays quiet when paired or unknown', async () => {
    const previous = process.env[PHONE_BOOK_ENV];
    const bookDir = mkdtempSync(join(tmpdir(), 'feega-phone-book-'));
    const bookPath = join(bookDir, 'phone-pairing.json');
    process.env[PHONE_BOOK_ENV] = bookPath;

    const promptOf = async (extra: Partial<Platform>) => {
      const t = setup(['/bin/opencode'], true, [], undefined, undefined, extra);
      await t.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
      await t.send({ kind: ToHost.AiSend, text: 'echo', context: null, images: [] });
      await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Done));
      const text = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
      await t.session.stop();

      return text;
    };

    try {
      const baseTeams = { teamUrl: 'https://oh.test/app/team', teams: async () => [], chooseTeam: async () => undefined };

      expect(await promptOf({ teams: { ...baseTeams, mobileDevices: async () => [] } })).toContain(PHONE_TIP);
      expect(await promptOf({ teams: { ...baseTeams, mobileDevices: async () => [{ id: 'd1', platform: 'ios', lastSeenAt: null }] } })).not.toContain(PHONE_TIP);
      expect(await promptOf({ teams: { ...baseTeams, mobileDevices: async () => Promise.reject(new Error('offline')) } })).not.toContain(PHONE_TIP);

      const book = await openBook(fileStorage(bookPath));
      book.add({ name: 'iPhone', publicKey: 'k1' });
      expect(await promptOf({ teams: { ...baseTeams, mobileDevices: async () => [] } })).not.toContain(PHONE_TIP);
    } finally {
      rmSync(bookDir, { recursive: true, force: true });
      if (previous === undefined) {
        delete process.env[PHONE_BOOK_ENV];
      } else {
        process.env[PHONE_BOOK_ENV] = previous;
      }
    }
  });
});

const turn = async (t: ReturnType<typeof setup>, prompt: string) => {
  await t.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
  await t.send({ kind: ToHost.AiSend, text: prompt, context: null, images: [] });
  await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Done));
  await quiet(t.sent);
};

describe('files an agent changes without asking us', () => {
  it('lists an edit made straight on disk and undoes it', async () => {
    const t = setup();

    await turn(t, 'disk src/Page.svelte');

    expect(t.read('src/Page.svelte')).toBe('written by the agent\n');
    expect(t.changes()).toMatchObject([{ prop: 'agent', value: 'OpenCode', files: ['src/Page.svelte'] }]);
    await t.send({ kind: ToHost.Undo });
    expect(t.read('src/Page.svelte')).toBe('<h1>Hi</h1>\n');
    await t.session.stop();
  });

  it('lists a file created straight on disk and removes it on undo', async () => {
    const t = setup();

    await turn(t, 'disk src/Fresh.svelte');

    expect(t.changes()).toMatchObject([{ value: 'OpenCode', files: ['src/Fresh.svelte'] }]);
    await t.send({ kind: ToHost.Undo });
    expect(t.exists('src/Fresh.svelte')).toBe(false);
    await t.session.stop();
  });

  it('lists a file deleted straight on disk and brings it back on undo', async () => {
    const t = setup();

    await turn(t, 'diskRemove src/Page.svelte');

    expect(t.exists('src/Page.svelte')).toBe(false);
    expect(t.changes()).toMatchObject([{ value: 'OpenCode', files: ['src/Page.svelte'] }]);
    await t.send({ kind: ToHost.Undo });
    expect(t.read('src/Page.svelte')).toBe('<h1>Hi</h1>\n');
    await t.session.stop();
  });

  it('does not list the files the editor writes for the project while the agent works', async () => {
    const t = setup();

    await t.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await t.send({ kind: ToHost.AiSend, text: 'disk src/Fresh.svelte', context: null, images: [] });
    await t.send({ kind: ToHost.AgentDefsList });
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Done));
    await quiet(t.sent);

    expect(t.changes().map((c) => c.files)).toEqual([['src/Fresh.svelte']]);
    expect(t.exists('.feega/agents')).toBe(false);
    await t.session.stop();
  });

  it('lists a file once when the agent writes both ways', async () => {
    const t = setup();

    await turn(t, 'mixed src/Page.svelte');

    expect(t.changes().map((c) => c.files)).toEqual([['src/Direct.txt'], ['src/Page.svelte']]);
    await t.send({ kind: ToHost.Undo });
    await t.send({ kind: ToHost.Undo });
    expect(t.read('src/Page.svelte')).toBe('<h1>Hi</h1>\n');
    expect(t.exists('src/Direct.txt')).toBe(false);
    await t.session.stop();
  });
});

describe('the face of one chat', () => {
  const look = { shape: 'hexagon', color: '#ff5100', face: 'happy' };
  const kept = { id: 'c1', agent: AcpId.OpenCode, title: '', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] };

  it('never becomes the face of the project, and reaches a chat not loaded yet', async () => {
    const saved: unknown[] = [];
    const { send, exists, session } = setup(['/bin/opencode'], true, [], undefined, undefined, {
      stored: ((key: string) => (key === Stored.AiChats ? [kept] : undefined)) as Platform['stored'],
      store: (async (key: string, value: unknown) => void (key === Stored.AiChats && saved.push(value))) as Platform['store']
    });

    await send({ kind: ToHost.FeegoFaceSet, look, chat: 'c1' });

    expect(exists('.feega/face.json')).toBe(false);
    expect(saved.at(-1)).toEqual([expect.objectContaining({ id: 'c1', face: look })]);
    await session.stop();
  });
});

describe('own plans in the session', () => {
  it('lists plans on start, announces agents on change, and stops posting when closed', async () => {
    const bin = mkdtempSync(join(tmpdir(), 'feega-plan-bin-'));
    const makeBin = (name: string, code: number) => {
      writeFileSync(join(bin, name), `#!/bin/sh\nexit ${code}\n`, { mode: 0o755 });
    };
    makeBin('claude', 0);
    makeBin('codex', 1);
    makeBin('agy', 1);

    const prevFlag = process.env.FEEGA_OWN_PLANS;
    const prevPath = process.env.PATH;
    const prevHost = process.env.FEEGA_HOST;
    const prevHome = process.env.FEEGA_HOME;
    process.env.FEEGA_OWN_PLANS = 'claude';
    process.env.FEEGA_HOST = 'cloud-sandbox';
    process.env.FEEGA_HOME = bin;
    mkdirSync(join(bin, '.config/feega'), { recursive: true });
    writeFileSync(join(bin, '.config/feega/plan-owner.json'), JSON.stringify({ userId: 'ada' }));
    process.env.PATH = `${bin}:${prevPath ?? ''}`;

    try {
      const { sent, session } = setup();
      await eventually(() => sent.some((m) => m.kind === ToView.Plans));
      await eventually(() => sent.some((m) => m.kind === ToView.AiAgents));

      await session.stop();
      const count = sent.filter((m) => m.kind === ToView.Plans).length;
      expect(count).toBeGreaterThan(0);
    } finally {
      prevHost === undefined ? delete process.env.FEEGA_HOST : (process.env.FEEGA_HOST = prevHost);
      prevHome === undefined ? delete process.env.FEEGA_HOME : (process.env.FEEGA_HOME = prevHome);
      if (prevFlag === undefined) {
        delete process.env.FEEGA_OWN_PLANS;
      } else {
        process.env.FEEGA_OWN_PLANS = prevFlag;
      }
      if (prevPath === undefined) {
        delete process.env.PATH;
      } else {
        process.env.PATH = prevPath;
      }
      rmSync(bin, { recursive: true, force: true });
    }
  });

  it('refuses AiSwitch and AiOpen when sign-out is stuck but lets plain edits pass', async () => {
    const bin = mkdtempSync(join(tmpdir(), 'feega-plan-stuck-'));
    writeFileSync(join(bin, 'claude'), '#!/bin/sh\nif [ "$1" = "auth" ] && [ "$2" = "logout" ]; then exit 1; fi\nexit 0\n', { mode: 0o755 });
    writeFileSync(join(bin, 'codex'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    writeFileSync(join(bin, 'agy'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });

    const prevFlag = process.env.FEEGA_OWN_PLANS;
    const prevPath = process.env.PATH;
    const prevHost = process.env.FEEGA_HOST;
    const prevHome = process.env.FEEGA_HOME;
    process.env.FEEGA_OWN_PLANS = 'claude';
    process.env.FEEGA_HOST = 'cloud-sandbox';
    process.env.FEEGA_HOME = bin;
    mkdirSync(join(bin, '.config/feega'), { recursive: true });
    writeFileSync(join(bin, '.config/feega/plan-owner.json'), JSON.stringify({ userId: 'ada' }));
    process.env.PATH = `${bin}:${prevPath ?? ''}`;

    try {
      const { send, sent, session } = setup();
      await eventually(() => sent.some((m) => m.kind === ToView.Plans));

      const bob = { userId: 'bob', name: 'Bob', approver: Approver.Self };
      await send({ kind: ToHost.AiSwitch, agent: AcpId.Claude, by: bob } as HostMessage);
      await send({ kind: ToHost.AiOpen, chat: 'missing', by: bob } as HostMessage);
      await send({ kind: ToHost.Undo, by: bob } as HostMessage);

      const refused = sent.filter((m) => m.kind === ToView.MessageRefused).map((m) => m.of);
      expect(refused).toContain(ToHost.AiSwitch);
      expect(refused).toContain(ToHost.AiOpen);
      expect(refused).not.toContain(ToHost.Undo);
      await session.stop();
    } finally {
      prevHost === undefined ? delete process.env.FEEGA_HOST : (process.env.FEEGA_HOST = prevHost);
      prevHome === undefined ? delete process.env.FEEGA_HOME : (process.env.FEEGA_HOME = prevHome);
      if (prevFlag === undefined) {
        delete process.env.FEEGA_OWN_PLANS;
      } else {
        process.env.FEEGA_OWN_PLANS = prevFlag;
      }
      if (prevPath === undefined) {
        delete process.env.PATH;
      } else {
        process.env.PATH = prevPath;
      }
      rmSync(bin, { recursive: true, force: true });
    }
  });

  it('waits for the first plans.list before checking a writer message for an orphan login', async () => {
    const bin = mkdtempSync(join(tmpdir(), 'feega-plan-orphan-'));
    const logFile = join(bin, 'calls.log');
    writeFileSync(
      join(bin, 'claude'),
      `#!/bin/sh\necho "$1 $2" >> "${logFile}"\nif [ "$1" = "auth" ] && [ "$2" = "status" ]; then sleep 0.2; exit 0; fi\nexit 0\n`,
      { mode: 0o755 }
    );
    writeFileSync(join(bin, 'codex'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    writeFileSync(join(bin, 'agy'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });

    const prevFlag = process.env.FEEGA_OWN_PLANS;
    const prevPath = process.env.PATH;
    const prevHost = process.env.FEEGA_HOST;
    const prevHome = process.env.FEEGA_HOME;
    process.env.FEEGA_OWN_PLANS = 'claude';
    process.env.FEEGA_HOST = 'cloud-sandbox';
    process.env.FEEGA_HOME = bin;
    process.env.PATH = `${bin}:${prevPath ?? ''}`;

    try {
      const { send, sent, session } = setup();
      const bob = { userId: 'bob', name: 'Bob', approver: Approver.Self };
      await send({ kind: ToHost.AiOpen, chat: 'c1', by: bob } as HostMessage);
      await eventually(() => sent.some((m) => m.kind === ToView.Plans));

      const calls = existsSync(logFile) ? readFileSync(logFile, 'utf8') : '';
      expect(calls).toContain('auth logout');
      await session.stop();
    } finally {
      prevHost === undefined ? delete process.env.FEEGA_HOST : (process.env.FEEGA_HOST = prevHost);
      prevHome === undefined ? delete process.env.FEEGA_HOME : (process.env.FEEGA_HOME = prevHome);
      if (prevFlag === undefined) {
        delete process.env.FEEGA_OWN_PLANS;
      } else {
        process.env.FEEGA_OWN_PLANS = prevFlag;
      }
      if (prevPath === undefined) {
        delete process.env.PATH;
      } else {
        process.env.PATH = prevPath;
      }
      rmSync(bin, { recursive: true, force: true });
    }
  });

  it('does not block PlanCancel behind PlanStart in the message queue during install', async () => {
    const bin = mkdtempSync(join(tmpdir(), 'feega-plan-queue-'));
    const npmStarted = join(bin, 'npm-started');
    writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho started > "${npmStarted}"\nsleep 10\n`, { mode: 0o755 });

    const prevFlag = process.env.FEEGA_OWN_PLANS;
    const prevPath = process.env.PATH;
    const prevHost = process.env.FEEGA_HOST;
    const prevHome = process.env.FEEGA_HOME;
    process.env.FEEGA_OWN_PLANS = 'claude';
    process.env.FEEGA_HOST = 'cloud-sandbox';
    process.env.FEEGA_HOME = bin;
    process.env.PATH = `${bin}:/bin:/usr/bin`;

    try {
      const { send, sent, session } = setup();
      const startAt = Date.now();
      await send({ kind: ToHost.PlanStart, agent: AcpId.Claude } as HostMessage);
      await eventually(() => existsSync(npmStarted));
      await send({ kind: ToHost.PlanCancel, agent: AcpId.Claude } as HostMessage);
      await eventually(() => {
        const last = [...sent].reverse().find((m) => m.kind === ToView.Plans);
        return last !== undefined && last.kind === ToView.Plans && last.plans.find((p) => p.agent === AcpId.Claude)?.state === 'out';
      });

      expect(Date.now() - startAt).toBeLessThan(3000);
      await session.stop();
    } finally {
      prevHost === undefined ? delete process.env.FEEGA_HOST : (process.env.FEEGA_HOST = prevHost);
      prevHome === undefined ? delete process.env.FEEGA_HOME : (process.env.FEEGA_HOME = prevHome);
      if (prevFlag === undefined) {
        delete process.env.FEEGA_OWN_PLANS;
      } else {
        process.env.FEEGA_OWN_PLANS = prevFlag;
      }
      if (prevPath === undefined) {
        delete process.env.PATH;
      } else {
        process.env.PATH = prevPath;
      }
      rmSync(bin, { recursive: true, force: true });
    }
  });
});
