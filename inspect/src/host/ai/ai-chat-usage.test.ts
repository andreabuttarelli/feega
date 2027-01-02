import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { imageStore } from './image-store';
import { openAcpAgent } from './acp-session';
import { Policy } from './permission-policy';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));

const chats: ReturnType<typeof setup>[] = [];

function setup(flags: string[] = []) {
  const root = mkdtempSync(join(tmpdir(), 'ai-chat-usage-'));
  let stored: ChatRecord[] = [];
  let opened = 0;
  let ids = 0;
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: (_launch, deps) => (opened++, openAcpAgent({ command: process.execPath, args: [FAKE, ...flags] }, deps)),
    confirm: async () => true,
    where: () => 'project: /work/app',
    view: () => null,
    review: async () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [], env: {} }), runtime: () => ({ kind: 'private' }) },
    post: () => undefined,
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined, runnerAuto: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => 5_000,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: 1024 }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });

  return { chat, opened: () => opened };
}

const started = async (flags: string[]) => {
  const t = setup(flags);
  chats.push(t);
  await t.chat.start(AcpId.OpenCode);

  return t;
};

afterEach(() => chats.splice(0).forEach((t) => t.chat.close()));

describe('the limits of the agents at work', () => {
  it('asks the open session of each agent', async () => {
    const t = await started(['quota']);

    expect(await t.chat.quotas()).toEqual({ opencode: { quota: { windows: [{ window: 'PT5H', percent: 41 }] }, at: 5_000 } });
  });

  it('starts no agent to find out', async () => {
    const t = setup(['quota']);
    chats.push(t);

    expect(await t.chat.quotas()).toEqual({});
    expect(t.opened()).toBe(0);
  });
});
