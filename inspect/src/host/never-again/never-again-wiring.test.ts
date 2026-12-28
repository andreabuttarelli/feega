import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NeverWhere } from '../../never-again/never-again';
import { AcpId } from '../ai/acp-agents';
import type { Adapters } from '../ai/adapters';
import { AgentEventKind, type OpenAgent } from '../ai/agent-session';
import { aiChat, type ChatRecord } from '../ai/ai-chat';
import { imageStore } from '../ai/image-store';
import { Policy } from '../ai/permission-policy';
import { neverRoutes } from '../local-bridge/never-routes';
import { SignalKind } from '../signals/signal';
import { promptOf } from '../wake/wake-agent';
import { neverAgainStore } from './never-again-store';

const job = {
  request: { agent: 'designer', signal: { kind: SignalKind.NewCommits, route: '/', fingerprint: 'fp1' } },
  variant: 'v1',
  tokenCap: 50_000
};

function chatRig(root: string, store: ReturnType<typeof neverAgainStore>) {
  const prompts: string[] = [];
  let saved: ChatRecord[] = [];
  let clock = 1000;
  let seq = 0;

  const adapters: Adapters = {
    ready: () => true,
    install: async () => undefined,
    launch: () => ({ command: '/node', args: [] }),
    runtime: () => ({ kind: 'private' })
  };

  const open: OpenAgent = async (_launch, deps) => ({
    id: 's1',
    resumed: false,
    images: false,
    working: false,
    seen: () => 0,
    send: async (prompt) => {
      prompts.push(prompt);
      deps.emit({ kind: AgentEventKind.Text, text: 'ok' });
      deps.emit({ kind: AgentEventKind.Done, reason: 'end' });
    },
    cancel: async () => undefined,
    answer: () => undefined,
    setMode: async () => undefined,
    setConfig: async () => undefined,
    close: () => undefined,
    stop: () => undefined
  });

  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [], feega: false }),
    open,
    confirm: async () => true,
    where: () => 'project: /work/app',
    view: () => null,
    adapters,
    post: () => undefined,
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Auto, set: () => undefined },
    store: { load: () => saved, save: (records) => void (saved = records) },
    images: imageStore({ dir: join(root, 'images'), maxBytes: 1024 * 1024 }),
    now: () => ++clock,
    newId: () => `c${++seq}`,
    created: () => undefined,
    configured: () => undefined,
    mcp: () => [],
    agents: async () => [],
    neverAgain: () => store.prompt(),
    alerts: { raise: async () => undefined, clear: () => undefined },
    idleMs: 60_000
  });

  return { chat, prompts };
}

describe('from the MCP bridge route to the next wake prompt', () => {
  it('a saved rule shows up in the wake prompt and disappears once removed', async () => {
    const root = mkdtempSync(join(tmpdir(), 'never-wiring-'));
    const store = neverAgainStore(() => root);
    const routes = neverRoutes({ add: store.add });

    const reply = (await routes['/never-again/add'](new URLSearchParams(), { text: 'Never propose adding dark mode' })) as { ok: true; entry: { id: string } };
    const withRule = promptOf('You are Designer.', job, null, await store.prompt());

    expect(withRule).toContain('Never propose adding dark mode');

    await store.remove(reply.entry.id);
    const withoutRule = promptOf('You are Designer.', job, null, await store.prompt());

    expect(withoutRule).not.toContain('Never propose adding dark mode');
    expect(withoutRule).toBe(promptOf('You are Designer.', job, null, null));
  });
});

describe('standing instructions in every agent turn', () => {
  it('adds nothing when empty, then includes the rule on every turn until removed', async () => {
    const root = mkdtempSync(join(tmpdir(), 'never-chat-'));
    const store = neverAgainStore(() => root);
    const { chat, prompts } = chatRig(root, store);

    await chat.start(AcpId.OpenCode);
    await chat.send('first question', null);

    expect(prompts[0].trim()).toBe('first question');

    const added = await store.add({ text: 'Stop suggesting cookie banners', where: NeverWhere.Card });
    await chat.send('second question', null);
    await chat.send('third question', null);

    expect(prompts[1]).toContain('Stop suggesting cookie banners');
    expect(prompts[2]).toContain('Stop suggesting cookie banners');

    await store.remove(added!.id);
    await chat.send('fourth question', null);

    expect(prompts[3].trim()).toBe('fourth question');
    chat.close();
  });
});
