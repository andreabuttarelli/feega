import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { imageStore } from './image-store';
import { AgentEventKind, ToolStatus, type AgentEvent, type AgentSession, type OpenAgent } from './agent-session';
import { Policy } from './permission-policy';
import type { Adapters } from './adapters';

function setup(outcomes: AgentEvent[]) {
  const root = mkdtempSync(join(tmpdir(), 'ai-chat-compact-'));
  writeFileSync(join(root, 'a.txt'), 'x');
  const sent: ViewMessage[] = [];
  const prompts: string[] = [];
  const opened: (string | null)[] = [];
  let stored: ChatRecord[] = [];
  let clock = 1000;
  let calls = 0;

  const adapters: Adapters = {
    ready: () => true,
    install: async () => undefined,
    launch: () => ({ command: '/node', args: [] })
  };

  const open: OpenAgent = async (_launch, deps) => {
    opened.push(deps.resume);
    const id = `s-${opened.length}`;
    const session: AgentSession = {
      id,
      resumed: false,
      images: false,
      working: false,
      seen: () => 0,
      send: async (prompt) => {
        prompts.push(prompt);
        const index = calls++;
        const event = outcomes[index] ?? { kind: AgentEventKind.Done, reason: 'end_turn' };
        if (event.kind === AgentEventKind.Done) {
          deps.emit({ kind: AgentEventKind.Text, text: 'Recovered reply' });
        }
        deps.emit(event);
      },
      cancel: async () => undefined,
      answer: () => undefined,
      setMode: async () => undefined,
      setConfig: async () => undefined,
      close: () => undefined,
      stop: () => undefined
    };
    return session;
  };

  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: () => true, appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    where: () => 'project: /work/app',
    view: () => null,
    review: async () => null,
    adapters,
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => 'chat-1',
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: 10_000_000 }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });

  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));

  return { chat, prompts, opened, events };
}

describe('context limit recovery', () => {
  it('compacts and retries once with a fresh session and shows compacting activity', async () => {
    const t = setup([
      { kind: AgentEventKind.Failed, reason: 'context length exceeded' },
      { kind: AgentEventKind.Done, reason: 'end_turn' }
    ]);

    await t.chat.start(AcpId.Claude);
    const result = await t.chat.send('Fix the hero button', null);

    expect(result).toEqual({ reply: 'Recovered reply' });
    expect(t.opened).toEqual([null, null]);
    expect(t.prompts).toHaveLength(2);
    expect(t.prompts[1]).toContain('This chat continues a conversation held with');
    expect(t.prompts[1]).toContain('Fix the hero button');

    const compactEvents = t.events().filter((e) => e.kind === AgentEventKind.Tool && e.tool.kind === 'compact');
    expect(compactEvents.map((e) => (e.kind === AgentEventKind.Tool ? e.tool.status : null))).toEqual([ToolStatus.Running, ToolStatus.Done]);
  });

  it('stops after one automatic compact retry when the error persists', async () => {
    const t = setup([
      { kind: AgentEventKind.Failed, reason: 'context length exceeded' },
      { kind: AgentEventKind.Failed, reason: 'context length exceeded' }
    ]);

    await t.chat.start(AcpId.Claude);
    const result = await t.chat.send('Fix the hero button', null);

    expect(result).toEqual({ error: 'context length exceeded' });
    expect(t.prompts).toHaveLength(2);
  });
});
