import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord, type ChatRuns } from './ai-chat';
import { AgentEventKind, ToolStatus, type AgentEvent, type AgentFiles, type AgentSession, type DiffView } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';
import { ItemKind } from './transcript';

function setup(kept: ChatRecord[] = [], options: { runs?: ChatRuns; uniqueIds?: boolean } = {}) {
  const folder = () => mkdtempSync(join(tmpdir(), 'ai-chat-folder-'));
  const project = folder();
  const other = folder();
  const seen = { root: project, prompts: [] as string[], sentIn: [] as { cwd: string; prompt: string }[], opened: [] as string[], recorded: [] as string[], files: null as AgentFiles | null, filesBy: new Map<string, AgentFiles>(), emitBy: new Map<string, (event: AgentEvent) => void>(), stopped: [] as string[], openedBy: new Map<string, string[]>(), resumedBy: new Map<string, (string | null)[]>(), start: Promise.resolve() };
  const finish: (() => void)[] = [];
  let stored = kept;
  const chat = aiChat({
    root: () => seen.root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: async (_launch, deps) => {
      await seen.start;
      seen.opened.push(deps.cwd);
      seen.openedBy.set(deps.chat, [...(seen.openedBy.get(deps.chat) ?? []), deps.cwd]);
      seen.resumedBy.set(deps.chat, [...(seen.resumedBy.get(deps.chat) ?? []), deps.resume]);
      seen.files = deps.files;
      seen.filesBy.set(deps.chat, deps.files);
      seen.emitBy.set(deps.chat, deps.emit);

      return {
        id: 's1',
        resumed: false,
        images: false,
        working: false,
        seen: () => 0,
        send: (prompt) => {
          seen.prompts.push(prompt);
          seen.sentIn.push({ cwd: deps.cwd, prompt });

          return new Promise<void>((done) => finish.push(() => (deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' }), done())));
        },
        cancel: async () => undefined,
        answer: () => undefined,
        setMode: async () => undefined,
        setConfig: async () => undefined,
        close: () => undefined,
        stop: () => void seen.stopped.push(deps.cwd)
      } satisfies AgentSession;
    },
    confirm: async () => true,
    where: (dir) => `project: ${dir}`,
    view: () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [], env: {} }), runtime: () => ({}) as never },
    post: () => undefined,
    write: async (path, content) => writeFileSync(join(seen.root, path), content),
    record: async (path) => void seen.recorded.push(`${seen.root}/${path}`),
    policy: { get: () => Policy.Ask, set: () => undefined, runnerAuto: () => undefined },
    runs: options.runs,
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: (() => { let next = 0; return () => (options.uniqueIds ? `chat-${++next}` : 'one'); })(),
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(project, 'images'), maxBytes: 1024 * 1024 }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });

  const undo = () => stored[0].items.flatMap((item) => ('takeBack' in item && item.takeBack ? [item.takeBack] : []))[0];

  return { chat, seen: Object.assign(seen, { undo }), finish, project, other, stored: () => stored };
}

it('keeps a working agent in its folder when the person looks at another branch', async () => {
  const { chat, seen, finish, project, other } = setup();
  await chat.start(AcpId.OpenCode);
  const turn = chat.send('make it blue', null);
  await expect.poll(() => finish.length).toBe(1);

  seen.root = other;

  expect(chat.rows()[0]).toMatchObject({ running: true, cwd: project });
  finish[0]();
  await turn;
});

it('tells the agent on the next message that the person looks at another folder, and only then', async () => {
  const { chat, seen, finish, project, other } = setup();
  await chat.start(AcpId.OpenCode);
  const first = chat.send('make it blue', null);
  await expect.poll(() => finish.length).toBe(1);
  finish[0]();
  await first;

  seen.root = other;
  const second = chat.send('now green', null);
  await expect.poll(() => finish.length).toBe(2);
  finish[1]();
  await second;

  expect(seen.prompts[0]).not.toContain('another version');
  expect(seen.prompts[1]).toContain('another version');
  expect(seen.prompts[1]).toContain(other);
  expect(seen.prompts[1]).toContain(project);
  expect(chat.rows()[0].cwd).toBe(other);
});

