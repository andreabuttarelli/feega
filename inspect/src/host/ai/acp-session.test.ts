import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentEventKind, ConfigCategory, TaskKind, TaskState, type AgentEvent, type AgentSession, type McpServerSpec } from './agent-session';
import type { TurnUsage } from '../usage/tokens';
import { openAcpAgent } from './acp-session';
import { ActionClass } from '../governance/action-class';
import { Mode, allMode } from '../governance/policy-table';
import { Policy, type Stance } from './permission-policy';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const SHOT_SERVER = { name: 'feega', command: '/usr/bin/node', args: ['/ext/mcp.cjs'], env: { FEEGA_PROJECT: '/work/app' } };

const open = async (policy: Stance = Policy.Ask, flags: string[] = [], resume: string | null = null, preferred: Record<string, string> = {}, mcp: McpServerSpec[] = [SHOT_SERVER], directories: string[] = [], fork: string | null = null) => {
  const dir = mkdtempSync(join(tmpdir(), 'acp-'));
  const events: AgentEvent[] = [];
  const written: Record<string, string> = {};
  const session = await openAcpAgent(
    { command: process.execPath, args: [FAKE, ...flags] },
    {
      chat: 'c1',
      from: 0,
      cwd: dir,
      resume,
      fork,
      preferred,
      mcp,
      directories,
      policy: () => policy,
      emit: (event) => events.push(event),
      files: {
        read: async (path) => readFileSync(path, 'utf8'),
        write: async (path, content) => void (written[path] = content)
      }
    }
  );
  return { dir, events, written, session };
};

const openWith = async (flags: string[], leftRulesOff: () => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'acp-'));
  const session = await openAcpAgent(
    { command: process.execPath, args: [FAKE, ...flags] },
    { chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, emit: () => undefined, leftRulesOff, files: { read: async (path) => readFileSync(path, 'utf8'), write: async () => undefined } }
  );

  return { session };
};

const sessions: AgentSession[] = [];

afterEach(() => sessions.splice(0).forEach((s) => s.close()));

describe('a project opened through a linked folder', () => {
  it('runs the agent in the real folder and names files by the folder the person opened', async () => {
    const real = realpathSync(mkdtempSync(join(tmpdir(), 'acp-real-')));
    const link = join(realpathSync(mkdtempSync(join(tmpdir(), 'acp-link-'))), 'site');
    symlinkSync(real, link);
    const events: AgentEvent[] = [];
    const written: string[] = [];
    const session = await openAcpAgent(
      { command: process.execPath, args: [FAKE] },
      { chat: 'c1', from: 0, cwd: link, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Auto, emit: (event) => events.push(event), files: { read: async () => '', write: async (path) => void written.push(path) } }
    );
    sessions.push(session);

    await session.send('cwd', []);
    await session.send(`write ${join(real, 'page.svelte')}`, []);
    await session.send('titled title.svelte', []);
    session.flush?.();

    expect(events.flatMap((event) => (event.kind === AgentEventKind.Text ? [event.text] : [])).join('')).toContain(real);
    expect(written).toEqual([join(link, 'page.svelte')]);
    expect(events.flatMap((event) => (event.kind === AgentEventKind.Tool ? (event.tool.paths ?? []) : []))).toContain(join(link, 'title.svelte'));
  });
});

describe('the environment of the agent process', () => {
  it('keeps the host share credentials out and leaves the rest', async () => {
    const dump = join(mkdtempSync(join(tmpdir(), 'acp-env-')), 'env.json');
    process.env.FEEGA_SHARE_HOST_TOKEN = 'host-secret';
    process.env.DATABASE_URL = 'postgres://app';

    try {
      const { session } = await open(Policy.Ask, [`envfile=${dump}`]);
      sessions.push(session);
      await eventually(() => existsSync(dump));
      const seen = JSON.parse(readFileSync(dump, 'utf8'));

      expect(seen.DATABASE_URL).toBe('postgres://app');
      expect(seen).not.toHaveProperty('FEEGA_SHARE_HOST_TOKEN');
    } finally {
      delete process.env.FEEGA_SHARE_HOST_TOKEN;
      delete process.env.DATABASE_URL;
    }
  });
});

