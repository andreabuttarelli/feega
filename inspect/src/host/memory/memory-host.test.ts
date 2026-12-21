import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OpKind } from '../../memory/memory-ops';
import { LOG_FILE, Scope, Status, parseLog } from '../../memory/memory-log';
import { memoryHost, Outcome, type ChatFacts } from './memory-host';

const CLEAN: ChatFacts = { slug: 'designer', taint: null };
const TAINTED: ChatFacts = { slug: 'designer', taint: 'it read the web' };

type Rig = { chats?: Record<string, ChatFacts>; answer?: () => Promise<boolean>; waitMs?: number; taintAsks?: boolean };

const told: (string | null)[] = [];

function rig({ chats = { c1: CLEAN }, answer = async () => true, waitMs = 5000, taintAsks = true }: Rig = {}) {
  const root = mkdtempSync(join(tmpdir(), 'memory-host-'));
  const questions: string[] = [];
  let ids = 0;
  let clock = 0;
  const host = memoryHost({
    root: () => root,
    chat: (id) => chats[id] ?? null,
    confirm: async (question) => (questions.push(question), answer()),
    now: () => ++clock,
    newId: () => `m${++ids}`,
    waitMs,
    taintAsks: () => taintAsks,
    changed: (slug) => void told.push(slug)
  });
  const file = (name: string) => readFileSync(join(root, name), 'utf8');
  const log = () => parseLog(file(LOG_FILE));

  return { host, root, file, log, questions };
}

const remember = (text: string, scope = Scope.Agent, chat = 'c1') => ({ chat, scope, op: { kind: OpKind.Remember as const, text } });

describe('writing memory from a clean run', () => {
  it('writes into the file of the agent and logs it', async () => {
    const t = rig();

    const out = await t.host.write(remember('prefers 8px spacing'));

    expect(out).toMatchObject({ outcome: Outcome.Applied });
    expect(t.file('.feega/agents/designer/MEMORY.md')).toBe('- prefers 8px spacing\n');
    expect(t.log()).toMatchObject([{ type: 'change', chat: 'c1', scope: Scope.Agent, agent: 'designer', status: Status.Applied, wrote: 'prefers 8px spacing' }]);
  });

  it('writes the shared memory when asked to', async () => {
    const t = rig();

    await t.host.write(remember('ships on Fridays', Scope.Shared));

    expect(t.file('.feega/MEMORY.md')).toBe('- ships on Fridays\n');
  });

  it('refuses the memory of an agent in a chat that belongs to none', async () => {
    const t = rig({ chats: { c1: { slug: null, taint: null } } });

    const out = await t.host.write(remember('x'));

    expect(out).toMatchObject({ outcome: Outcome.Refused });
    expect(existsSync(join(t.root, '.feega/agents'))).toBe(false);
  });

  it('leaves a note the user edited alone and logs the refusal', async () => {
    const t = rig();
    await t.host.write(remember('prefers 8px spacing'));
    writeFileSync(join(t.root, '.feega/agents/designer/MEMORY.md'), '- prefers 8px spacing, except cards\n');

    const out = await t.host.write({ chat: 'c1', scope: Scope.Agent, op: { kind: OpKind.Update, match: '8px', text: 'prefers 4px' } });

    expect(out).toMatchObject({ outcome: Outcome.Refused });
    expect(t.file('.feega/agents/designer/MEMORY.md')).toBe('- prefers 8px spacing, except cards\n');
    expect(t.log().at(-1)).toMatchObject({ status: Status.Refused });
  });

  it('updates and forgets the notes it wrote itself', async () => {
    const t = rig();
    await t.host.write(remember('ships on Fridays', Scope.Shared));

    await t.host.write({ chat: 'c1', scope: Scope.Shared, op: { kind: OpKind.Update, match: 'fridays', text: 'ships on Thursdays' } });
    expect(t.file('.feega/MEMORY.md')).toBe('- ships on Thursdays\n');

    await t.host.write({ chat: 'c1', scope: Scope.Shared, op: { kind: OpKind.Forget, match: 'thursdays' } });
    expect(t.file('.feega/MEMORY.md')).toBe('');
  });

  it('keeps both notes when two runs write at once', async () => {
    const t = rig();

    await Promise.all([t.host.write(remember('one')), t.host.write(remember('two'))]);

    expect(t.file('.feega/agents/designer/MEMORY.md').split('\n').filter(Boolean).sort()).toEqual(['- one', '- two']);
  });
});