it('writes in the folder it works in, not in the one on screen', async () => {
  const { chat, seen, finish, project, other } = setup();
  await chat.start(AcpId.OpenCode);
  const turn = chat.send('make it blue', null);
  await expect.poll(() => finish.length).toBe(1);

  seen.root = other;
  await seen.files!.write(join(project, 'a.css'), 'blue');
  finish[0]();
  await turn;

  expect(readFileSync(join(project, 'a.css'), 'utf8')).toBe('blue');
  expect(existsSync(join(other, 'a.css'))).toBe(false);
  expect(seen.recorded).toEqual([]);
});

it('keeps Undo for the folder where the turn worked', async () => {
  const { chat, seen, finish, project, other } = setup();
  await chat.start(AcpId.OpenCode);
  const turn = chat.send('make it blue', null);
  await expect.poll(() => finish.length).toBe(1);
  seen.root = other;
  await seen.files!.write(join(project, 'a.css'), 'blue');
  finish[0]();
  await turn;
  const id = seen.undo();

  const applied: string[] = [];
  const apply = async () => (applied.push(seen.root), { ok: true as const });

  expect(await chat.takeBack('one', id, apply)).toMatchObject({ ok: false });
  seen.root = project;
  expect(await chat.takeBack('one', id, apply)).toEqual({ ok: true });
  expect(applied).toEqual([project]);
});

it('counts an agent that is still starting as working in its folder', async () => {
  const { chat, seen, finish, project } = setup();
  let begin = () => undefined as void;
  await chat.start(AcpId.OpenCode);
  seen.start = new Promise((go) => (begin = go));
  const turn = chat.send('make it blue', null);

  await expect.poll(() => chat.working()).toEqual([project]);
  begin();
  await expect.poll(() => finish.length).toBe(1);
  finish[0]();
  await turn;

  expect(chat.working()).toEqual([]);
});

it('lists a chat from before a restart where it worked, not in the folder on screen', async () => {
  const before = setup();
  await before.chat.start(AcpId.OpenCode);
  const turn = before.chat.send('make it blue', null);
  await expect.poll(() => before.finish.length).toBe(1);
  before.finish[0]();
  await turn;

  const after = setup(before.stored());

  expect(after.chat.rows()[0].cwd).toBe(before.project);
});

it('lists a chat saved without a folder where Feega started, also after another folder opens', () => {
  const old: ChatRecord = { id: 'old', agent: AcpId.OpenCode, title: 'old', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] };
  const { chat, seen, project, other } = setup([old]);
  chat.list();

  seen.root = other;

  expect(chat.rows()[0].cwd).toBe(project);
});

it('tells the agent when the context comes from another folder, naming its branch and saying where this chat works', async () => {
  const { chat, seen, finish, project, other } = setup();
  await chat.start(AcpId.OpenCode);
  const context = `Feega selection\nsource: src/Hero.tsx:12:5\nversion: feature at abc1234, in ${other}`;
  const turn = chat.send('make it blue', context);
  await expect.poll(() => finish.length).toBe(1);
  finish[0]();
  await turn;

  const prompt = seen.prompts[0];
  expect(prompt).toContain(`version: feature at abc1234, in ${other}`);
  expect(prompt).toContain(`this chat works in ${project}`);
  expect(prompt).toContain('if the element exists only there, make the change there');
  expect(prompt).toContain('if it is not clear which version they mean, ask before changing');
});

it('adds nothing about versions when the context folder is the folder of the chat', async () => {
  const { chat, seen, finish, project } = setup();
  await chat.start(AcpId.OpenCode);
  const context = `Feega selection\nsource: src/Hero.tsx:12:5\nversion: main at abc1234, in ${project}`;
  const turn = chat.send('make it blue', context);
  await expect.poll(() => finish.length).toBe(1);
  finish[0]();
  await turn;

  expect(seen.prompts[0]).not.toContain('this chat works in');
  expect(seen.prompts[0]).not.toContain('ask before changing');
});

