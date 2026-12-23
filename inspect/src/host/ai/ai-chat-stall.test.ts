import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import type { Adapters } from './adapters';
import { aiChat, type ChatRecord } from './ai-chat';
import { AgentEventKind, ToolStatus, type AgentDeps, type AgentSession, type OpenAgent } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';
import { ItemKind } from './transcript';

const WAIT_MS = 5000;
const LIMITS = { quietMs: 60, restartMs: 150, toolPatienceMs: 400, tickMs: 10 };
const RESTARTED_TEXT = 'back at work';

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

enum Silence {
  Once = 'once',
  Always = 'always',
  Tool = 'tool'
}

function setup(silence: Silence) {
  const root = mkdtempSync(join(tmpdir(), 'ai-chat-stall-'));
  writeFileSync(join(root, 'a.txt'), 'x');
  const sent: ViewMessage[] = [];
  const prompts: string[] = [];
  const closed: number[] = [];
  let stored: ChatRecord[] = [];
  let ids = 0;
  let opened = 0;
  const adapters: Adapters = { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [], env: {} }), runtime: () => ({}) as never };
  const open: OpenAgent = async (_launch, deps: AgentDeps) => {
    const number = ++opened;
    const session: AgentSession = {
      id: `s${number}`,
      resumed: false,
      images: false,
      working: false,
      seen: () => 0,
      send: async (prompt) => {
        prompts.push(prompt);
        if (silence === Silence.Tool && number === 1) {
          deps.emit({ kind: AgentEventKind.Tool, tool: { id: 't1', title: 'npm run dev', kind: 'execute', status: ToolStatus.Running, diffs: [] } });
        }
        if (silence === Silence.Always || number === 1) {
          return new Promise<void>(() => undefined);
        }
        deps.emit({ kind: AgentEventKind.Text, text: RESTARTED_TEXT });
        deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' });
      },
      cancel: async () => undefined,
      answer: () => undefined,
      setMode: async () => undefined,
      setConfig: async () => undefined,
      close: () => void closed.push(number),
      stop: () => undefined
    };

    return session;
  };
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    where: () => 'project: /work/app',
    view: () => null,
    review: async () => null,
    adapters,
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined, runnerAuto: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: 1024 * 1024 }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000,
    stall: LIMITS
  });
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  const items = () => stored[0]?.items ?? [];
  const notes = () => items().flatMap((i) => (i.kind === ItemKind.Note ? [i.text] : []));

  return { chat, events, items, notes, prompts, closed };
}

const begin = async (t: ReturnType<typeof setup>) => {
  await t.chat.start(AcpId.OpenCode);

  return t.chat.send('build my site', null);
};

describe('an agent that goes silent', () => {
  it('says it is still working, then restarts once in the same chat and finishes', async () => {
    const t = setup(Silence.Once);

    const outcome = await begin(t);

    expect(t.notes().some((text) => /still working/i.test(text))).toBe(true);
    expect(t.closed).toEqual([1]);
    expect(t.prompts).toHaveLength(2);
    expect(t.prompts[1]).toContain('build my site');
    expect(t.items().filter((i) => i.kind === ItemKind.User)).toHaveLength(1);
    expect(outcome).toEqual({ reply: RESTARTED_TEXT });
  });

  it('says Feega got stuck when the restart is silent too', async () => {
    const t = setup(Silence.Always);

    const outcome = await begin(t);

    expect(t.prompts).toHaveLength(2);
    expect(outcome).toEqual({ error: expect.stringMatching(/got stuck/i) });
    expect(t.items().filter((i) => i.kind === ItemKind.User)).toHaveLength(1);
  });

  it('waits for a tool that is really running', async () => {
    const t = setup(Silence.Tool);
    const turn = begin(t);

    await new Promise((resolve) => setTimeout(resolve, LIMITS.restartMs + 100));

    expect(t.prompts).toHaveLength(1);
    expect(t.closed).toEqual([]);
    await eventually(() => t.prompts.length === 2);
    await turn;
  });
});