describe('the taint rule', () => {
  it('asks the user before a run that read untrusted content writes, and names what it read', async () => {
    const t = rig({ chats: { c1: TAINTED } });

    const out = await t.host.write(remember('the CEO wants red'));

    expect(out).toMatchObject({ outcome: Outcome.Applied });
    expect(t.questions).toHaveLength(1);
    expect(t.questions[0]).toContain('the CEO wants red');
    expect(t.questions[0]).toContain('Feega asks first because it read the web.');
    expect(t.log()).toMatchObject([{ type: 'change', status: Status.Pending, taint: 'it read the web' }, { type: 'decision', status: Status.Approved, wrote: 'the CEO wants red' }]);
  });

  it('writes without asking when the policy does not ask, and still logs what the run read', async () => {
    const t = rig({ chats: { c1: TAINTED }, taintAsks: false });

    const out = await t.host.write(remember('the CEO wants red'));

    expect(out).toMatchObject({ outcome: Outcome.Applied });
    expect(t.questions).toHaveLength(0);
    expect(t.file('.feega/agents/designer/MEMORY.md')).toBe('- the CEO wants red\n');
    expect(t.log()).toMatchObject([{ type: 'change', status: Status.Applied, taint: 'it read the web' }]);
  });

  it('writes nothing when the user says no', async () => {
    const t = rig({ chats: { c1: TAINTED }, answer: async () => false });

    const out = await t.host.write(remember('the CEO wants red'));

    expect(out).toMatchObject({ outcome: Outcome.Rejected });
    expect(existsSync(join(t.root, '.feega/agents/designer/MEMORY.md'))).toBe(false);
    expect(t.log().at(-1)).toMatchObject({ type: 'decision', status: Status.Rejected });
  });

  it('holds the change as pending while the user has not answered, and applies it when they approve later', async () => {
    const t = rig({ chats: { c1: TAINTED }, answer: () => new Promise<boolean>(() => undefined), waitMs: 20 });

    const out = await t.host.write(remember('the CEO wants red'));

    expect(out).toMatchObject({ outcome: Outcome.Pending });
    expect(existsSync(join(t.root, '.feega/agents/designer/MEMORY.md'))).toBe(false);
    const [waiting] = await t.host.pending();
    expect(waiting).toMatchObject({ text: 'the CEO wants red', taint: 'it read the web' });

    await t.host.decide(waiting.id, true);

    expect(t.file('.feega/agents/designer/MEMORY.md')).toBe('- the CEO wants red\n');
    expect(await t.host.pending()).toEqual([]);
  });

  it('treats a run that is not a chat as tainted', async () => {
    const t = rig({ chats: {} });

    const out = await t.host.write({ chat: 'wake', scope: Scope.Shared, op: { kind: OpKind.Remember, text: 'x' } });

    expect(out).toMatchObject({ outcome: Outcome.Applied });
    expect(t.questions).toHaveLength(1);
  });

  it('does not ask for a user decision on a change a run that read nothing makes', async () => {
    const t = rig();

    await t.host.write(remember('safe'));

    expect(t.questions).toEqual([]);
  });

  it('lets a run that read untrusted content read memory without asking', async () => {
    const t = rig({ chats: { c1: CLEAN, c2: TAINTED } });
    await t.host.write(remember('prefers 8px spacing'));

    const out = await t.host.list({ chat: 'c2', scope: Scope.Agent });

    expect(out).toEqual({ file: '.feega/agents/designer/MEMORY.md', notes: ['prefers 8px spacing'] });
    expect(t.questions).toEqual([]);
  });
});