it('adds nothing about versions when the context has no version line', async () => {
  const { chat, seen, finish } = setup();
  await chat.start(AcpId.OpenCode);
  const turn = chat.send('make it blue', 'Feega selection\nsource: src/Hero.tsx:12:5');
  await expect.poll(() => finish.length).toBe(1);
  finish[0]();
  await turn;

  expect(seen.prompts[0]).not.toContain('this chat works in');
  expect(seen.prompts[0]).not.toContain('ask before changing');
});

it('drops the note about going back once another folder opens', async () => {
  const { chat, seen, finish, project, other, stored } = setup();
  await chat.start(AcpId.OpenCode);
  const turn = chat.send('make it blue', null);
  await expect.poll(() => finish.length).toBe(1);
  await seen.files!.write(join(project, 'a.css'), 'blue');
  finish[0]();
  await turn;
  seen.root = other;
  await chat.takeBack('one', seen.undo(), async () => ({ ok: true as const }));
  expect(JSON.stringify(stored())).toContain('Go back to it to undo');

  seen.root = project;
  chat.folderOpened();

  expect(JSON.stringify(stored())).not.toContain('Go back to it to undo');
  expect(seen.undo()).toBeTruthy();
});

function copiesFor(options: { fail?: boolean } = {}) {
  const placed = new Map<string, string>();
  const dirs = new Map<string, string>();
  const begun: string[] = [];
  let made = 0;
  const runs: ChatRuns = {
    begin: async (agent, task) => {
      begun.push(`${agent}:${task}`);
      if (options.fail) {
        throw new Error('git failed');
      }
      const dir = mkdtempSync(join(tmpdir(), 'ai-chat-copy-'));
      const id = `run-${++made}`;
      dirs.set(id, dir);

      return { id, dir };
    },
    attach: (run, chat) => void placed.set(chat, dirs.get(run)!),
    dirOf: (chat) => placed.get(chat) ?? null,
    began: () => undefined,
    ended: async () => undefined,
    reject: async () => undefined
  };

  return { runs, begun, placed };
}

const COPY_NOTE = 'Another agent is changing files here, so this one works in its own copy.';

it('puts the second chat in its own copy when another chat is working and already wrote', async () => {
  const { runs, begun, placed } = copiesFor();
  const { chat, seen, finish, project, stored } = setup([], { runs, uniqueIds: true });
  const first = (await chat.start(AcpId.OpenCode))!;
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(project, 'a.css'), 'blue');

  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);

  expect(begun).toHaveLength(1);
  expect(placed.get(second)).toBeTruthy();
  expect(seen.openedBy.get(second)).toEqual([project, placed.get(second)]);
  expect(seen.resumedBy.get(second)).toEqual([null, null]);
  const notes = stored().find((record) => record.id === second)!.items.filter((item) => item.kind === ItemKind.Note).map((item) => item.text);
  expect(notes).toEqual([COPY_NOTE]);
  finish[1]();
  finish[0]();
  await Promise.all([firstTurn, secondTurn]);
  expect(first).not.toBe(second);
});

it('puts the second chat in its own copy when the working chat wrote through Feega', async () => {
  const { runs, begun, placed } = copiesFor();
  const { chat, seen, finish, project } = setup([], { runs, uniqueIds: true });
  const first = (await chat.start(AcpId.OpenCode))!;
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);
  await seen.filesBy.get(first)!.write(join(project, 'a.css'), 'blue');

  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);

  expect(begun).toHaveLength(1);
  expect(placed.get(second)).toBeTruthy();
  finish[1]();
  finish[0]();
  await Promise.all([firstTurn, secondTurn]);
});

it('keeps the second chat in the shared folder when the working chat has written nothing', async () => {
  const { runs, begun, placed } = copiesFor();
  const { chat, seen, finish, project } = setup([], { runs, uniqueIds: true });
  await chat.start(AcpId.OpenCode);
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);

  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);

  expect(begun).toEqual([]);
  expect(placed.size).toBe(0);
  expect(seen.openedBy.get(second)).toEqual([project]);
  finish[1]();
  finish[0]();
  await Promise.all([firstTurn, secondTurn]);
});

