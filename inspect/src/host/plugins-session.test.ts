import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Origin } from '@feega/plugin-api/external';
import { readRegistry } from '@feega/plugin-store/registry';
import { tarball } from '@feega/plugin-store/tar-fixture';
import { ToView, type ViewMessage } from '../messages';
import { saveProjectPlugin } from '@feega/plugin-store/project';
import { dryRunLink, pluginsSession, Standing } from './plugins-session';
import { pluginRoutes } from './plugin-routes';

const MANIFEST = JSON.stringify({ id: 'acme.hello', name: 'Hello', version: '1.0.0', permissions: ['selection'] });

let root: string;
let sent: ViewMessage[];
let told: string[];
let asked: string[];

const setup = (over: { terminal?: boolean; answer?: boolean; dev?: string[]; fetch?: (url: string) => Promise<Uint8Array> } = {}) => {
  const session = pluginsSession({
    host: { root, dev: () => over.dev ?? [], approve: over.terminal ? undefined : async (question) => (asked.push(question), over.answer ?? true) },
    post: (message) => void sent.push(message),
    notify: (text) => void told.push(text),
    fetch: over.fetch ?? (async () => tarball({ 'feega-plugin.json': MANIFEST, 'plugin.js': 'x' })),
    watch: () => () => undefined
  });
  return session;
};

const lastCatalog = () => (sent.filter((m) => m.kind === ToView.Plugins).at(-1) as Extract<ViewMessage, { kind: ToView.Plugins }>).catalog;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'feega-session-'));
  sent = [];
  told = [];
  asked = [];
});

describe('pluginsSession', () => {
  it('shows the catalog with installed and dev plugins', async () => {
    const dev = mkdtempSync(join(tmpdir(), 'feega-dev-'));
    mkdirSync(dev, { recursive: true });
    writeFileSync(join(dev, 'feega-plugin.json'), JSON.stringify({ id: 'me.dev', name: 'Dev', version: '0.0.1' }));
    writeFileSync(join(dev, 'plugin.js'), 'y');
    await setup({ dev: [dev] }).show();
    expect(lastCatalog().plugins).toMatchObject([{ id: 'me.dev', origin: Origin.Dev }]);
  });

  it('tells the host a plugin was installed, and only then', async () => {
    const installed: string[] = [];
    const base = { post: () => undefined, notify: () => undefined, watch: () => () => undefined };
    const session = pluginsSession({ ...base, host: { root, dev: () => [], approve: async () => true }, fetch: async () => tarball({ 'feega-plugin.json': MANIFEST, 'plugin.js': 'x' }), onInstalled: () => void installed.push('yes') });
    await session.install('github:acme/hello@v1.0.0');
    const declined = pluginsSession({ ...base, host: { root, dev: () => [], approve: async () => false }, onInstalled: () => void installed.push('no') });
    await declined.install('github:acme/other@v1.0.0');

    expect(installed).toEqual(['yes']);
  });

  it('installs after the user approves, then shows the new plugin', async () => {
    const session = setup();
    await session.install('github:acme/hello@v1.0.0');
    expect(asked[0]).toContain('See which element you select');
    expect(lastCatalog().plugins).toMatchObject([{ id: 'acme.hello', origin: Origin.Installed, enabled: true }]);
    expect(told).toEqual(['Installed acme.hello 1.0.0']);
  });

  it('installs nothing when the user declines', async () => {
    const session = setup({ answer: false });
    await session.install('github:acme/hello@v1.0.0');
    expect(readRegistry(root).installed).toEqual({});
    expect(told).toEqual(['not approved']);
  });

  it('sends the user to the terminal where it cannot ask', async () => {
    const session = setup({ terminal: true });
    await session.install('github:acme/hello@v1.0.0');
    expect(told).toEqual(['Install it from the terminal: npx feega plugin add github:acme/hello@v1.0.0']);
    expect(readRegistry(root).installed).toEqual({});
  });

  it('switches a plugin off and on, built-ins included', async () => {
    const session = setup();
    await session.enable('feega.mesh-gradient', false);
    expect(lastCatalog().disabled).toEqual(['feega.mesh-gradient']);
    await session.enable('feega.mesh-gradient', true);
    expect(lastCatalog().disabled).toEqual([]);
  });

  it('removes an installed plugin', async () => {
    const session = setup();
    await session.install('github:acme/hello@v1.0.0');
    await session.remove('acme.hello');
    expect(lastCatalog().plugins).toEqual([]);
  });

  it('tells the user when a removal fails', async () => {
    await setup().remove('nope');
    expect(told).toEqual(['nope is not installed']);
  });

  it('shows the catalog again when the watched files change', async () => {
    vi.useFakeTimers();
    let changed = () => undefined as void;
    const session = pluginsSession({ host: { root, dev: () => [] }, post: (m) => void sent.push(m), notify: () => undefined, fetch: async () => new Uint8Array(), watch: (_dir, onChange) => ((changed = onChange), () => undefined) });
    await session.show();
    const before = sent.length;
    changed();
    await vi.advanceTimersByTimeAsync(500);
    expect(sent.length).toBeGreaterThan(before);
    session.stop();
    vi.useRealTimers();
  });
});

