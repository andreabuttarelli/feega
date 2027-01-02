import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, rolePrompt, type AgentDef } from '../../agents/agent-def';
import { AgentState } from '../../agents/agent-state';
import { teamRoster } from '../../agents/team-roster';
import { TEAM_LIMITS } from '../../agents/team';
import { AiState, MessageOrigin, ToView, type ChatRow, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, ReplyTo, StartKind, type Answer, type ChatRecord, type Sent } from './ai-chat';
import { imageStore } from './image-store';
import { AgentEventKind, type OpenAgent } from './agent-session';
import { openAcpAgent } from './acp-session';
import { ItemKind } from './transcript';
import { Hold, holdOf } from '../../welcome/setup-guard';
import { Mode } from '../governance/policy-table';
import { PRESETS, Policy, answerOf } from './permission-policy';
import type { ToolFacts } from '../governance/action-class';
import type { OptionView } from './agent-session';
import type { Alert } from './agent-alert';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;
const IDLE_MS = 60_000;
const POLL_MS = 3000;
const IMAGE_CAP_BYTES = 1024 * 1024;

const agentOf = (slug: string, name: string): AgentDef => ({ slug, name, role: `does ${name} things`, provider: AcpId.OpenCode, instructions: `Be ${name}.` });

const TEAM: AgentDef[] = [agentOf('ui-polisher', 'UI Polisher'), agentOf('copy-editor', 'Copy Editor'), agentOf('ux-reviewer', 'UX Reviewer'), agentOf('flow-tester', 'Flow Tester'), agentOf('seo-checker', 'SEO Checker'), agentOf('qa-bot', 'QA Bot')];

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

type Opening = { denied: string[] | undefined; mode: Mode };

const APP_EDIT: ToolFacts = { kind: 'edit', title: 'Edit', paths: ['/app/src/App.tsx'] };
const CHOICES: OptionView[] = [{ id: 'yes', name: 'Allow', allows: true }, { id: 'no', name: 'Reject', allows: false }];

function setup(team: AgentDef[] = TEAM, openings: Opening[] = [], confirmChange?: (paths: string[]) => Promise<boolean>, keeper?: string) {
  const root = mkdtempSync(join(tmpdir(), 'ai-team-'));
  const sent: ViewMessage[] = [];
  const raised: Alert[] = [];
  let stored: ChatRecord[] = [];
  let members = team;
  let clock = 1000;
  let ids = 0;
  const open: OpenAgent = (_launch, deps) => {
    openings.push({ denied: deps.denied, mode: answerOf(deps.policy(), APP_EDIT, CHOICES).mode });

    return openAcpAgent({ command: process.execPath, args: [FAKE] }, deps);
  };
  const chat = aiChat({
    ...(keeper && { keeper }),
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p.startsWith('/bin/'), appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    confirmChange,
    where: () => 'project: /work/app',
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }), runtime: () => ({ kind: 'private' }) },
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async (alert) => void raised.push(alert), clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: IMAGE_CAP_BYTES }),
    mcp: () => [],
    agents: async () => members,
    view: () => null,
    idleMs: IDLE_MS
  });
  writeFileSync(join(root, 'a.txt'), 'x');
  const rows = (): ChatRow[] => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? [];
  const rowOf = (slug: string) => rows().find((row) => row.slug === slug)!;
  const records = (slug: string) => stored.filter((record) => record.slug === slug);
  const asks = async (slug: string) => {
    const def = members.find((each) => each.slug === slug)!;
    await chat.start(AcpId.OpenCode, { slug, prompt: rolePrompt(def, members), team: teamRoster(members, slug) });
    return rowOf(slug).id;
  };
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  const active = () => sent.flatMap((m) => (m.kind === ToView.AiChat ? [m.chat] : [])).at(-1);

  return { chat, raised, rows, rowOf, records, asks, events, active, sent, hire: (agent: AgentDef) => void (members = [...members, agent]), setState: (slug: string, state: AgentState) => void (members = members.map((each) => (each.slug === slug ? { ...each, state } : each))) };
}

type Rig = ReturnType<typeof setup>;

const delivered = async (t: Rig, from: string, to: string, text: string, reply: ReplyTo = ReplyTo.Poll): Promise<Extract<Sent, { ok: true }>> => {
  const result = await t.chat.message({ from, to, text, reply });
  if (!result.ok) {
    throw new Error(result.error);
  }

  return result;
};