it('keeps the second chat in the shared folder when the other chat is finished', async () => {
  const { runs, begun, placed } = copiesFor();
  const { chat, seen, finish, project } = setup([], { runs, uniqueIds: true });
  await chat.start(AcpId.OpenCode);
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(project, 'a.css'), 'blue');
  finish[0]();
  await firstTurn;

  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);

  expect(begun).toEqual([]);
  expect(placed.size).toBe(0);
  expect(seen.openedBy.get(second)).toEqual([project]);
  finish[1]();
  await secondTurn;
});

it('keeps the shared folder when the copy cannot be made', async () => {
  const { runs, begun, placed } = copiesFor({ fail: true });
  const { chat, seen, finish, stored } = setup([], { runs, uniqueIds: true });
  await chat.start(AcpId.OpenCode);
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(seen.root, 'a.css'), 'blue');

  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);

  expect(begun).toHaveLength(1);
  expect(placed.size).toBe(0);
  expect(seen.openedBy.get(second)).toEqual([seen.root]);
  expect(stored().find((record) => record.id === second)!.items.some((item) => item.kind === ItemKind.Note && item.text === COPY_NOTE)).toBe(false);
  finish[1]();
  finish[0]();
  await expect(secondTurn).resolves.toHaveProperty('reply');
  await firstTurn;
});

it('keeps its copy on the next turn of the same chat', async () => {
  const { runs, begun, placed } = copiesFor();
  const { chat, seen, finish, project } = setup([], { runs, uniqueIds: true });
  await chat.start(AcpId.OpenCode);
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(project, 'a.css'), 'blue');

  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);
  const copy = placed.get(second);
  finish[1]();
  finish[0]();
  await Promise.all([firstTurn, secondTurn]);

  const again = chat.send('again', null, [], second);
  await expect.poll(() => finish.length).toBe(3);

  expect(begun).toHaveLength(1);
  expect(placed.get(second)).toBe(copy);
  expect(seen.openedBy.get(second)?.at(-1)).toBe(copy);
  finish[2]();
  await again;
});

it('gives a chat its own copy in the folder on screen, not in the one of its last turn', async () => {
  const { runs, begun } = copiesFor();
  const { chat, seen, finish, other } = setup([], { runs, uniqueIds: true });
  const second = (await chat.start(AcpId.OpenCode))!;
  const before = chat.send('before', null, [], second);
  await expect.poll(() => finish.length).toBe(1);
  finish[0]();
  await before;

  seen.root = other;
  const first = (await chat.start(AcpId.OpenCode))!;
  const firstTurn = chat.send('first', null, [], first);
  await expect.poll(() => finish.length).toBe(2);
  writeFileSync(join(other, 'a.css'), 'blue');
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(3);

  expect(begun).toHaveLength(1);
  finish[2]();
  finish[1]();
  await Promise.all([firstTurn, secondTurn]);
});

it('sends no message to the shared folder while the copy of its chat is being made', async () => {
  const { runs, begun, placed } = copiesFor();
  const slow = { ...runs, begin: async (agent: string, task: string) => (await new Promise((done) => setTimeout(done, 40)), runs.begin(agent as never, task)) } as ChatRuns;
  const { chat, seen, finish, project } = setup([], { runs: slow, uniqueIds: true });
  const first = (await chat.start(AcpId.OpenCode))!;
  const firstTurn = chat.send('first', null, [], first);
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(project, 'a.css'), 'blue');

  const second = (await chat.start(AcpId.OpenCode))!;
  const turns = [chat.send('one', null, [], second), chat.send('two', null, [], second)];
  const drained = setInterval(() => finish.slice(1).forEach((end) => end()), 20);
  await Promise.all(turns);
  clearInterval(drained);

  expect(begun).toHaveLength(1);
  expect(seen.openedBy.get(second)).toEqual([project, placed.get(second)]);
  expect(seen.sentIn.filter(({ cwd, prompt }) => cwd === project && !prompt.includes('first'))).toEqual([]);
  expect(seen.sentIn.filter(({ prompt }) => /one|two/.test(prompt)).map(({ cwd }) => cwd)).not.toContain(project);
  finish[0]();
  await firstTurn;
});

