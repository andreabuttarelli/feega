import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { detachedRuns } from '../agent-runs/detached/client';
import type { RunFiles } from '../agent-runs/detached/run-files';
import { runSupervisor, type Supervisor } from '../agent-runs/detached/supervisor';
import type { SupervisorSpec } from '../agent-runs/detached/wire';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { openAcpAgent } from './acp-session';
import { AgentEventKind, ConfigCategory, INTERRUPTED, type OpenAgent } from './agent-session';
import { imageStore } from './image-store';
import { Phase } from './model-upgrade';
import { Policy } from './permission-policy';
import { ItemKind } from './transcript';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 8000;
const OLD = 'claude-opus-5-5';
const NEW = 'opus';
const MODELS = JSON.stringify([
  { value: OLD, name: 'Opus 5.5' },
  { value: NEW, name: 'Opus 5.6' },
  { value: 'sonnet', name: 'Sonnet 5.5' },
  { value: 'haiku', name: 'Haiku 5.5' },
  { value: 'fable', name: 'Fable 5.2' },
  { value: 'old', name: 'Opus 4.1' }
]);

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const supervisors = new Map<string, Supervisor>();
const hosts: { close: () => void }[] = [];

afterEach(async () => {
  hosts.splice(0).forEach((host) => host.close());
  await Promise.all([...supervisors.values()].map((each) => each.stop()));
  supervisors.clear();
});