const answered = async (t: Rig, handle: string): Promise<Answer> => {
  for (;;) {
    const answer = await t.chat.reply(handle, POLL_MS);
    if (!('pending' in answer)) {
      return answer;
    }
  }
};

const parked = (t: Rig, count: number) => eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Text && e.text === 'parked').length >= count);

const refusal = async (t: Rig, from: string, to: string): Promise<string> => {
  const result = await t.chat.message({ from, to, text: 'echo', reply: ReplyTo.Poll });

  return result.ok ? 'delivered' : result.error;
};

describe('a change to what an import just wrote', () => {
  it('is put to the person in the import dialog and follows their answer', async () => {
    const asked: string[][] = [];
    const t = setup(TEAM, [], async (paths) => (asked.push(paths), false));
    const chat = t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });

    await t.chat.send('applied src/page.svelte', null, [], chat);
    await eventually(() => t.events().some((event) => event.kind === AgentEventKind.Text && event.text === 'denied'));

    expect(asked).toEqual([['src/page.svelte']]);
    t.chat.close();
  });
});

describe('the first setup', () => {
  it('starts no agent while the person is only being greeted', async () => {
    const openings: Opening[] = [];
    const t = setup(TEAM, openings);
    const chat = t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });

    expect(openings).toEqual([]);

    await t.chat.send('echo', null, [], chat);
    expect(openings).toHaveLength(1);
    t.chat.close();
  });

  it('runs in a session of its own that cannot touch the app, and gives the agent back afterwards', async () => {
    const openings: Opening[] = [];
    const t = setup([{ ...agentOf('ui-polisher', 'UI Polisher'), provider: AcpId.Claude }], openings);
    const chat = t.chat.hold(AcpId.Claude, { slug: 'ui-polisher', prompt: '', team: '' });
    await t.chat.send('echo', null, [], chat);

    await t.chat.setup('ui-polisher', 'echo');
    await t.chat.send('echo', null, [], chat);

    expect(openings.map(({ denied, mode }) => [denied?.includes('Bash') ?? false, mode])).toEqual([
      [false, Mode.Ask],
      [true, Mode.Block],
      [false, Mode.Ask]
    ]);
    t.chat.close();
  });
});

describe('whether the person has written', () => {
  it('counts their own words, not what the setup or Feega put in the chat', async () => {
    const t = setup(TEAM, []);
    const chat = t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });
    await t.chat.announce('ui-polisher', 'Hello');
    t.chat.exchange(chat, 'Check the UX', 'On it.', { origin: MessageOrigin.User, setup: true });
    await t.chat.send('echo', null, [], chat, { origin: MessageOrigin.Feega });
    expect(t.chat.written()).toBe(false);

    await t.chat.send('echo', null, [], chat);
    expect(t.chat.written()).toBe(true);
    t.chat.close();
  });
});

describe('a question waiting for the person', () => {
  it.each(['Want Team as a real page too?', 'Reply "ok" to put both on the board.'])('keeps an offer out of the chat after %s', async (question) => {
    const t = setup(TEAM, []);
    const chat = t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });
    t.chat.exchange(chat, 'Bring in my design.', question);

    expect(await t.chat.offer('ui-polisher', 'Found 1 thing on /. Fix it?')).toBe(false);
    expect(t.chat.lastSaid('ui-polisher')).toBe(question);
    t.chat.close();
  });

  it('reads what was last said in the chat the person is in', async () => {
    const t = setup(TEAM, []);
    const chat = t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });
    t.chat.exchange(chat, 'Bring in my design.', 'Board or page?');
    t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });

    expect(t.chat.lastSaid('ui-polisher', chat)).toBe('Board or page?');
    t.chat.close();
  });

  it('lets the offer in once nothing is asked', async () => {
    const t = setup(TEAM, []);
    const chat = t.chat.hold(AcpId.OpenCode, { slug: 'ui-polisher', prompt: '', team: '' });
    t.chat.exchange(chat, 'ok', 'Both are on the board.');

    expect(await t.chat.offer('ui-polisher', 'Found 1 thing on /. Fix it?')).toBe(true);
    expect(t.chat.lastSaid('ui-polisher')).toBe('Found 1 thing on /. Fix it?');
    t.chat.close();
  });
});