it('keeps a chat in the shared folder when only its own helper is writing', async () => {
  const at = { agent: AcpId.OpenCode, createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] };
  const kept = [{ ...at, id: 'p', title: 'main' }, { ...at, id: 'kid', parent: 'p', title: 'kid' }] as unknown as ChatRecord[];
  const { runs, begun } = copiesFor();
  const { chat, finish, project } = setup(kept, { runs, uniqueIds: true });
  await chat.start(AcpId.OpenCode);
  const kidTurn = chat.send('kid', null, [], 'kid');
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(project, 'a.css'), 'blue');
  const parentTurn = chat.send('main', null, [], 'p');
  await expect.poll(() => finish.length).toBe(2);

  expect(begun).toEqual([]);
  finish.forEach((end) => end());
  await Promise.all([kidTurn, parentTurn]);
});

it('opens a chat again in its own copy when the copy is made while it is still opening', async () => {
  const { runs, placed } = copiesFor();
  const { chat, seen, finish, project } = setup([], { runs, uniqueIds: true });
  await chat.start(AcpId.OpenCode);
  const firstTurn = chat.send('first', null);
  await expect.poll(() => finish.length).toBe(1);
  writeFileSync(join(project, 'a.css'), 'blue');

  let begin = () => undefined as void;
  seen.start = new Promise((go) => (begin = go));
  const opening = chat.start(AcpId.OpenCode);
  const second = chat.rows().find((row) => row.id !== 'chat-1')!.id;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => placed.get(second)).toBeTruthy();
  begin();
  await opening;
  await expect.poll(() => finish.length).toBe(2);

  expect(seen.sentIn.at(-1)!.cwd).toBe(placed.get(second));
  finish[1]();
  finish[0]();
  await Promise.all([firstTurn, secondTurn]);
});

it('resumes a session only in the folder where it began', async () => {
  const at = { agent: AcpId.OpenCode, createdAt: 1, updatedAt: 1, title: 'kept', mode: null, modes: [], configs: [], chosen: {}, items: [], sessionId: 's0' };
  const { chat, seen, finish, other } = setup([{ ...at, id: 'here' }, { ...at, id: 'moved' }] as unknown as ChatRecord[]);
  chat.list();
  const turns = ['here', 'moved'].map((id) => chat.send('go on', null, [], id));
  await expect.poll(() => finish.length).toBe(2);
  finish.splice(0).forEach((end) => end());
  await Promise.all(turns);
  chat.close();
  expect(seen.resumedBy.get('here')).toEqual(['s0']);

  const stay = chat.send('again', null, [], 'here');
  await expect.poll(() => finish.length).toBe(1);
  seen.root = other;
  const move = chat.send('again', null, [], 'moved');
  await expect.poll(() => finish.length).toBe(2);

  expect(seen.resumedBy.get('here')).toEqual(['s0', 's1']);
  expect(seen.resumedBy.get('moved')).toEqual(['s0', null]);
  finish.forEach((end) => end());
  await Promise.all([stay, move]);
});

const editing = (path: string, status = ToolStatus.Running, diffs: DiffView[] = []): AgentEvent => ({ kind: AgentEventKind.Tool, tool: { id: `edit-${path}`, title: `Edit ${path}`, kind: 'edit', status, diffs } });

async function twoTogether() {
  const copies = copiesFor();
  const made = setup([], { runs: copies.runs, uniqueIds: true });
  const { chat, finish } = made;
  const first = (await chat.start(AcpId.OpenCode))!;
  const firstTurn = chat.send('first', null, [], first);
  await expect.poll(() => finish.length).toBe(1);
  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);

  return { ...copies, ...made, first, second, firstTurn, secondTurn };
}

