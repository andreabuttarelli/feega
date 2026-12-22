import { LEAD } from '../agents/agent-def';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AgentDef } from '../agents/agent-def';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';
import type { AgentEnv } from './agents';

const SETTLE_MS = 300;

function setup(installed: string[], folder = true) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-default-agent-'));
  if (folder) {
    mkdirSync(join(dir, '.feega', 'agents'), { recursive: true });
  }
  const sent: ViewMessage[] = [];
  let handle: (message: HostMessage) => unknown = () => undefined;
  const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (p) => installed.includes(p), appName: '', extensions: [] };
  const platform = {
    version: '1',
    launcher: '',
    send: (message: ViewMessage) => void sent.push(message),
    receive: (h: (message: HostMessage) => unknown) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    ai: { env: () => env, open: () => { throw new Error('not opened'); } }
  } as unknown as Platform;
  inspectSession(platform, dir);
  const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  const roster = (): AgentDef[] => sent.flatMap((m) => (m.kind === ToView.AgentDefs ? [m.agents] : [])).at(-1) ?? [];

  return {
    roster,
    ask: async () => (await handle({ kind: ToHost.AgentDefsList }), settle()),
    remove: async (slug: string) => (await handle({ kind: ToHost.AgentDefRemove, slug }), settle())
  };
}

describe('the default sidebar agent', () => {
  it('adds the team on the first available provider when the editor opens with none', async () => {
    const t = setup(['/bin/codex', '/bin/gemini']);

    await t.ask();

    expect(t.roster().map((def) => def.provider)).toEqual(Array(4).fill('codex'));
  });

  it('starts a project new to Feega with one agent, on Claude first', async () => {
    const t = setup(['/bin/claude', '/bin/codex'], false);

    await t.ask();

    expect(t.roster().map((def) => def.provider)).toEqual(['claude']);
  });

  it('takes the next installed provider when Claude is missing, in a project with no agents folder', async () => {
    const t = setup(['/bin/gemini'], false);

    await t.ask();

    expect(t.roster().map((def) => def.provider)).toEqual(['gemini']);
  });

  it('shows that agent before any provider is installed', async () => {
    const t = setup([], false);

    await t.ask();

    expect(t.roster().map((def) => def.name)).toEqual([LEAD.name]);
  });

  it('adds nothing when no provider is installed', async () => {
    const t = setup([]);

    await t.ask();

    expect(t.roster()).toEqual([]);
  });

  it('does not bring one back after the user removed the last agent', async () => {
    const t = setup(['/bin/codex']);
    await t.ask();

    for (const { slug } of t.roster()) {
      await t.remove(slug);
    }
    await t.ask();

    expect(t.roster()).toEqual([]);
  });
});