function setup(env: Record<string, string> = {}, flags: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'acu-'));
  const root = join(dir, 'work');
  mkdirSync(root);
  const detached = detachedRuns({
    dir: join(dir, 'runs'),
    now: Date.now,
    readyMs: WAIT_MS,
    stopWaitMs: 50,
    alive: () => true,
    kill: () => undefined,
    spawn: (files: RunFiles) => {
      const spec = JSON.parse(readFileSync(files.spec, 'utf8')) as SupervisorSpec;
      void runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs: 60_000 }).then((each) => void supervisors.set(files.chat, each));
    }
  });
  let stored: ChatRecord[] = [];
  let ids = 0;
  const sent: ViewMessage[] = [];
  const open: OpenAgent = (_launch, deps) => detached.open({ command: process.execPath, args: [FAKE, ...flags], env: { FAKE_MODELS: MODELS, FAKE_MODEL: OLD, ...env } }, deps);
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path === '/bin/claude', appName: '', extensions: [] }),
    open,
    detached,
    confirm: async () => true,
    where: () => '',
    view: () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: process.execPath, args: [FAKE] }) },
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    runs: { begin: async () => null, attach: () => undefined, dirOf: () => root, began: () => undefined, ended: async () => undefined, reject: async () => undefined, restored: async () => undefined, working: () => false },
    policy: { get: () => Policy.Auto, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: () => `chat${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(dir, 'images'), maxBytes: 1_000_000 }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });
  hosts.push(chat);

  const events = () => sent.flatMap((message) => (message.kind === ToView.AiEvent ? [message.event] : []));
  const phases = (id = 'chat1') => sent.flatMap((message) => (message.kind === ToView.AiUpgrade && message.chat === id ? [message.upgrade.phase] : []));
  const lastUpgrade = (id = 'chat1') => sent.flatMap((message) => (message.kind === ToView.AiUpgrade && message.chat === id ? [message.upgrade] : [])).at(-1);
  const said = (id = 'chat1') => (stored.find((record) => record.id === id)?.items ?? []).flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : item.kind === ItemKind.Note ? [`[${item.text}]`] : item.kind === ItemKind.Error ? [`!${item.text}`] : []));
  const done = (count: number) => events().filter((event) => event.kind === AgentEventKind.Done).length >= count;
  const model = (id = 'chat1') => stored.find((record) => record.id === id)?.configs.find((config) => config.category === ConfigCategory.Model)?.current;
  const effort = (id = 'chat1') => stored.find((record) => record.id === id)?.configs.find((config) => config.category === ConfigCategory.Effort)?.current;

  return { chat, sent, events, phases, lastUpgrade, said, done, model, effort };
}

describe('switching to a newer model', () => {
  it('offers the newer model of the same family', async () => {
    const t = setup();
    await t.chat.start(AcpId.Claude);

    await eventually(() => t.lastUpgrade()?.phase === Phase.Offered);

    expect(t.lastUpgrade()?.to).toEqual({ id: NEW, name: 'Opus 5.6' });
    expect(t.model()).toBe(OLD);
  });

  it('switches at once when the chat is idle, through the supervisor', async () => {
    const t = setup();
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.lastUpgrade()?.phase === Phase.Offered);

    await t.chat.upgradeModel();
    await t.chat.send('model', null);

    expect(t.said()).toEqual(['[Now on Opus 5.6]', `on ${NEW} at medium`]);
    expect(t.lastUpgrade()?.phase).not.toBe(Phase.Offered);
    expect(t.model()).toBe(NEW);
  });

  it('waits for the reply to end and cancels nothing', async () => {
    const t = setup();
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.lastUpgrade()?.phase === Phase.Offered);
    const turn = t.chat.send('slow 500', null);
    await eventually(() => t.said().includes('start'));

    await t.chat.upgradeModel();

    expect(t.lastUpgrade()?.phase).toBe(Phase.Waiting);
    expect(t.model()).toBe(OLD);
    await turn;
    await eventually(() => t.model() === NEW);
    expect(t.said()).toEqual(['startend', '[Now on Opus 5.6]']);
    expect(t.said().join('')).not.toContain(INTERRUPTED);
  });

  it('changes the model first and sends the queued messages to the new one in order', async () => {
    const t = setup();
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.lastUpgrade()?.phase === Phase.Offered);
    const turn = t.chat.send('slow 500', null);
    await eventually(() => t.said().includes('start'));
    await t.chat.upgradeModel();

    await t.chat.send('echo first', null);
    await t.chat.send('echo second', null);
    await turn;
    await eventually(() => t.done(2));

    expect(t.said().filter((line) => line.startsWith('[') || line.includes('first'))).toEqual(['[Now on Opus 5.6]', expect.stringContaining('first')]);
    expect(t.said().join('|')).toMatch(/startend\|\[Now on Opus 5.6\]\|.*first.*second/s);
    expect(t.model()).toBe(NEW);
  });

  it('keeps the old model, still delivers the queue, and offers a retry when it fails', async () => {
    const t = setup({ FAKE_FAIL_MODEL: NEW });
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.lastUpgrade()?.phase === Phase.Offered);
    const turn = t.chat.send('slow 300', null);
    await eventually(() => t.said().includes('start'));
    await t.chat.upgradeModel();
    await t.chat.send('model', null);

    await turn;
    await eventually(() => t.done(2));

    expect(t.lastUpgrade()).toMatchObject({ phase: Phase.Failed, to: { id: NEW } });
    expect(t.lastUpgrade()?.reason).toContain('Cannot switch');
    expect(t.said().join('|')).toContain(`on ${OLD}`);
    expect(t.model()).toBe(OLD);
    expect(t.said().join('')).not.toContain('Now on');

    await t.chat.upgradeModel();

    expect(t.phases()).toEqual([Phase.Offered, Phase.Waiting, Phase.Switching, Phase.Failed, Phase.Waiting, Phase.Switching, Phase.Failed]);
  });

  it('moves every open chat of the provider with one click, each at its own safe point', async () => {
    const t = setup();
    await t.chat.start(AcpId.Claude);
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.lastUpgrade('chat1')?.phase === Phase.Offered && t.lastUpgrade('chat2')?.phase === Phase.Offered);
    const busy = t.chat.send('slow 400', null, [], 'chat1');
    await eventually(() => t.said('chat1').includes('start'));

    await t.chat.upgradeModel('chat2');

    await eventually(() => t.model('chat2') === NEW);
    expect(t.model('chat1')).toBe(OLD);
    await busy;
    await eventually(() => t.model('chat1') === NEW);
  });

  it('puts the effort on the nearest one the new model has', async () => {
    const t = setup({ FAKE_EFFORT: 'high', FAKE_SHORT_EFFORT_MODEL: NEW });
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.lastUpgrade()?.phase === Phase.Offered);

    await t.chat.upgradeModel();
    await eventually(() => t.effort() === 'medium');
    await t.chat.send('model', null);

    expect(t.said().at(-1)).toBe(`on ${NEW} at medium`);
  });

  it('offers nothing to a chat already on the newest model', async () => {
    const t = setup({ FAKE_MODEL: NEW });
    await t.chat.start(AcpId.Claude);
    await eventually(() => t.model() === NEW);

    expect(t.phases()).toEqual([]);
  });
});