it('moves the second agent to its own copy when both started together and it begins to write', async () => {
  const { seen, finish, project, placed, begun, first, second, firstTurn, secondTurn, stored } = await twoTogether();
  seen.emitBy.get(first)!(editing('a.css'));
  seen.emitBy.get(second)!(editing('a.css'));
  await expect.poll(() => finish.length).toBe(3);

  expect(begun).toHaveLength(1);
  expect(placed.has(first)).toBe(false);
  expect(seen.stopped).toEqual([project]);
  expect(seen.sentIn[2]!.cwd).toBe(placed.get(second));
  expect(seen.sentIn[2]!.prompt).toContain('second');
  const notes = stored().find((record) => record.id === second)!.items.filter((item) => item.kind === ItemKind.Note).map((item) => item.text);
  expect(notes).toEqual([COPY_NOTE]);

  finish[2]!();
  finish[0]!();
  await expect(secondTurn).resolves.toHaveProperty('reply');
  await firstTurn;
});

it('leaves both agents in the shared folder while only one writes', async () => {
  const { seen, finish, begun, second, firstTurn, secondTurn } = await twoTogether();
  seen.emitBy.get(second)!(editing('a.css'));
  seen.emitBy.get(second)!(editing('b.css'));

  expect(begun).toEqual([]);
  expect(seen.stopped).toEqual([]);
  finish[1]!();
  finish[0]!();
  await Promise.all([firstTurn, secondTurn]);
});

it('lets the second agent write in the shared folder once the first has finished', async () => {
  const { seen, finish, begun, first, second, firstTurn, secondTurn } = await twoTogether();
  seen.emitBy.get(first)!(editing('a.css'));
  finish[0]!();
  await firstTurn;
  seen.emitBy.get(second)!(editing('a.css'));

  expect(begun).toEqual([]);
  finish[1]!();
  await secondTurn;
});

it('refuses a write through Feega that would land in the folder another agent is changing', async () => {
  const { seen, finish, project, placed, first, second, firstTurn, secondTurn } = await twoTogether();
  await seen.filesBy.get(first)!.write(join(project, 'a.css'), 'blue');

  await expect(seen.filesBy.get(second)!.write(join(project, 'a.css'), 'red')).rejects.toThrow();
  await expect.poll(() => finish.length).toBe(3);

  expect(readFileSync(join(project, 'a.css'), 'utf8')).toBe('blue');
  expect(placed.has(second)).toBe(true);
  finish[2]!();
  finish[0]!();
  await Promise.all([firstTurn, secondTurn]);
});

it('takes back the edit that landed before the second agent was stopped', async () => {
  const { seen, finish, project, first, second, firstTurn, secondTurn } = await twoTogether();
  seen.emitBy.get(first)!(editing('a.css'));
  writeFileSync(join(project, 'a.css'), 'a { color: blue }\nb { color: red }\n');
  seen.emitBy.get(second)!(editing('a.css', ToolStatus.Done, [{ path: 'a.css', before: 'b { color: green }', after: 'b { color: red }' }]));
  await expect.poll(() => finish.length).toBe(3);

  expect(readFileSync(join(project, 'a.css'), 'utf8')).toBe('a { color: blue }\nb { color: green }\n');
  finish[2]!();
  finish[0]!();
  await Promise.all([firstTurn, secondTurn]);
});

it('goes on in the shared folder when the copy cannot be made for an agent that already writes', async () => {
  const { runs } = copiesFor({ fail: true });
  const { chat, seen, finish, project } = setup([], { runs, uniqueIds: true });
  const first = (await chat.start(AcpId.OpenCode))!;
  const firstTurn = chat.send('first', null, [], first);
  await expect.poll(() => finish.length).toBe(1);
  const second = (await chat.start(AcpId.OpenCode))!;
  const secondTurn = chat.send('second', null, [], second);
  await expect.poll(() => finish.length).toBe(2);
  seen.emitBy.get(first)!(editing('a.css'));
  seen.emitBy.get(second)!(editing('a.css'));
  await expect.poll(() => finish.length).toBe(3);

  expect(seen.sentIn[2]!.cwd).toBe(project);
  seen.emitBy.get(second)!(editing('a.css'));
  finish[2]!();
  finish[0]!();
  await expect(secondTurn).resolves.toHaveProperty('reply');
  await firstTurn;
  expect(finish).toHaveLength(3);
});