describe('agents Feega cannot hold', () => {
  const OTHERS = Object.values(AcpId).filter((id) => holdOf(id) !== Hold.Proved);

  it.each(OTHERS)('never runs the setup with %s', async (agent) => {
    const openings: Opening[] = [];
    const t = setup([{ ...agentOf('ui-polisher', 'UI Polisher'), provider: agent }], openings);
    t.chat.hold(agent, { slug: 'ui-polisher', prompt: '', team: '' });

    expect(await t.chat.setup('ui-polisher', 'echo')).toEqual({ error: expect.stringContaining('The setup needs Claude Code') });
    expect(openings).toEqual([]);
    t.chat.close();
  });

  it('shows why: an agent that does not ask writes in the app whatever the rules say', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ai-unasked-'));
    const asked: string[] = [];
    const session = await openAcpAgent({ command: process.execPath, args: [FAKE] }, {
      chat: 'c', from: 0, cwd: root, resume: null, preferred: {}, mcp: [], directories: [], files: { read: async () => '', write: async () => undefined },
      policy: () => ({ table: PRESETS[Policy.Auto], confined: true }),
      emit: (event) => event.kind === AgentEventKind.Permission && asked.push(event.tool.title)
    });
    await session.send('disk App.tsx');
    session.close();

    expect(asked).toEqual([]);
    expect(existsSync(join(root, 'App.tsx'))).toBe(true);
  });
});

describe('delivering a message to a teammate', () => {
  it('starts the teammate thread and prefixes who it is from', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    const { handle } = await delivered(t, polisher, 'copy-editor', 'echo');
    const answer = await answered(t, handle);

    expect(answer).toMatchObject({ reply: expect.stringContaining('From UI Polisher: echo') });
    const [thread] = t.records('copy-editor');
    expect(thread.items[0]).toMatchObject({ kind: ItemKind.Peer, from: { slug: 'ui-polisher', name: 'UI Polisher' }, text: 'echo' });
    t.chat.close();
  });

  it('gives the new thread its role and its team', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    const { handle } = await delivered(t, polisher, 'copy-editor', 'echo');

    expect(await answered(t, handle)).toMatchObject({ reply: expect.stringContaining('You are Copy Editor') });
    t.chat.close();
  });

  it('continues the latest thread of the teammate instead of starting another', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    await answered(t, (await delivered(t, polisher, 'copy-editor', 'echo')).handle);
    await answered(t, (await delivered(t, polisher, 'copy-editor', 'echo')).handle);

    expect(t.records('copy-editor')).toHaveLength(1);
    expect(t.records('copy-editor')[0].items.filter((item) => item.kind === ItemKind.Peer)).toHaveLength(2);
    t.chat.close();
  });

  it('keeps the user on the chat they are looking at', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    await answered(t, (await delivered(t, polisher, 'copy-editor', 'echo')).handle);

    expect(t.active()).toBe(polisher);
    expect(t.raised).toEqual([]);
    t.chat.close();
  });

  it('shows the busy state of the teammate in the rail and nothing else', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    const { handle } = await delivered(t, polisher, 'copy-editor', 'park');
    await parked(t, 1);
    await t.chat.cancel();
    await answered(t, handle);

    expect(t.rowOf('copy-editor').running).toBe(false);
    t.chat.close();
  });

  it('refuses a teammate that does not exist and lists the ones that do', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    const result = await t.chat.message({ from: polisher, to: 'nobody', text: 'hi', reply: ReplyTo.Poll });

    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('copy-editor') });
    t.chat.close();
  });
});

describe('getting the answer back', () => {
  it('returns the reply text to a sender that waits', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    const { handle } = await delivered(t, polisher, 'copy-editor', 'hello');

    expect(await answered(t, handle)).toEqual({ reply: 'Hello' });
    t.chat.close();
  });

  it('puts the reply into the sender thread when the sender does not wait', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    await delivered(t, polisher, 'copy-editor', 'hello', ReplyTo.Thread);
    await eventually(() => t.records('ui-polisher')[0]?.items.some((item) => item.kind === ItemKind.Agent) ?? false);

    await eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Done).length >= 2);
    expect(t.sent.filter((m) => m.kind === ToView.AiState && m.chat === polisher && m.state === AiState.Busy).length).toBeGreaterThan(0);
    const [thread] = t.records('ui-polisher');
    expect(thread.items[0]).toMatchObject({ kind: ItemKind.Peer, from: { slug: 'copy-editor', name: 'Copy Editor' }, text: 'Hello' });
    t.chat.close();
  });

  it('wears the face of the chat that writes and of the chat that answers', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    await delivered(t, polisher, 'copy-editor', 'hello', ReplyTo.Thread);
    await eventually(() => (t.records('ui-polisher')[0]?.items.filter((item) => item.kind === ItemKind.Peer).length ?? 0) >= 1);
    const sent = t.records('copy-editor')[0]?.items.find((item) => item.kind === ItemKind.Peer);
    const back = t.records('ui-polisher')[0]?.items.find((item) => item.kind === ItemKind.Peer);

    expect(sent).toMatchObject({ from: { face: { shape: expect.any(String), color: expect.any(String), face: expect.any(String) } } });
    expect(back).toMatchObject({ from: { face: { shape: expect.any(String), color: expect.any(String), face: expect.any(String) } } });
    t.chat.close();
  });

  it('answers a poll that comes too early with pending', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    const { handle } = await delivered(t, polisher, 'copy-editor', 'park');

    await parked(t, 1);

    expect(await t.chat.reply(handle, 1)).toEqual({ pending: true });
    await t.chat.cancel();
    t.chat.close();
  });
});

