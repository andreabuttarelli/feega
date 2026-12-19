import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey, StylingChoice } from '../settings';
import { nodePlatform } from './node-platform';
import { Stored, type Platform } from './platform';
import { AlertKind } from './ai/agent-alert';

type Wire = { sent: ViewMessage[]; fromView: (message: HostMessage) => void };

const memory = vi.hoisted(() => ({ config: new Map<string, unknown>(), state: new Map<string, unknown>(), global: new Map<string, unknown>(), handlers: [] as ((m: unknown) => void)[], sent: [] as unknown[], shown: [] as [string, string, string][], answer: 'Open' as string | undefined, focused: true, visible: true, revealed: 0 }));

vi.mock('vscode', () => ({
  ViewColumn: { One: 1, Beside: -2 },
  ConfigurationTarget: { Global: 1 },
  workspace: {
    getConfiguration: () => ({
      get: (key: string, fallback: unknown) => (memory.config.has(key) ? memory.config.get(key) : fallback),
      update: async (key: string, value: unknown) => void memory.config.set(key, value)
    })
  },
  window: {
    state: { get focused() { return memory.focused; } },
    showInformationMessage: async (text: string, action: string) => (memory.shown.push(['info', text, action]), memory.answer),
    showWarningMessage: async (text: string, action: string) => (memory.shown.push(['warning', text, action]), memory.answer)
  },
  commands: {},
  env: {},
  Uri: {}
}));

const { vsCodePlatform } = await import('./vscode-platform');

function vsCode(): [Platform, Wire] {
  const context = { secrets: { get: async () => undefined, store: async () => undefined, delete: async () => undefined }, globalStorageUri: { fsPath: '/storage' }, extensionPath: '/extension', extension: { packageJSON: { version: '1.2.3' } }, workspaceState: { get: (k: string) => memory.state.get(k), update: async (k: string, v: unknown) => void memory.state.set(k, v) }, globalState: { get: (k: string) => memory.global.get(k), update: async (k: string, v: unknown) => void memory.global.set(k, v) } };
  const panel = {
    viewColumn: 1,
    get visible() { return memory.visible; },
    reveal: () => void memory.revealed++,
    webview: { postMessage: async (m: unknown) => (memory.sent.push(m), true), onDidReceiveMessage: (h: (m: unknown) => void) => (memory.handlers.push(h), { dispose: () => undefined }) }
  };
  memory.config.clear();
  memory.state.clear();
  memory.sent.length = 0;
  memory.handlers.length = 0;
  const platform = vsCodePlatform({ context, output: { append: () => undefined, show: () => undefined }, launcher: '/l' } as never, panel as never, new Map());
  return [platform, { sent: memory.sent as ViewMessage[], fromView: (m) => memory.handlers.forEach((h) => h(m)) }];
}

function node(): [Platform, Wire] {
  const root = mkdtempSync(join(tmpdir(), 'feega-platform-'));
  const sent: ViewMessage[] = [];
  const handlers: ((m: HostMessage) => unknown)[] = [];
  const transport = { send: (m: ViewMessage) => sent.push(m), receive: (h: (m: HostMessage) => unknown) => void handlers.push(h) };
  const platform = nodePlatform({ root, launcher: '/l', version: '1.2.3', transport, print: () => undefined, launch: async () => false });
  return [platform, { sent, fromView: (m) => handlers.forEach((h) => h(m)) }];
}

const ADAPTERS: [string, () => [Platform, Wire]][] = [
  ['vscode', vsCode],
  ['node', node]
];

describe.each(ADAPTERS)('the %s host platform', (_name, make) => {
  it('delivers host messages to the view and view messages to the host', () => {
    const [platform, wire] = make();
    const got: HostMessage[] = [];
    platform.receive((m) => got.push(m));

    platform.send({ kind: ToView.Status, text: 'hi' });
    wire.fromView({ kind: ToHost.Ready });

    expect(wire.sent).toEqual([{ kind: ToView.Status, text: 'hi' }]);
    expect(got).toEqual([{ kind: ToHost.Ready }]);
  });

  it('starts from the default settings and keeps a changed one', async () => {
    const [platform] = make();

    expect(platform.settings()[SettingKey.Styling]).toBe(StylingChoice.Auto);
    await platform.setSetting(SettingKey.Styling, StylingChoice.Css);

    expect(platform.settings()[SettingKey.Styling]).toBe(StylingChoice.Css);
    expect(platform.settings()[SettingKey.DevCommand]).toBe('');
  });

  it('keeps what the session stores', async () => {
    const [platform] = make();

    expect(platform.stored(Stored.Prefs)).toBeUndefined();
    await platform.store(Stored.Prefs, { size: 'phone' });

    expect(platform.stored(Stored.Prefs)).toEqual({ size: 'phone' });
  });

  it('names its version', () => {
    expect(make()[0].version).toBe('1.2.3');
  });
});

describe('the dictation helper shipped with the editor', () => {
  it('is found inside the extension', () => {
    expect(vsCode()[0].dictationApp).toBe(join('/extension', 'dist', 'dictation', 'Feega Dictation.app'));
  });
});