describe('steering a running turn', () => {
  it('injects a message into the turn the agent is running', async () => {
    const { events, session } = await open(Policy.Ask, ['steering']);
    sessions.push(session);

    const turn = session.send('slow 300');
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Text));
    const taken = await session.steer?.('add a footer');
    await turn;

    expect(taken).toBe(true);
    expect(events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toContain('steered: add a footer');
  });

  it('is refused when no turn is running, so the caller prompts instead', async () => {
    const { session } = await open(Policy.Ask, ['steering']);
    sessions.push(session);

    expect(await session.steer?.('add a footer')).toBe(false);
  });

  it('is not offered by an agent that does not advertise it', async () => {
    const { session } = await open();
    sessions.push(session);

    expect(session.steer).toBeUndefined();
  });
});

describe('the ACP session', () => {
  it('streams the reply text then reports the turn done', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('hello');

    const text = events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(text).toBe('Hello');
    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
  });

  it('asks before a write and lands it through the editor when allowed', async () => {
    const { dir, events, written, session } = await open();
    sessions.push(session);
    const target = join(dir, 'a.txt');

    const turn = session.send(`write ${target}`);
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));
    const ask = events.find((e) => e.kind === AgentEventKind.Permission)!;
    expect(ask.kind === AgentEventKind.Permission && ask.tool.diffs[0].path).toBe(target);
    expect(written).toEqual({});

    if (ask.kind === AgentEventKind.Permission) {
      session.answer(ask.id, ask.options.find((o) => o.allows)!.id);
    }
    await turn;

    expect(written[target]).toBe('written by the agent\n');
  });

  it('writes nothing when the permission is rejected', async () => {
    const { dir, events, written, session } = await open();
    sessions.push(session);

    const turn = session.send(`write ${join(dir, 'a.txt')}`);
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));
    const ask = events.find((e) => e.kind === AgentEventKind.Permission)!;
    if (ask.kind === AgentEventKind.Permission) {
      session.answer(ask.id, ask.options.find((o) => !o.allows)!.id);
    }
    await turn;

    expect(written).toEqual({});
    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'denied')).toBe(true);
  });

  it('serves file reads from the editor', async () => {
    const { dir, events, session } = await open();
    sessions.push(session);
    const file = join(dir, 'in.txt');
    writeFileSync(file, 'from disk');

    await session.send(`read ${file}`);

    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'from disk')).toBe(true);
  });

  it('cancels a running turn', async () => {
    const { events, session } = await open();
    sessions.push(session);

    const turn = session.send('wait');
    await new Promise((resolve) => setTimeout(resolve, 100));
    await session.cancel();
    await turn;

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'cancelled' });
  });

  it('reports the plan', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('plan');

    expect(events.find((e) => e.kind === AgentEventKind.Plan)).toEqual({ kind: AgentEventKind.Plan, entries: [{ content: 'step one', status: 'in_progress' }] });
  });

  it('marks a background subagent from standard tool call data, without Claude metadata', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('standardagent');

    const tool = events.flatMap((e) => (e.kind === AgentEventKind.Tool ? [e.tool] : [])).find((one) => one.id === 'agent-std');
    expect(tool).toMatchObject({ subagent: 'Audit accessibility', background: true });
  });

  it('reports a background subagent the standard subagent_update announces and ends', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('subagentupdate');

    expect(events.filter((e) => e.kind === AgentEventKind.Task).map((e) => e.task)).toEqual([
      { id: 'child-1', kind: TaskKind.Subagent, title: 'Audit headings', status: 'running', state: TaskState.Running },
      { id: 'child-1', kind: TaskKind.Subagent, title: 'Audit headings', status: 'idle', state: TaskState.Done }
    ]);
  });

  it('never delivers an async task update the SDK schema rejects, and keeps the session alive', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const { events, session } = await open();
      sessions.push(session);

      await session.send('asynctask');

      expect(events.some((e) => e.kind === AgentEventKind.Task)).toBe(false);
      expect(events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('')).toBe('after');
      expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
    } finally {
      spy.mockRestore();
    }
  });

  it('reports a command that outlives its tool call until its process exits', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('outlive 1');
    await eventually(() => events.filter((e) => e.kind === AgentEventKind.Task).length >= 2);

    expect(events.filter((e) => e.kind === AgentEventKind.Task).map((e) => e.task)).toEqual([
      { id: 'bg-1', kind: TaskKind.Command, title: 'sleep 1', status: 'sleep 1', command: 'sleep 1', state: TaskState.Running },
      { id: 'bg-1', kind: TaskKind.Command, title: 'sleep 1', status: 'sleep 1', command: 'sleep 1', state: TaskState.Done }
    ]);
  });

  it('marks the Task calls as subagents and their child calls with the parent', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('subagents 0');

    const tools = events.flatMap((e) => (e.kind === AgentEventKind.Tool ? [e.tool] : []));
    expect(tools.filter((t) => t.subagent).map((t) => [t.id, t.subagent])).toEqual(expect.arrayContaining([['task-1', 'Audit headings'], ['task-2', 'Check contrast'], ['task-3', 'Find dead links']]));
    expect(tools.find((t) => t.id === 'task-1' && t.status === 'done')).toMatchObject({ subagent: 'Audit headings' });
    expect(tools.find((t) => t.id === 'child-1')).toMatchObject({ parent: 'task-1', title: 'Read app.css' });
    expect(tools.find((t) => t.id === 'child-1')?.subagent).toBeUndefined();
  });

  it('keeps the turn open while a foreground Task call runs, and still hears the calls it makes', async () => {
    const { events, session } = await open();
    sessions.push(session);
    let ended = false;

    const turn = session.send('subagents 250').then(() => (ended = true));
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Tool && e.tool.id === 'child-3'));

    expect(ended).toBe(false);
    await turn;
    expect(ended).toBe(true);
  });

  it('reports the modes the agent advertises', async () => {
    const { events, session } = await open();
    sessions.push(session);

    const modes = events.find((e) => e.kind === AgentEventKind.Modes);

    expect(modes).toMatchObject({ current: 'default', available: [{ id: 'default', name: 'Default' }, { id: 'acceptEdits' }, { id: 'plan', description: 'Plan without editing' }] });
  });

  it('switches the agent mode and reports it', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.setMode('plan');
    await eventually(() => events.filter((e) => e.kind === AgentEventKind.Modes).length > 1);

    expect(events.filter((e) => e.kind === AgentEventKind.Modes).at(-1)).toMatchObject({ current: 'plan' });
  });

  describe('an agent that starts in its own auto mode', () => {
    const AUTO = ['auto-start'];
    const modeIds = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Modes ? [e.current] : []));

    it('is moved to the mode that asks, so the rules apply', async () => {
      const { events, session } = await open(Policy.Ask, AUTO);
      sessions.push(session);

      expect(modeIds(events).at(-1)).toBe('default');
    });

    it('says it left the mode that skips the rules', async () => {
      let left = 0;
      const { session } = await openWith(AUTO, () => (left += 1));
      sessions.push(session);

      expect(left).toBe(1);
    });

    it('stays in the mode the user picks afterwards', async () => {
      const { events, session } = await open(Policy.Ask, AUTO);
      sessions.push(session);

      await session.setMode('bypassPermissions');
      await eventually(() => modeIds(events).at(-1) === 'bypassPermissions');

      expect(modeIds(events).at(-1)).toBe('bypassPermissions');
    });
  });

  const configs = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Config ? [e.options] : []));

  it('reports the model and effort options the agent advertises and skips the others', async () => {
    const { events, session } = await open();
    sessions.push(session);

    expect(configs(events).at(0)).toEqual([
      { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet', description: 'Balanced' }, { id: 'haiku', name: 'Haiku', description: 'Fast' }] },
      { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'medium', values: [{ id: 'low', name: 'Low', description: '' }, { id: 'medium', name: 'Medium', description: '' }, { id: 'high', name: 'High', description: '' }] }
    ]);
  });

  it('changes an option and reports the new current value', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.setConfig('model', 'haiku');

    expect(configs(events).at(-1)?.find((o) => o.id === 'model')?.current).toBe('haiku');
  });

  it('follows an option the agent changes by itself', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('retune');

    expect(configs(events).at(-1)?.find((o) => o.id === 'effort')?.current).toBe('high');
  });

  it('reports the context usage the agent sends', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('usage');

    expect(events.filter((e) => e.kind === AgentEventKind.Usage)).toEqual([{ kind: AgentEventKind.Usage, used: 53000, size: 200000 }]);
  });

  it('applies the preferred values the agent offers', async () => {
    const { events, session } = await open(Policy.Ask, [], null, { model: 'haiku', effort: 'high' });
    sessions.push(session);

    const last = configs(events).at(-1) ?? [];
    expect(last.map((o) => o.current)).toEqual(['haiku', 'high']);
  });

  it('ignores a preferred value the agent does not offer', async () => {
    const { events, session } = await open(Policy.Ask, [], null, { model: 'gone', effort: 'high' });
    sessions.push(session);

    const last = configs(events).at(-1) ?? [];
    expect(last.map((o) => o.current)).toEqual(['sonnet', 'high']);
  });

  describe('an agent that advertises session models instead of config options', () => {
    const MODELS_FLAG = ['models'];

    it('shows its models as the model picker', async () => {
      const { events, session } = await open(Policy.Ask, MODELS_FLAG);
      sessions.push(session);

      expect(configs(events).at(-1)).toEqual([
        { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet', description: 'Balanced' }, { id: 'haiku', name: 'Haiku', description: 'Fast' }] }
      ]);
    });

    it('switches the model and reports the new current value', async () => {
      const { events, session } = await open(Policy.Ask, MODELS_FLAG);
      sessions.push(session);

      await session.setConfig('model', 'haiku');

      expect(configs(events).at(-1)?.find((o) => o.id === 'model')?.current).toBe('haiku');
    });

    it('applies the preferred model the agent offers', async () => {
      const { events, session } = await open(Policy.Ask, MODELS_FLAG, null, { model: 'haiku' });
      sessions.push(session);

      expect(configs(events).at(-1)?.map((o) => o.current)).toEqual(['haiku']);
    });

    it('shows the models of a resumed session', async () => {
      const { events, session } = await open(Policy.Ask, ['load', ...MODELS_FLAG], 'fake-session');
      sessions.push(session);

      expect(configs(events).at(-1)?.map((o) => o.id)).toEqual(['model']);
    });
  });

  it('infers model and effort categories from select option ids when category is omitted', async () => {
    const { events, session } = await open(Policy.Ask, ['uncategorized']);
    sessions.push(session);

    expect(configs(events).at(0)).toEqual([
      { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet', description: 'Balanced' }, { id: 'haiku', name: 'Haiku', description: 'Fast' }] },
      { id: 'reasoning_effort', name: 'Reasoning effort', category: ConfigCategory.Effort, current: 'medium', values: [{ id: 'low', name: 'Low', description: '' }, { id: 'medium', name: 'Medium', description: '' }, { id: 'high', name: 'High', description: '' }] },
      { id: 'thought_level', name: 'Thought level', category: ConfigCategory.Effort, current: 'medium', values: [{ id: 'low', name: 'Low', description: '' }, { id: 'medium', name: 'Medium', description: '' }, { id: 'high', name: 'High', description: '' }] }
    ]);
  });

  it('emits an empty config event when a new session exposes neither models nor config options', async () => {
    const { events, session } = await open(Policy.Ask, ['no-models']);
    sessions.push(session);

    expect(configs(events)).toEqual([[]]);
  });

  it('answers a write itself when the policy allows edits', async () => {
    const { dir, events, written, session } = await open(Policy.Edits);
    sessions.push(session);
    const target = join(dir, 'a.txt');

    await session.send(`write ${target}`);

    expect(events.some((e) => e.kind === AgentEventKind.Permission)).toBe(false);
    expect(written[target]).toBe('written by the agent\n');
  });

  it('refuses a write on its own when the table blocks edits', async () => {
    const { dir, events, written, session } = await open({ table: { ...allMode(Mode.Ask), [ActionClass.Edit]: Mode.Block } });
    sessions.push(session);

    await session.send(`write ${join(dir, 'a.txt')}`);

    expect(events.some((e) => e.kind === AgentEventKind.Permission)).toBe(false);
    expect(written).toEqual({});
    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'denied')).toBe(true);
  });

  it('refuses a write into a credentials folder even when everything is allowed', async () => {
    const { dir, events, written, session } = await open(Policy.Auto);
    sessions.push(session);

    await session.send(`write ${join(dir, '.ssh', 'config')}`);

    expect(written).toEqual({});
    expect(events.some((e) => e.kind === AgentEventKind.Notice && /SSH key folder/.test(e.text))).toBe(true);
  });

  it('refuses to read a credentials file for the agent', async () => {
    const { dir, events, session } = await open(Policy.Auto);
    sessions.push(session);
    const key = join(dir, '.ssh', 'id_rsa');
    mkdirSync(join(dir, '.ssh'));
    writeFileSync(key, 'PRIVATE');

    await session.send(`read ${key}`).catch(() => undefined);

    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text.includes('PRIVATE'))).toBe(false);
    expect(events.some((e) => e.kind === AgentEventKind.Notice)).toBe(true);
  });

  it('sends on its own under Allow all when the run read nothing untrusted', async () => {
    const { events, session } = await open(Policy.Auto);
    sessions.push(session);

    await session.send('send');

    expect(events.some((e) => e.kind === AgentEventKind.Permission)).toBe(false);
    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'sent')).toBe(true);
  });

  it('marks the run tainted after a fetch and asks before it sends', async () => {
    const { events, session } = await open(Policy.Auto);
    sessions.push(session);

    await session.send('ingest');
    void session.send('send');
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));

    const notices = events.flatMap((e) => (e.kind === AgentEventKind.Notice ? [e.text] : []));
    expect(notices[0]).toMatch(/read a web page/);
    expect(notices[1]).toMatch(/needs your approval/);
  });

  describe('the auto-reviewer', () => {
    const runs = { table: allMode(Mode.Allow) };

    it('is off by default: a risky command runs when the table allows it', async () => {
      const { events, session } = await open(runs);
      sessions.push(session);

      await session.send('exec git+reset+--hard+HEAD');

      expect(events.some((e) => e.kind === AgentEventKind.Permission)).toBe(false);
      expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'ran')).toBe(true);
    });

    it('asks before a risky command when it is on, and says why', async () => {
      const { events, session } = await open({ ...runs, review: true });
      sessions.push(session);

      void session.send('exec git+reset+--hard+HEAD');
      await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));

      const ask = events.find((e) => e.kind === AgentEventKind.Permission);
      expect(ask?.kind === AgentEventKind.Permission && ask.reason).toMatch(/hard reset/);
    });

    it('lets a harmless command through when it is on', async () => {
      const { events, session } = await open({ ...runs, review: true });
      sessions.push(session);

      await session.send('exec ls');

      expect(events.some((e) => e.kind === AgentEventKind.Permission)).toBe(false);
      expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'ran')).toBe(true);
    });
  });

  it('still asks for a write when the policy is Ask every time', async () => {
    const { dir, events, session } = await open(Policy.Ask);
    sessions.push(session);

    void session.send(`write ${join(dir, 'a.txt')}`);
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));
  });

  it('never signs in a background start, and still signs in the start a person asked for', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'acp-auth-')), 'calls.log');
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const deps = { chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, probe: true as const, emit: () => undefined, files: { read: async () => '', write: async () => undefined } };

    await expect(openAcpAgent({ command: process.execPath, args: [FAKE, 'login', `authlog=${log}`] }, deps)).rejects.toThrow();
    expect(existsSync(log) ? readFileSync(log, 'utf8') : '').toBe('');

    const { events, session } = await open(Policy.Ask, ['login', `authlog=${log}`]);
    sessions.push(session);

    await session.send('hello');

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
    expect(readFileSync(log, 'utf8')).toBe('fake_login\n');
  });

  it('resumes the agent session without replaying its history into the transcript', async () => {
    const { events, session } = await open(Policy.Ask, ['load'], 'old-session');
    sessions.push(session);

    expect(session.resumed).toBe(true);
    expect(session.id).toBe('old-session');
    expect(events.some((e) => e.kind === AgentEventKind.Text)).toBe(false);
    expect(events.find((e) => e.kind === AgentEventKind.Modes)).toMatchObject({ current: 'plan' });
  });

  it('continues in a copy of the session and leaves the original alone', async () => {
    const { events, session } = await open(Policy.Ask, ['fork'], null, {}, [], [], 'old-session');
    sessions.push(session);

    expect(session.resumed).toBe(true);
    expect(session.id).toBe('forked-session');
    expect(events.some((e) => e.kind === AgentEventKind.Text)).toBe(false);
  });

  it('starts a new session when the agent cannot fork one', async () => {
    const { session } = await open(Policy.Ask, ['load'], null, {}, [], [], 'old-session');
    sessions.push(session);

    expect(session.resumed).toBe(false);
    expect(session.id).toBe('fake-session');
  });

  it('starts a new session when the agent cannot load one', async () => {
    const { session } = await open(Policy.Ask, [], 'old-session');
    sessions.push(session);

    expect(session.resumed).toBe(false);
    expect(session.id).toBe('fake-session');
  });

  const said = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');

  describe('tools served by the editor', () => {
    it('hands the agent the MCP servers of the editor when the session starts', async () => {
      const { events, session } = await open();
      sessions.push(session);

      await session.send('mcp');

      expect(JSON.parse(said(events))).toEqual([{ name: 'feega', command: '/usr/bin/node', args: ['/ext/mcp.cjs'], env: [{ name: 'FEEGA_PROJECT', value: '/work/app' }] }]);
    });

    it('hands them over again when it resumes a session', async () => {
      const { events, session } = await open(Policy.Ask, ['load'], 'old-session');
      sessions.push(session);

      await session.send('mcp');

      expect(JSON.parse(said(events))).toHaveLength(1);
    });
  });

  describe('remote tool servers', () => {
    const REMOTE: McpServerSpec[] = [
      { name: 'web', type: 'http', url: 'https://web.dev/mcp', headers: { Authorization: 'Bearer t' } },
      { name: 'old', type: 'sse', url: 'https://old.dev/sse', headers: {} }
    ];

    it('hands over the http servers with their headers and drops the kinds the agent does not take', async () => {
      const { events, session } = await open(Policy.Ask, [], null, {}, [SHOT_SERVER, ...REMOTE]);
      sessions.push(session);

      await session.send('mcp');

      expect(JSON.parse(said(events)).map((s: { name: string }) => s.name)).toEqual(['feega', 'web']);
      expect(JSON.parse(said(events))[1]).toEqual({ type: 'http', name: 'web', url: 'https://web.dev/mcp', headers: [{ name: 'Authorization', value: 'Bearer t' }] });
    });
  });

  describe('the other projects of a workspace', () => {
    it('adds them to the session so the agent loads their skills', async () => {
      const { events, session } = await open(Policy.Ask, [], null, {}, [SHOT_SERVER], ['/work/landing']);
      sessions.push(session);

      await session.send('dirs');

      expect(JSON.parse(said(events))).toEqual(['/work/landing']);
    });

    it('adds them again when it resumes a session', async () => {
      const { events, session } = await open(Policy.Ask, ['load'], 'old-session', {}, [SHOT_SERVER], ['/work/landing']);
      sessions.push(session);

      await session.send('dirs');

      expect(JSON.parse(said(events))).toEqual(['/work/landing']);
    });
  });

  describe('screenshots in the prompt', () => {
    it('reports that the agent takes images when it advertises it', async () => {
      const { session } = await open(Policy.Ask, ['images']);
      sessions.push(session);

      expect(session.images).toBe(true);
    });

    it('reports no images for an agent that does not advertise them', async () => {
      const { session } = await open();
      sessions.push(session);

      expect(session.images).toBe(false);
    });

    const promptLog = () => join(mkdtempSync(join(tmpdir(), 'acp-log-')), 'prompts.jsonl');
    const promptsIn = (log: string) => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []);

    it('sends the images as image blocks before the text', async () => {
      const log = promptLog();
      const { events, session } = await open(Policy.Ask, ['images', `log=${log}`]);
      sessions.push(session);

      await session.send('seen', [{ mimeType: 'image/png', data: 'iVBORw0K' }, { mimeType: 'image/jpeg', data: 'AAAA' }]);

      expect(promptsIn(log)).toEqual([[{ type: 'image', data: 'iVBORw0K', mimeType: 'image/png' }, { type: 'image', data: 'AAAA', mimeType: 'image/jpeg' }, { type: 'text', text: 'seen' }]]);
      expect(said(events)).toBe('Received 2 images (png, jpg)');
    });

    it('drops the images for an agent that cannot take them', async () => {
      const log = promptLog();
      const { events, session } = await open(Policy.Ask, [`log=${log}`]);
      sessions.push(session);

      await session.send('seen', [{ mimeType: 'image/png', data: 'iVBORw0K' }]);

      expect(promptsIn(log)).toEqual([[{ type: 'text', text: 'seen' }]]);
      expect(said(events)).toBe('Received 0 images ()');
    });
  });
});