describe('the guardrails', () => {
  it('refuses a message to yourself', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    expect(await refusal(t, polisher, 'ui-polisher')).toContain('yourself');
    t.chat.close();
  });

  it('refuses a message back along the chain, telling the sender why', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    await answered(t, (await delivered(t, polisher, 'copy-editor', 'echo')).handle);

    expect(await refusal(t, t.rowOf('copy-editor').id, 'ui-polisher')).toContain('already in this conversation');
    t.chat.close();
  });

  it('refuses a hop past the depth limit', async () => {
    const t = setup();
    let from = await t.asks('ui-polisher');
    const slugs = ['copy-editor', 'ux-reviewer', 'flow-tester', 'seo-checker', 'qa-bot'];

    for (const slug of slugs.slice(0, TEAM_LIMITS.maxDepth)) {
      await answered(t, (await delivered(t, from, slug, 'echo')).handle);
      from = t.rowOf(slug).id;
    }

    expect(await refusal(t, from, slugs[TEAM_LIMITS.maxDepth])).toContain('deep');
    t.chat.close();
  });

  it('refuses the message after the per-turn limit', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');

    for (let at = 0; at < TEAM_LIMITS.maxMessages; at++) {
      await answered(t, (await delivered(t, polisher, 'copy-editor', 'hello')).handle);
    }

    expect(await refusal(t, polisher, 'copy-editor')).toContain(`${TEAM_LIMITS.maxMessages} agent messages`);
    t.chat.close();
  });

  it('starts a fresh count for the next message of the user', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    for (let at = 0; at < TEAM_LIMITS.maxMessages; at++) {
      await answered(t, (await delivered(t, polisher, 'copy-editor', 'hello')).handle);
    }

    await t.chat.send('hello', null);
    await eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Done).length >= TEAM_LIMITS.maxMessages + 1);

    expect(await refusal(t, polisher, 'copy-editor')).toBe('delivered');
    t.chat.close();
  });

  it('refuses a wait that two agents would hold on each other', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    const editor = await t.asks('copy-editor');
    void t.chat.send('park', null);
    await parked(t, 1);
    const { handle } = await delivered(t, polisher, 'copy-editor', 'echo');

    expect(await refusal(t, editor, 'ui-polisher')).toContain('waiting for you');
    await t.chat.cancel();
    await answered(t, handle);
    t.chat.close();
  });

  it('stops the whole chain with the stop button', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    const { handle } = await delivered(t, polisher, 'copy-editor', 'park');
    await parked(t, 1);

    await t.chat.cancel();

    expect(await answered(t, handle)).toMatchObject({ error: expect.stringContaining('stopped') });
    expect(await refusal(t, polisher, 'ux-reviewer')).toContain('stopped');
    t.chat.close();
  });
});

describe('knowing the team', () => {
  it('lists the teammates', async () => {
    const t = setup();

    expect((await t.chat.team()).map((member) => member.slug)).toContain('copy-editor');
  });

  it('tells a running agent when the roster changed', async () => {
    const t = setup(TEAM.slice(0, 2));
    await t.asks('ui-polisher');
    await t.chat.send('echo', null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Done));

    t.hire(agentOf('qa-bot', 'QA Bot'));
    await t.chat.send('echo', null);
    await eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Done).length >= 2);

    const said = t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : []));
    expect(said[0]).toContain('Copy Editor (copy-editor');
    expect(said[0]).not.toContain('QA Bot');
    expect(said[1]).toContain('Your team changed');
    expect(said[1]).toContain('QA Bot (qa-bot');
    t.chat.close();
  });

  it('says nothing about the team while it is unchanged', async () => {
    const t = setup();
    await t.asks('ui-polisher');
    await t.chat.send('echo', null);
    await t.chat.send('echo', null);
    await eventually(() => t.events().filter((e) => e.kind === AgentEventKind.Done).length >= 2);

    expect(t.events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('').split('Your team changed')).toHaveLength(1);
    t.chat.close();
  });
});