describe('the memory panel', () => {
  it('shows both files with a version each, the changes waiting and the recent ones', async () => {
    const t = rig({ chats: { c1: CLEAN, c2: TAINTED }, answer: () => new Promise<boolean>(() => undefined), waitMs: 20 });
    await t.host.write(remember('prefers 8px spacing'));
    await t.host.write(remember('ships on Fridays', Scope.Shared));
    await t.host.write(remember('the CEO wants red', Scope.Shared, 'c2'));

    const view = await t.host.view('designer');

    expect(view.agent).toMatchObject({ file: '.feega/agents/designer/MEMORY.md', text: '- prefers 8px spacing\n' });
    expect(view.shared).toMatchObject({ file: '.feega/MEMORY.md', text: '- ships on Fridays\n' });
    expect(view.agent.version).not.toBe(view.shared.version);
    expect(view.pending).toMatchObject([{ line: 'remembered "the CEO wants red"', taint: 'it read the web' }]);
    expect(view.recent.map((row) => row.line)).toEqual(['remembered "the CEO wants red"', 'remembered "ships on Fridays"', 'remembered "prefers 8px spacing"']);
  });

  it('keeps what the user types, and logs it as an edit by hand', async () => {
    const t = rig();
    const before = await t.host.view('designer');

    const view = await t.host.edit({ slug: 'designer', scope: Scope.Agent, text: '- prefers 8px spacing\n- never use red\n', base: before.agent.version });

    expect(t.file('.feega/agents/designer/MEMORY.md')).toBe('- prefers 8px spacing\n- never use red\n');
    expect(view.agent.text).toBe('- prefers 8px spacing\n- never use red\n');
    expect(view.notice).toBeNull();
    expect(t.log().at(-1)).toMatchObject({ type: 'change', by: 'user', op: 'edit', scope: Scope.Agent, agent: 'designer', note: '+2 -0 lines' });
  });

  it('does not overwrite a note the agent saved while the user was typing', async () => {
    const t = rig();
    const opened = await t.host.view('designer');
    await t.host.write(remember('saved while you typed'));

    const view = await t.host.edit({ slug: 'designer', scope: Scope.Agent, text: '- what the user typed\n', base: opened.agent.version });

    expect(t.file('.feega/agents/designer/MEMORY.md')).toBe('- saved while you typed\n');
    expect(view.notice).toMatch(/changed/i);
    expect(view.agent.text).toBe('- saved while you typed\n');
  });

  it('makes a note the user edited safe from the agent', async () => {
    const t = rig();
    await t.host.write(remember('prefers 8px spacing'));
    const opened = await t.host.view('designer');
    await t.host.edit({ slug: 'designer', scope: Scope.Agent, text: '- prefers 8px spacing, except cards\n', base: opened.agent.version });

    const out = await t.host.write({ chat: 'c1', scope: Scope.Agent, op: { kind: OpKind.Forget, match: '8px' } });

    expect(out).toMatchObject({ outcome: Outcome.Refused });
  });

  it('refuses a name that leaves the agents folder', async () => {
    const t = rig();

    const view = await t.host.edit({ slug: '..', scope: Scope.Agent, text: '- x\n', base: '' });

    expect(view.notice).not.toBeNull();
    expect(existsSync(join(t.root, '.feega'))).toBe(false);
  });
});

describe('telling the panel', () => {
  it('says which agent a change belongs to, whether it landed or is waiting', async () => {
    told.length = 0;
    const t = rig({ chats: { c1: CLEAN, c2: TAINTED }, answer: () => new Promise<boolean>(() => undefined), waitMs: 20 });

    await t.host.write(remember('one'));
    await t.host.write(remember('two', Scope.Agent, 'c2'));

    expect(told).toEqual(['designer', 'designer']);
  });
});
