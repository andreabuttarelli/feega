import { quiet } from './quiet';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { ReviewState, ToHost, ToView, VerdictKind, type ChangeRow, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';
import { AcpId } from './ai/acp-agents';
import type { OpenAgent } from './ai/agent-session';
import { openAcpAgent } from './ai/acp-session';
import type { AgentEnv } from './agents';

const FAKE = fileURLToPath(new URL('./ai/fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;
const PADDING = { at: 'src/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.Y, value: '16px', rem: 16 };
const PNG_BEFORE = Buffer.from('before-pixels').toString('base64');
const PNG_AFTER = Buffer.from('after-pixels').toString('base64');

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function setup(flags: string[] = []) {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-visual-')));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, 'src/Page.svelte'), '<section class="px-4 py-8"></section>\n<h1>Buy now</h1>\n');
  const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] };
  const open: OpenAgent = (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, 'images', ...flags] }, deps);
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    awakeHolder: { hold: () => () => undefined },
    chatImagesDir: join(dir, '.chat-images'),
    ai: { env: () => env, open }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  const send = async (m: HostMessage) => ((await handle(m)), await quiet(sent));
  const rows = (): ChangeRow[] => (sent.filter((m) => m.kind === ToView.History).at(-1) as Extract<ViewMessage, { kind: ToView.History }> | undefined)?.changes ?? [];
  const edited = () => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Edited }> => m.kind === ToView.Edited).at(-1);
  const edit = async () => {
    await send({ kind: ToHost.Edit, ask: PADDING });
    return edited()!.change!;
  };

  return { dir, sent, send, rows, edited, edit, session };
}

describe('visual diff in the session', () => {
  it('tells the view the id of the change an edit wrote', async () => {
    const { edit, rows } = setup();

    const change = await edit();

    expect(rows().map((r) => r.id)).toEqual([change]);
  });

  it('keeps the pictures of a change, marks the row and serves them back', async () => {
    const { edit, send, rows, sent, dir } = setup();
    const change = await edit();
    expect(rows()[0].shots).toBeFalsy();

    await send({ kind: ToHost.VisualShots, change, before: PNG_BEFORE, after: PNG_AFTER });
    await send({ kind: ToHost.VisualGet, change });

    expect(rows()[0].shots).toBe(true);
    expect(sent.filter((m) => m.kind === ToView.Visual).at(-1)).toEqual({ kind: ToView.Visual, change, before: PNG_BEFORE, after: PNG_AFTER });
    expect(readFileSync(join(dir, `.feega/visual/${change}-before.png`)).toString()).toBe('before-pixels');
  });

  it('answers with no pictures when the captures failed', async () => {
    const { edit, send, rows, sent } = setup();
    const change = await edit();

    await send({ kind: ToHost.VisualShots, change, before: null, after: null });
    await send({ kind: ToHost.VisualGet, change });

    expect(rows()[0].shots).toBeFalsy();
    expect(sent.filter((m) => m.kind === ToView.Visual).at(-1)).toEqual({ kind: ToView.Visual, change, before: null, after: null });
  });

  it('keeps only the last 50 changes of pictures', async () => {
    const { send, dir } = setup();
    for (let change = 1; change <= 52; change++) {
      await send({ kind: ToHost.VisualShots, change, before: PNG_BEFORE, after: null });
    }

    expect(existsSync(join(dir, '.feega/visual/2-before.png'))).toBe(false);
    expect(existsSync(join(dir, '.feega/visual/3-before.png'))).toBe(true);
    expect(existsSync(join(dir, '.feega/visual/52-before.png'))).toBe(true);
  });

  it('puts the old and new words of a text edit on the row', async () => {
    const { send, rows, edited } = setup();

    await send({ kind: ToHost.Edit, ask: { at: 'src/Page.svelte:2:1', prop: LiveProp.Text, value: 'Buy it now', was: 'Buy now' } });

    expect(edited()?.ok).toBe(true);
    expect(rows()[0].text).toEqual({ was: 'Buy now', now: 'Buy it now' });
  });
});

describe('the agent review of a change', () => {
  const review = async (flags: string[], start = true) => {
    const ctx = setup(flags);
    const change = await ctx.edit();
    await ctx.send({ kind: ToHost.VisualShots, change, before: PNG_BEFORE, after: PNG_AFTER });
    if (start) {
      await ctx.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    }
    await ctx.send({ kind: ToHost.ReviewAsk, change });
    await eventually(() => ctx.rows()[0].review?.state !== ReviewState.Running && ctx.rows()[0].review !== undefined);

    return ctx;
  };

  it('puts a good verdict on the row', async () => {
    const { rows, session } = await review(['verdict=ok']);

    expect(rows()[0].review).toEqual({ state: ReviewState.Done, verdict: { kind: VerdictKind.Good } });
    await session.stop();
  });

  it('puts an issue with reason and suggestion on the row, and the agent saw both pictures', async () => {
    const { rows, session } = await review(['verdict=issue']);

    expect(rows()[0].review).toEqual({ state: ReviewState.Done, verdict: { kind: VerdictKind.Issue, reason: 'Hardcoded value, saw 2 images', suggestion: 'Use the spacing token' } });
    await session.stop();
  });

  it('reads an answer wrapped in chatter', async () => {
    const { rows, session } = await review(['verdict=noise']);

    expect(rows()[0].review).toEqual({ state: ReviewState.Done, verdict: { kind: VerdictKind.Issue, reason: 'Breaks the footer' } });
    await session.stop();
  });

  it('calls an unreadable answer unclear', async () => {
    const { rows, session } = await review(['verdict=mumble']);

    expect(rows()[0].review).toEqual({ state: ReviewState.Done, verdict: { kind: VerdictKind.Unclear } });
    await session.stop();
  });

  it('says so on the row when no agent is open', async () => {
    const { rows, session } = await review([], false);

    expect(rows()[0].review).toMatchObject({ state: ReviewState.Failed });
    await session.stop();
  });
});