const failures = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Failed ? [e.reason] : []));

describe('a misbehaving agent', () => {
  it('answers a CRLF framed agent like any other', async () => {
    const { events, session } = await open(Policy.Ask, ['crlf']);
    sessions.push(session);

    await session.send('hello');

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
  });

  it('never answers a banner line on stdout as if it were a bad message', async () => {
    const record = join(mkdtempSync(join(tmpdir(), 'acp-')), 'received.txt');
    const { events, session } = await open(Policy.Ask, ['noise', `received=${record}`]);
    sessions.push(session);

    await session.send('hello');

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
    expect(readFileSync(record, 'utf8')).not.toContain('-32700');
  });

  it('reports the first stderr line when the agent dies on start', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const events: AgentEvent[] = [];
    const deps = { chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, emit: (e: AgentEvent) => events.push(e), files: { read: async () => '', write: async () => undefined } };

    await expect(openAcpAgent({ command: process.execPath, args: [FAKE, 'crash=Unknown arguments: acp'] }, deps)).rejects.toThrow('the agent exited (1): Unknown arguments: acp');
  });

  it('reports a death mid session once, with its first stderr line', async () => {
    const { events, session } = await open(Policy.Ask, ['die=Segmentation fault']);
    sessions.push(session);

    await session.send('hello');
    await session.send('hello');
    await eventually(() => failures(events).length > 0);

    expect(failures(events)).toEqual(['the agent exited (1): Segmentation fault']);
  });

  it('names the signal when the agent is killed instead of reporting a null code', async () => {
    const { events, session } = await open(Policy.Ask, ['kill=SIGKILL']);
    sessions.push(session);

    await session.send('hello');
    await eventually(() => failures(events).length > 0);

    expect(failures(events)).toEqual(['the agent exited (SIGKILL)']);
  });
});

