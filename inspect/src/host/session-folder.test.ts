import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppPresence } from '../app-presence';
import { settingsWith } from '../settings';
import { ServerAction, ServerState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';
import { memorySupportStore } from './support';

const ANSWER_MS = 20_000;
const SERVER = "require('node:http').createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<h1>Hi</h1>')).listen(process.env.PORT, '127.0.0.1');";
const HALF_MADE = "require('node:http').createServer((q, r) => r.writeHead(500, { 'content-type': 'text/html' }).end('no page')).listen(process.env.PORT, '127.0.0.1');";

const sessions: ReturnType<typeof inspectSession>[] = [];

afterEach(async () => {
  await Promise.all(sessions.splice(0).map((session) => session.stop()));
});

const appIn = (dir: string, server: string) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'server.js'), server);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { dev: 'node server.js' } }));
};

async function opened(folder = mkdtempSync(join(tmpdir(), 'feega-plain-'))) {
  const sent: ViewMessage[] = [];
  const memory = new Map<string, unknown>();
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: mkdtempSync(join(tmpdir(), 'feega-launcher-')),
    send: (m: ViewMessage) => void sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => settingsWith(() => undefined),
    stored: (key: string) => memory.get(key),
    store: async (key: string, value: unknown) => void memory.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    chooseApp: async () => null,
    chooseScript: async () => null,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, folder);
  sessions.push(session);
  const started = await session.start();
  const last = <K extends ToView>(kind: K) => sent.filter((m): m is Extract<ViewMessage, { kind: K }> => m.kind === kind).at(-1);

  return { session, started, sent, folder, last, send: (m: HostMessage) => handle(m), presence: () => last(ToView.Presence)?.presence };
}

describe('a folder without an app', () => {
  it('opens to design, with no server state and nothing written', async () => {
    const t = await opened();

    expect(t.presence()).toBe(AppPresence.None);
    expect(t.last(ToView.App)).toMatchObject({ project: t.folder.split('/').pop(), url: expect.stringMatching(/^http/) });
    expect(t.sent.filter((m) => m.kind === ToView.Server && m.state !== ServerState.Running)).toEqual([]);
    expect(t.session.url()).toBeNull();
    await t.send({ kind: ToHost.Ready });
    await new Promise((done) => setTimeout(done, 3000));
    expect(readdirSync(t.folder)).toEqual([]);
  });

  it('counts a manifest nobody can run yet as no app', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'feega-plain-'));
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'exit 1' } }));

    expect((await opened(folder)).presence()).toBe(AppPresence.None);
  });

  it('says in one line why there is still no app when asked to look', async () => {
    const t = await opened();

    await t.send({ kind: ToHost.Server, action: ServerAction.LookAgain });

    expect(t.last(ToView.Presence)).toMatchObject({ presence: AppPresence.None, line: 'there is no app in this folder yet.' });
  });

  it('stays in design while a new app does not answer, then shows it at the first real answer', async () => {
    const t = await opened();

    appIn(t.folder, HALF_MADE);
    await vi.waitFor(() => expect(t.last(ToView.Presence)?.line).toBeTruthy(), ANSWER_MS);
    expect(t.presence()).toBe(AppPresence.None);
    expect(t.sent.filter((m) => m.kind === ToView.Server && m.state === ServerState.Stopped)).toEqual([]);

    appIn(t.folder, SERVER);
    await t.send({ kind: ToHost.Server, action: ServerAction.LookAgain });
    await vi.waitFor(() => expect(t.presence()).toBe(AppPresence.Running), ANSWER_MS);
    expect(t.session.url()).toBe(t.last(ToView.App)!.url);
  }, ANSWER_MS * 2);

  it('takes its boards along to an app made in a subfolder', async () => {
    const t = await opened();
    mkdirSync(join(t.folder, '.feega/boards/posters'), { recursive: true });
    writeFileSync(join(t.folder, '.feega/boards/posters/board.json'), '{}');

    appIn(join(t.folder, 'web'), SERVER);
    await vi.waitFor(() => expect(t.presence()).toBe(AppPresence.Running), ANSWER_MS);

    expect(t.session.root()).toBe(join(t.folder, 'web'));
    expect(readdirSync(join(t.folder, 'web/.feega/boards'))).toEqual(['posters']);
    expect(t.last(ToView.App)!.project).toBe(t.folder.split('/').pop());
  }, ANSWER_MS * 2);
});

describe('a folder with an app that does not start', () => {
  it('keeps its pages and says why', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'feega-broken-'));
    appIn(folder, "throw new Error('broken')");
    const t = await opened(folder);

    expect(t.presence()).toBe(AppPresence.Down);
    expect(t.last(ToView.Server)).toMatchObject({ state: ServerState.Stopped, reason: expect.any(String) });
  }, ANSWER_MS * 2);
});
