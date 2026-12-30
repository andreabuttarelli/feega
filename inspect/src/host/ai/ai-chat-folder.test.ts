import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { AgentEventKind, type AgentFiles, type AgentSession } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';

function setup(kept: ChatRecord[] = []) {
  const folder = () => mkdtempSync(join(tmpdir(), 'ai-chat-folder-'));
  const project = folder();
  const other = folder();
  const seen = { root: project, prompts: [] as string[], opened: [] as string[], recorded: [] as string[], files: null as AgentFiles | null, start: Promise.resolve() };
  const finish: (() => void)[] = [];
  let stored = kept;
  const chat = aiChat({
    root: () => seen.root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: async (_launch, deps) => {
      await seen.start;
      seen.opened.push(deps.cwd);
      seen.files = deps.files;

      return {
        id: 's1',
        resumed: false,
        images: false,
        working: false,
        seen: () => 0,
        send: (prompt) => {
          seen.prompts.push(prompt);

          return new Promise<void>((done) => finish.push(() => (deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' }), done())));
        },
        cancel: async () => undefined,
        answer: () => undefined,
        setMode: async () => undefined,
        setConfig: async () => undefined,
        close: () => undefined,
        stop: () => undefined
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
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: () => 'one',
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
