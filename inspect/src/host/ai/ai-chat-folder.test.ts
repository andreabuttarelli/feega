import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { AgentEventKind, type AgentSession } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';

function setup() {
  const folder = () => mkdtempSync(join(tmpdir(), 'ai-chat-folder-'));
  const project = folder();
  const other = folder();
  const seen = { root: project, prompts: [] as string[], opened: [] as string[] };
  const finish: (() => void)[] = [];
  let stored: ChatRecord[] = [];
  const chat = aiChat({
    root: () => seen.root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: async (_launch, deps) => {
      seen.opened.push(deps.cwd);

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
    write: async () => undefined,
    record: async () => undefined,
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

  return { chat, seen, finish, project, other };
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