describe('a streamed reply', () => {
  it('reaches the chat in frame-sized pieces, in order, before the turn ends', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('stream 2');

    const kinds = events.map((e) => e.kind);
    const texts = events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : []));
    const thoughts = events.flatMap((e) => (e.kind === AgentEventKind.Thought ? [e.text] : []));

    expect(texts.join('')).toContain('The **pricing page** has three plans');
    expect(texts.join('')).toContain('I will align both to the 32px scale.');
    expect(thoughts.join('')).toBe('Checking the pricing page before I touch it.');
    expect(texts.length).toBeGreaterThan(1);
    expect(texts.length).toBeLessThan(texts.join('').length / 3);
    expect(kinds.lastIndexOf(AgentEventKind.Text)).toBeLessThan(kinds.indexOf(AgentEventKind.Done));
    expect(kinds.lastIndexOf(AgentEventKind.Thought)).toBeLessThan(kinds.indexOf(AgentEventKind.Text));
  });
});

describe('a file an import just wrote', () => {
  const openSealed = async (yes: boolean) => {
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const asked: string[][] = [];
    const written: string[] = [];
    const session: AgentSession = await openAcpAgent(
      { command: process.execPath, args: [FAKE] },
      {
        chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Auto,
        emit: (event) => {
          if (event.kind === AgentEventKind.Permission) {
            asked.push(event.rewrites ?? []);
            setTimeout(() => session.answer(event.id, yes ? 'allow' : 'reject'));
          }
        },
        files: { read: async () => '', write: async (path) => void written.push(path) }
      }
    );
    sessions.push(session);

    return { dir: realpathSync(dir), written, asked, session };
  };

  it('is not written again in the same turn without the person', async () => {
    const { written, asked, session } = await openSealed(false);

    await session.send('applied src/page.svelte', []);

    expect(asked).toEqual([['src/page.svelte']]);
    expect(written).toEqual([]);
  });

  it('is written when the person agrees', async () => {
    const { written, session } = await openSealed(true);

    await session.send('applied src/page.svelte', []);

    expect(written).toHaveLength(1);
  });

  it('is an ordinary file again in the next turn', async () => {
    const { dir, written, asked, session } = await openSealed(false);

    await session.send('applied src/page.svelte', []);
    await session.send(`write ${join(dir, 'src/page.svelte')}`, []);

    expect(asked).toHaveLength(1);
    expect(written).toHaveLength(1);
  });
});