describe('starting the team on its own', () => {
  it('opens one thread per agent, each opened by a task from Feega rather than a user message', async () => {
    const t = setup();

    await Promise.all([t.chat.task('ui-polisher', 'Start the design pass'), t.chat.task('copy-editor', 'Start the copy pass')]);
    await eventually(() => t.records('ui-polisher')[0]?.items.length > 0 && t.records('copy-editor')[0]?.items.length > 0);

    expect(t.records('ui-polisher')[0].items[0]).toMatchObject({ kind: ItemKind.User, text: 'Start the design pass', origin: MessageOrigin.Feega });
    expect(t.records('copy-editor')[0].items[0]).toMatchObject({ origin: MessageOrigin.Feega });
    expect(t.rowOf('ui-polisher').id).not.toBe(t.rowOf('copy-editor').id);
    t.chat.close();
  });

  it('gives all four agents their Feega task card, even when they start together', async () => {
    const t = setup(DEFAULT_AGENTS.map((agent) => ({ ...agent, provider: AcpId.OpenCode })));
    const slugs = DEFAULT_AGENTS.map((agent) => agent.slug);

    await Promise.all(slugs.map((slug) => t.chat.task(slug, `Task for ${slug}`)));
    await eventually(() => slugs.every((slug) => t.records(slug)[0]?.items.length > 0));

    for (const slug of slugs) {
      expect(t.records(slug)).toHaveLength(1);
      expect(t.records(slug)[0].items[0]).toMatchObject({ text: `Task for ${slug}`, origin: MessageOrigin.Feega });
    }
    t.chat.close();
  });

  it('closing right after the task card lands leaves no unhandled rejection', async () => {
    const t = setup();
    const unhandled: unknown[] = [];
    const listen = (reason: unknown) => void unhandled.push(reason);
    process.on('unhandledRejection', listen);

    void t.chat.task('copy-editor', 'Start the copy pass');
    await eventually(() => t.records('copy-editor')[0]?.items.length > 0);
    t.chat.close();
    await new Promise((resolve) => setTimeout(resolve, 100));
    process.off('unhandledRejection', listen);

    expect(unhandled).toEqual([]);
  });

  it('shows the task card to a chat opened before the task landed in it', async () => {
    const t = setup();

    await t.chat.task('copy-editor', 'Start the copy pass');
    t.chat.open(t.rowOf('copy-editor').id);
    await eventually(() => t.records('copy-editor')[0]?.items.length > 0);

    const snapshots = t.sent.flatMap((m) => (m.kind === ToView.AiChat ? [m] : []));
    expect(snapshots.at(-1)).toMatchObject({ items: [expect.objectContaining({ origin: MessageOrigin.Feega })] });
    t.chat.close();
  });

  it('refuses a slug that is not on the team', async () => {
    const t = setup();

    expect(await t.chat.task('nobody', 'hi')).toMatchObject({ ok: false });
    t.chat.close();
  });
});