describe('the node platform on disk', () => {
  it('keeps settings in .feega/settings.json, read again on the next start', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-settings-'));
    const make = () => nodePlatform({ root, launcher: '', version: '', transport: { send: () => undefined, receive: () => undefined }, print: () => undefined, launch: async () => false });

    await make().setSetting(SettingKey.DevCommand, 'pnpm dev');

    expect(JSON.parse(readFileSync(join(root, '.feega/settings.json'), 'utf8'))).toEqual({ [SettingKey.DevCommand]: 'pnpm dev' });
    expect(make().settings()[SettingKey.DevCommand]).toBe('pnpm dev');
  });

  it('keeps state outside the project tree', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-state-'));
    const cache = mkdtempSync(join(tmpdir(), 'feega-cache-'));
    const make = () => nodePlatform({ root, launcher: '', version: '', transport: { send: () => undefined, receive: () => undefined }, print: () => undefined, launch: async () => false, env: { XDG_CACHE_HOME: cache } });

    await make().store(Stored.App, 'web');

    expect(existsSync(join(root, '.feega/state.json'))).toBe(false);
    expect(make().stored(Stored.App)).toBe('web');
  });

  it('forgets the edit history when the editor restarts', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-history-'));
    const cache = mkdtempSync(join(tmpdir(), 'feega-cache-'));
    const make = () => nodePlatform({ root, launcher: '', version: '', transport: { send: () => undefined, receive: () => undefined }, print: () => undefined, launch: async () => false, env: { XDG_CACHE_HOME: cache } });
    const running = make();

    await running.store(Stored.History, { steps: [1], undone: [] });

    expect(running.stored(Stored.History)).toEqual({ steps: [1], undone: [] });
    expect(make().stored(Stored.History)).toBeUndefined();
  });

  it('reopens with the last preview width and panel widths', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-prefs-'));
    const cache = mkdtempSync(join(tmpdir(), 'feega-cache-'));
    const make = () => nodePlatform({ root, launcher: '', version: '', transport: { send: () => undefined, receive: () => undefined }, print: () => undefined, launch: async () => false, env: { XDG_CACHE_HOME: cache } });

    await make().store(Stored.Prefs, { size: 'phone', custom: 700, barClosed: false, barWidth: 320 });

    expect(make().stored(Stored.Prefs)).toEqual({ size: 'phone', custom: 700, barClosed: false, barWidth: 320 });
  });

  it('keeps the state file readable when prefs are saved in quick succession', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-race-'));
    const cache = mkdtempSync(join(tmpdir(), 'feega-cache-'));
    const make = () => nodePlatform({ root, launcher: '', version: '', transport: { send: () => undefined, receive: () => undefined }, print: () => undefined, launch: async () => false, env: { XDG_CACHE_HOME: cache } });
    const running = make();

    await Promise.all(Array.from({ length: 20 }, (_, i) => running.store(Stored.Prefs, { route: '/a'.padEnd(40 - i, 'x') })));

    expect(make().stored(Stored.Prefs)).toEqual({ route: '/a'.padEnd(21, 'x') });
  });

  it('serves the library catalog that ships next to the launcher', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'feega-dist-'));
    mkdirSync(join(dist, 'launcher'));
    writeFileSync(join(dist, 'library.json'), JSON.stringify({ items: [], tokens: '' }));
    const platform = nodePlatform({ root: '/app', launcher: join(dist, 'launcher'), version: '', env: {}, transport: { send: () => undefined, receive: () => undefined }, print: () => undefined });

    expect(await platform.library?.()).toEqual({ items: [], tokens: '' });
  });

  it('prints where a source is and opens it in VS Code at its line', async () => {
    const launched: string[][] = [];
    const printed: string[] = [];
    const platform = (codeOk: boolean) =>
      nodePlatform({ root: '/app', launcher: '', version: '', env: {}, transport: { send: () => undefined, receive: () => undefined }, print: (l) => printed.push(l), launch: async (c, a) => (launched.push([c, ...a]), codeOk) });

    await platform(true).openSource('/app', { file: 'src/App.svelte', line: 4, col: 2 });
    await platform(false).openSource('/app', { file: 'src/App.svelte', line: 4, col: 2 });

    expect(launched[0]).toEqual(['code', '-g', `${join('/app', 'src/App.svelte')}:4:2`]);
    expect(printed).toEqual([`${join('/app', 'src/App.svelte')}:4:2`, `${join('/app', 'src/App.svelte')}:4:2`]);
  });
});

describe('the alert port', () => {
  const finished = { kind: AlertKind.Finished, chat: 'c1', text: 'Claude Code finished in shop' };
  const asking = { kind: AlertKind.Permission, chat: 'c1', text: 'Claude Code needs permission to edit a file' };

  it('vscode: counts as looking only while the panel is visible in a focused window', () => {
    const [platform] = vsCode();

    memory.visible = true;
    memory.focused = true;
    expect(platform.alerts!.looking!()).toBe(true);
    memory.visible = false;
    expect(platform.alerts!.looking!()).toBe(false);
    memory.visible = true;
    memory.focused = false;
    expect(platform.alerts!.looking!()).toBe(false);
  });

  it('vscode: an information message for a finished turn, a warning for a permission, both with Open', async () => {
    const [platform] = vsCode();
    memory.shown.length = 0;

    await platform.alerts!.show(finished);
    await platform.alerts!.show(asking);

    expect(memory.shown).toEqual([['info', `Feega: ${finished.text}`, 'Open'], ['warning', `Feega: ${asking.text}`, 'Open']]);
  });

  it('vscode: Open brings the panel forward and reports the click', async () => {
    const [platform] = vsCode();
    memory.revealed = 0;
    memory.answer = 'Open';

    expect(await platform.alerts!.show(finished)).toBe(true);
    expect(memory.revealed).toBe(1);

    memory.answer = undefined;
    expect(await platform.alerts!.show(finished)).toBe(false);
    expect(memory.revealed).toBe(1);
  });

  it('node: sends the alert to the page, which owns the notification', async () => {
    const [platform, wire] = node();

    expect(await platform.alerts!.show(asking)).toBe(false);
    platform.alerts!.clear('c1');

    expect(wire.sent).toEqual([{ kind: ToView.Alert, alert: asking }, { kind: ToView.AlertClear, chat: 'c1' }]);
    expect(platform.alerts!.looking).toBeUndefined();
  });
});