describe('an agent that reports its limits', () => {
  const openAsking = async (flags: string[]) => {
    const heard: unknown[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const session = await openAcpAgent(
      { command: process.execPath, args: [FAKE, ...flags] },
      { chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, emit: () => undefined, onQuota: (quota) => heard.push(quota), files: { read: async () => '', write: async () => undefined } }
    );
    sessions.push(session);

    return { session, heard };
  };

  it('answers when asked and passes on what it sends by itself', async () => {
    const { session, heard } = await openAsking(['quota']);

    expect(await session.quota?.()).toEqual({ windows: [{ window: 'PT5H', percent: 41 }] });
    await session.send('limits', []);
    await eventually(() => heard.length > 0);

    expect(heard).toEqual([{ windows: [{ window: 'PT5H', percent: 90 }] }]);
  });

  it('is not asked when it does not say it can', async () => {
    const { session } = await openAsking([]);

    expect(session.quota).toBeUndefined();
  });
});

describe('an agent that says what a session cost', () => {
  it('passes on the running total with its session', async () => {
    const heard: unknown[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const session = await openAcpAgent(
      { command: process.execPath, args: [FAKE] },
      { chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, emit: () => undefined, onCost: (cost) => heard.push(cost), files: { read: async () => '', write: async () => undefined } }
    );
    sessions.push(session);

    await session.send('priced', []);
    await eventually(() => heard.length > 0);

    expect(heard).toEqual([{ session: session.id, amount: 0.4, currency: 'USD', carried: false }]);
  });

  it('hands over what an answer used, with its model and a fresh id', async () => {
    const heard: TurnUsage[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const session = await openAcpAgent(
      { command: process.execPath, args: [FAKE] },
      { chat: 'c1', from: 0, cwd: dir, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, emit: () => undefined, onTokens: (turn) => heard.push(turn), files: { read: async () => '', write: async () => undefined } }
    );
    sessions.push(session);

    await session.send('billed', []);
    await session.send('billed', []);

    expect(heard.map((turn) => turn.rows.map((row) => row.model))).toEqual([['claude-sonnet-5-6'], ['claude-sonnet-5-6']]);
    expect(heard[0]!.id).not.toBe(heard[1]!.id);
  });
});