describe('agent states', () => {
  it('lets an agent message a Hidden teammate', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    t.setState('copy-editor', AgentState.Hidden);

    const result = await t.chat.message({ from: polisher, to: 'copy-editor', text: 'hi', reply: ReplyTo.Poll });

    expect(result.ok).toBe(true);
    t.chat.close();
  });

  it('refuses a message to an Off teammate with a clear reply', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    t.setState('copy-editor', AgentState.Off);

    const result = await t.chat.message({ from: polisher, to: 'copy-editor', text: 'hi', reply: ReplyTo.Poll });

    expect(result).toEqual({ ok: false, error: 'Copy Editor is off and not available. Ask the user to turn it on.' });
    expect(t.records('copy-editor')).toHaveLength(0);
    t.chat.close();
  });

  it('leaves an Off teammate out of the list agents see', async () => {
    const t = setup();
    t.setState('copy-editor', AgentState.Off);
    t.setState('qa-bot', AgentState.Hidden);

    const slugs = (await t.chat.team()).map((member) => member.slug);

    expect(slugs).not.toContain('copy-editor');
    expect(slugs).toContain('qa-bot');
    t.chat.close();
  });

  it('does not start an Off agent from a Feega task', async () => {
    const t = setup();
    t.setState('copy-editor', AgentState.Off);

    expect(await t.chat.task('copy-editor', 'hi')).toEqual({ ok: false, error: 'Copy Editor is off and not available. Ask the user to turn it on.' });
    t.chat.close();
  });

  it('does not let an Off agent delegate new work', async () => {
    const t = setup();
    const polisher = await t.asks('ui-polisher');
    t.setState('ui-polisher', AgentState.Off);

    expect(await t.chat.delegate({ from: polisher, task: 'x', isolation: 'project' as never })).toMatchObject({ ok: false, error: expect.stringContaining('off') });
    t.chat.close();
  });
});

describe('agents of two owners', () => {
  const role = { slug: 'ui-polisher', prompt: '', team: '' };

  it('never lets one owner reach the agent chat of another', async () => {
    const t = setup();
    const ada = (await t.chat.start(AcpId.OpenCode, role, undefined, undefined, undefined, 'ada'))!;
    await t.chat.announce('ui-polisher', 'hello from bo', 'bo');

    expect(t.rows().filter((row) => row.slug === 'ui-polisher').map((row) => row.author).sort()).toEqual(['ada', 'bo']);
    expect(JSON.stringify(t.chat.transcripts.of(ada)?.items)).not.toContain('hello from bo');
    t.chat.close();
  });

  it('never reuses the agent thread of another owner when an agent asks', async () => {
    const t = setup();
    const ada = (await t.chat.start(AcpId.OpenCode, role, undefined, undefined, undefined, 'ada'))!;
    const bo = (await t.chat.start(AcpId.OpenCode, role, undefined, undefined, undefined, 'bo'))!;

    await answered(t, (await delivered(t, ada, 'copy-editor', 'from ada')).handle);
    await answered(t, (await delivered(t, bo, 'copy-editor', 'from bo')).handle);

    const threads = t.records('copy-editor');
    expect(threads).toHaveLength(2);
    expect(new Set(threads.map((one) => one.author))).toEqual(new Set(['ada', 'bo']));
    expect(JSON.stringify(threads.find((one) => one.author === 'ada')!.items)).not.toContain('from bo');
    t.chat.close();
  });

  it('gives a delegated chat the author of the chat that asked', async () => {
    const t = setup();
    const parent = (await t.chat.start(AcpId.OpenCode, role, undefined, undefined, undefined, 'ada'))!;
    const out = await t.chat.delegate({ from: parent, task: 'echo', isolation: 'project' as never });

    expect(out.ok).toBe(true);
    expect(t.rows().find((row) => row.id === (out.ok ? out.chat : ''))?.author).toBe('ada');
    await eventually(() => t.events().some((event) => event.kind === AgentEventKind.Done));
    t.chat.close();
  });

  it('keeps a phone draft of a held agent for its own owner', async () => {
    const t = setup();
    const ada = t.chat.hold(AcpId.OpenCode, role, 'phone-1', undefined, StartKind.Opening, 'ada');
    const bo = t.chat.hold(AcpId.OpenCode, role, 'phone-2', undefined, StartKind.Opening, 'bo');

    expect(bo).not.toBe(ada);
    t.chat.close();
  });

  it('offers from a routine to the keeper, not to the last colleague who wrote to that agent', async () => {
    const t = setup(TEAM, [], undefined, 'ada');

    expect(await t.chat.offer('copy-editor', 'for bo', 'bo')).toBe(true);
    expect(await t.chat.offer('copy-editor', 'hello from a routine')).toBe(true);
    expect(t.chat.rows().filter((row) => row.slug === 'copy-editor').map((row) => row.author).sort()).toEqual(['ada', 'bo']);
    t.chat.close();
  });

  it('gives a chat started by a routine alone to the keeper', async () => {
    const t = setup(TEAM, [], undefined, 'ada');

    expect(await t.chat.offer('copy-editor', 'hello from a routine')).toBe(true);
    expect(t.rowOf('copy-editor').author).toBe('ada');
    expect(t.records('copy-editor')[0]?.author).toBe('ada');
    t.chat.close();
  });
});