describe('a plugin that came with the project', () => {
  let project: string;
  const asProject = (extra: { dry?: Parameters<typeof pluginsSession>[0]['dry'] } = {}) =>
    pluginsSession({ host: { root, project, dev: () => [] }, post: (message) => void sent.push(message), notify: (text) => void told.push(text), watch: () => () => undefined, ...extra });
  const pendingNow = () => lastCatalog().pending;
  const written = (script = 'api.notify("a");') => saveProjectPlugin(project, { name: 'radius', manifest: { name: 'Radius', permissions: ['selection', 'edit.style'], contributions: { command: [{ id: 'go', title: 'Go' }] } }, script });

  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), 'feega-project-session-'));
  });

  it('does not run until this person approves that exact content', async () => {
    await written();
    const session = asProject();
    await session.show();
    expect(lastCatalog().plugins).toEqual([]);
    expect(pendingNow()).toMatchObject([{ id: 'project.radius', changed: false }]);
    expect((await session.status('radius')).standing).toBe(Standing.WaitingForApproval);

    expect(await session.approveProject('project.radius', pendingNow()[0].hash)).toEqual({ ok: true });
    expect(lastCatalog().plugins).toMatchObject([{ id: 'project.radius' }]);
    expect(readRegistry(root).approved[`${project}::project.radius`]).toMatchObject({ hash: expect.any(String) });
  });

  it('refuses an approval of content that changed after the person looked at it', async () => {
    await written();
    const session = asProject();
    await session.show();
    const looked = pendingNow()[0].hash;
    await written('api.notify("something else");');
    await session.show();

    expect(await session.approveProject('project.radius', looked)).toMatchObject({ ok: false });
    expect(lastCatalog().plugins).toEqual([]);
  });

  it('refuses to approve what is not waiting', async () => {
    await asProject().show();
    expect(await asProject().approveProject('project.ghost', 'x')).toMatchObject({ ok: false });
  });

  it('asks again, and says it changed, when a colleague edits an approved plugin', async () => {
    await written();
    const session = asProject();
    await session.show();
    await session.approveProject('project.radius', pendingNow()[0].hash);
    await written('api.notify("colleague");');
    await session.show();

    expect(lastCatalog().plugins).toEqual([]);
    expect(pendingNow()).toMatchObject([{ changed: true }]);
    expect((await session.status('radius')).standing).toBe(Standing.ChangedWaitingForApproval);
  });

  it('keeps what the plugin prints, and says when it stopped', async () => {
    await written();
    const session = asProject();
    await session.show();
    await session.approveProject('project.radius', pendingNow()[0].hash);
    session.noticed('project.radius', 'loaded' as never, '');
    session.noticed('project.radius', 'warn' as never, 'radius is 4');
    expect((await session.status('radius')).standing).toBe(Standing.Running);
    session.noticed('project.radius', 'stopped' as never, 'it did not answer for 5 s and was stopped');
    const status = await session.status('radius');
    expect(status.standing).toBe(Standing.Stopped);
    expect(status.console).toEqual([
      { level: 'warn', text: 'radius is 4' },
      { level: 'stopped', text: 'it did not answer for 5 s and was stopped' }
    ]);
  });

  it('gives an agent no route that approves, trusts or grants', () => {
    const routes = Object.keys(pluginRoutes({ status: async () => null, check: async () => null, refresh: async () => null }));
    expect(routes).toEqual(['/plugins/status', '/plugins/check', '/plugins/refresh']);
  });

  it('checks a plugin and runs its dry run through the editor', async () => {
    await written();
    const report = { problems: [], proposals: [], sections: [], handles: 0, notified: ['a'], console: [] };
    const out = await asProject({ dry: async () => report }).check('radius');
    expect(out.checked).toMatchObject({ ok: true });
    expect(out.dryRun).toEqual(report);
  });

  it('does not start a dry run for a plugin that fails the static check', async () => {
    await saveProjectPlugin(project, { name: 'quiet', manifest: { name: 'Quiet', permissions: [], contributions: {} }, script: 'api.notify("a");' });
    let ran = false;
    const out = await asProject({ dry: async () => ((ran = true), { problems: [], proposals: [], sections: [], handles: 0, notified: [], console: [] }) }).check('quiet');
    expect(out.checked).toMatchObject({ ok: false });
    expect(ran).toBe(false);
  });
});

describe('the dry run link', () => {
  it('hands the editor the plugin and gets the report back', async () => {
    const posted: ViewMessage[] = [];
    const link = dryRunLink((message) => void posted.push(message));
    const report = { problems: [], proposals: [], sections: [], handles: 0, notified: [], console: [] };
    const asking = link.ask({ id: 'project.a' }, 'code');
    const request = (posted[0] as { request: number }).request;
    link.done(request, report);
    expect(await asking).toEqual(report);
  });

  it('answers with a problem, not a hang, when the editor never answers', async () => {
    vi.useFakeTimers();
    const link = dryRunLink(() => undefined);
    const asking = link.ask({}, 'code');
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await asking).problems).toHaveLength(1);
    vi.useRealTimers();
  });
});

