import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AcpId, adapterOf } from './acp-agents';
import { adapters, explain, NPM_MISSING, OFFLINE, type AdapterDeps } from './adapters';

const NODE = { command: '/node', env: { ELECTRON_RUN_AS_NODE: '1' } };

function setup(fail?: Error, extra: Partial<AdapterDeps> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'adapters-'));
  const calls: string[][] = [];
  const npm = async (args: string[]) => {
    calls.push(args);
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (fail) {
      throw fail;
    }
    const prefix = args[args.indexOf('--prefix') + 1];
    const [pkg] = Object.keys(JSON.parse(readFileSync(join(prefix, 'package.json'), 'utf8')).dependencies);
    const root = join(prefix, 'node_modules', pkg);
    mkdirSync(join(root, 'dist'), { recursive: true });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ bin: { tool: 'dist/index.js' } }));
  };
  return { dir, calls, store: adapters({ dir, node: NODE, npm, own: () => null, ...extra }) };
}

describe('the adapter store', () => {
  it('is not ready before the install and launches the installed entry with node afterwards', async () => {
    const t = setup();
    expect(t.store.ready(AcpId.Claude)).toBe(false);

    await t.store.install(AcpId.Claude);

    const spec = adapterOf(AcpId.Claude)!;
    expect(t.store.ready(AcpId.Claude)).toBe(true);
    const folder = readdirSync(t.dir)[0];
    expect(JSON.parse(readFileSync(join(t.dir, folder, 'package.json'), 'utf8')).dependencies).toEqual({ [spec.pkg]: spec.version });
    expect(t.store.launch(AcpId.Claude)).toEqual({
      command: '/node',
      args: [join(t.dir, folder, 'node_modules', spec.pkg, 'dist/index.js')],
      env: NODE.env
    });
  });

  it('shares the Claude adapter with Feega: installed once, ready for both', async () => {
    const t = setup();

    await Promise.all([t.store.install(AcpId.Claude), t.store.install(AcpId.Feega)]);

    expect(t.calls).toHaveLength(1);
    expect(t.store.ready(AcpId.Feega)).toBe(true);
    expect(t.store.launch(AcpId.Feega)).toEqual(t.store.launch(AcpId.Claude));
  });

  it('pins the bundled Claude Code of the Claude adapter through an override', async () => {
    const t = setup();

    await t.store.install(AcpId.Claude);

    const folder = readdirSync(t.dir)[0];
    const manifest = JSON.parse(readFileSync(join(t.dir, folder, 'package.json'), 'utf8'));
    expect(manifest.overrides).toEqual(adapterOf(AcpId.Claude)!.overrides);
    expect(manifest.overrides).toHaveProperty(['@anthropic-ai/claude-agent-sdk']);
  });

  it('installs into a real path, because npm ignores overrides under a symlinked prefix', async () => {
    const real = mkdtempSync(join(tmpdir(), 'adapters-real-'));
    const link = `${real}-link`;
    symlinkSync(real, link);
    const t = setup(undefined, { dir: link });

    await t.store.install(AcpId.Claude);

    const prefix = t.calls[0][t.calls[0].indexOf('--prefix') + 1];
    expect(realpathSync(prefix)).toBe(prefix);
  });

  it('installs once when asked twice at the same time', async () => {
    const t = setup();

    await Promise.all([t.store.install(AcpId.Pi), t.store.install(AcpId.Pi)]);

    expect(t.calls).toHaveLength(1);
  });

  it('downloads once when two projects open at the same time', async () => {
    const first = setup();
    const second = setup(undefined, { dir: first.dir });

    await Promise.all([first.store.install(AcpId.Pi), second.store.install(AcpId.Pi)]);

    expect([...first.calls, ...second.calls]).toHaveLength(1);
    expect(second.store.ready(AcpId.Pi)).toBe(true);
    expect(readdirSync(first.dir)).toEqual([`pi-acp@${adapterOf(AcpId.Pi)!.version}`]);
  });

  it('takes over a download whose window was killed', async () => {
    const t = setup();
    const gone = spawnSync(process.execPath, ['-e', '']).pid;
    writeFileSync(join(t.dir, `pi-acp@${adapterOf(AcpId.Pi)!.version}.install.json`), String(gone));

    await t.store.install(AcpId.Pi);

    expect(t.store.ready(AcpId.Pi)).toBe(true);
  });

  it('leaves the update of another window alone', async () => {
    const t = setup();
    writeFileSync(join(t.dir, 'sdk-update.lock'), '5');

    await t.store.install(AcpId.Pi);

    expect(existsSync(join(t.dir, 'sdk-update.lock'))).toBe(true);
  });

  it('removes a version that is no longer pinned', async () => {
    const t = setup();
    mkdirSync(join(t.dir, 'pi-acp@0.0.1', 'node_modules'), { recursive: true });
    mkdirSync(join(t.dir, 'gone-pkg@1.0.0'), { recursive: true });

    await t.store.install(AcpId.Pi);

    expect(readdirSync(t.dir)).toEqual([`pi-acp@${adapterOf(AcpId.Pi)!.version}`]);
  });

  it('is not ready and can retry after a failed install', async () => {
    const t = setup(new Error('boom'));

    await expect(t.store.install(AcpId.Codex)).rejects.toThrow('boom');
    await expect(t.store.install(AcpId.Codex)).rejects.toThrow('boom');

    expect(t.store.ready(AcpId.Codex)).toBe(false);
    expect(t.calls).toHaveLength(2);
    expect(existsSync(t.dir)).toBe(true);
  });
});

describe('what an install failure tells the user', () => {
  it('says npm is missing when it cannot be started', () => {
    expect(explain('ENOENT', '')).toBe(NPM_MISSING);
  });

  it('says the network is unreachable when npm could not fetch', () => {
    expect(explain(1, 'npm error code ENOTFOUND\nnpm error network request failed')).toBe(OFFLINE);
    expect(explain(1, 'npm error code EAI_AGAIN')).toBe(OFFLINE);
  });

  it('keeps the last line of npm otherwise', () => {
    expect(explain(1, 'npm error first\nnpm error E404 not found')).toBe('npm error E404 not found');
  });
});

const OWN = { path: '/home/me/.local/bin/claude', version: '2.1.354' };
const OWN_ENV = 'CLAUDE_CODE_EXECUTABLE';

describe('the user\'s own Claude Code', () => {
  it('is used when it is recent enough, and the private copy is not downloaded', async () => {
    const t = setup(undefined, { own: () => OWN, smoke: async () => true });

    await t.store.install(AcpId.Claude);

    expect(t.calls[0]).toContain('--omit=optional');
    expect(t.store.ready(AcpId.Claude)).toBe(true);
    expect(t.store.launch(AcpId.Claude).env).toMatchObject({ [OWN_ENV]: OWN.path });
    expect(t.store.runtime(AcpId.Claude)).toEqual({ kind: 'own', ...OWN });
  });

  it('falls back to the private copy when that one is newer, so a new model is not hidden', async () => {
    const t = setup(undefined, { own: () => ({ ...OWN, version: '2.1.352' }), smoke: async () => true });

    await t.store.install(AcpId.Claude);

    expect(t.calls[0]).not.toContain('--omit=optional');
    expect(t.store.runtime(AcpId.Claude)).toEqual({ kind: 'private' });
  });

  it('falls back to the private copy when it is older than the minimum', async () => {
    const t = setup(undefined, { own: () => ({ ...OWN, version: '2.1.100' }), smoke: async () => true });

    await t.store.install(AcpId.Claude);

    expect(t.calls[0]).not.toContain('--omit=optional');
    expect(t.store.launch(AcpId.Claude).env).not.toHaveProperty(OWN_ENV);
    expect(t.store.runtime(AcpId.Claude)).toEqual({ kind: 'private' });
  });

  it('falls back when there is none, and installs the private copy', async () => {
    const t = setup(undefined, { own: () => null, smoke: async () => true });

    await t.store.install(AcpId.Claude);

    expect(t.calls[0]).not.toContain('--omit=optional');
    expect(t.store.launch(AcpId.Claude).env).not.toHaveProperty(OWN_ENV);
  });

  it('falls back and remembers the version when the smoke test fails', async () => {
    const t = setup(undefined, { own: () => OWN, smoke: async (launch) => !launch.env?.[OWN_ENV] });

    await t.store.install(AcpId.Claude);

    expect(t.calls).toHaveLength(2);
    expect(t.calls[1]).not.toContain('--omit=optional');
    expect(t.store.launch(AcpId.Claude).env).not.toHaveProperty(OWN_ENV);
    expect(t.store.ready(AcpId.Claude)).toBe(true);
  });

  it('is no longer ready when the own copy goes away and only a lean install exists', async () => {
    let own: typeof OWN | null = OWN;
    const t = setup(undefined, { own: () => own, smoke: async () => true });
    await t.store.install(AcpId.Claude);

    own = null;

    expect(t.store.ready(AcpId.Claude)).toBe(false);
  });

  it('is not used for an agent that has no own binary rule', async () => {
    const t = setup(undefined, { own: () => OWN, smoke: async () => true });

    await t.store.install(AcpId.Pi);

    expect(t.calls[0]).not.toContain('--omit=optional');
  });
});

describe('the self-updating SDK copy', () => {
  const SDK = '@anthropic-ai/claude-agent-sdk';
  const baseline = adapterOf(AcpId.Claude)!.overrides![SDK];
  const sdkOf = (dir: string) => readdirSync(dir).filter((name) => name.includes('+'));
  const ok = { smoke: async () => true };

  it('installs the newest release side by side, makes it current and keeps the previous one', async () => {
    const t = setup(undefined, { ...ok, published: async () => [baseline, '0.3.999'], now: () => 1 });
    await t.store.install(AcpId.Claude);

    expect(await t.store.update?.(AcpId.Claude)).toBe(true);

    expect(sdkOf(t.dir)).toHaveLength(2);
    expect(t.store.launch(AcpId.Claude).args[0]).toContain('+0.3.999');
  });

  it('stays on the last working copy when the smoke test fails', async () => {
    const t = setup(undefined, { smoke: async () => false, published: async () => ['0.3.999'], now: () => 1 });
    await t.store.install(AcpId.Claude);
    const before = t.store.launch(AcpId.Claude);

    expect(await t.store.update?.(AcpId.Claude)).toBe(false);

    expect(t.store.launch(AcpId.Claude)).toEqual(before);
    expect(sdkOf(t.dir)).toHaveLength(1);
  });

  it('leaves no half-downloaded copy when the download breaks', async () => {
    const broken = async (args: string[]) => {
      const prefix = args[args.indexOf('--prefix') + 1];
      mkdirSync(join(prefix, 'node_modules'), { recursive: true });
      throw new Error('broken download');
    };
    const t = setup(undefined, { ...ok, published: async () => ['0.3.999'], now: () => 1 });
    await t.store.install(AcpId.Claude);
    const folders = readdirSync(t.dir);
    const flaky = adapters({ dir: t.dir, node: NODE, npm: broken, own: () => null, ...ok, published: async () => ['0.3.999'], now: () => 1 });

    expect(await flaky.update?.(AcpId.Claude)).toBe(false);

    expect(readdirSync(t.dir).sort()).toEqual([...folders].sort());
  });

  it('stays silent when the registry is unreachable', async () => {
    const t = setup(undefined, { ...ok, published: async () => { throw new Error(OFFLINE); }, now: () => 1 });
    await t.store.install(AcpId.Claude);

    expect(await t.store.update?.(AcpId.Claude)).toBe(false);
  });

  it('looks again only after a few hours, and not at all when switched off', async () => {
    let lookups = 0;
    const published = async () => { lookups += 1; return [baseline]; };
    const clock = { at: 1 };
    const t = setup(undefined, { ...ok, published, now: () => clock.at });
    await t.store.install(AcpId.Claude);

    await t.store.update?.(AcpId.Claude);
    await t.store.update?.(AcpId.Claude);
    expect(lookups).toBe(1);
    clock.at += 5 * 60 * 60 * 1000;
    await t.store.update?.(AcpId.Claude);
    expect(lookups).toBe(2);

    const off = setup(undefined, { ...ok, published, now: () => clock.at, updates: () => false });
    await off.store.install(AcpId.Claude);
    await off.store.update?.(AcpId.Claude);
    expect(lookups).toBe(2);
  });

  it('lets a second window wait while the first one downloads', async () => {
    const t = setup(undefined, { ...ok, published: async () => ['0.3.999'], now: () => 5 });
    await t.store.install(AcpId.Claude);
    writeFileSync(join(t.dir, 'sdk-update.lock'), '5');

    expect(await t.store.update?.(AcpId.Claude)).toBe(false);
  });

  it('skips the download when the own Claude Code is already the newest', async () => {
    const own = { path: '/bin/claude', version: '2.1.999' };
    const t = setup(undefined, { ...ok, own: () => own, published: async () => ['0.3.360'], bundledCli: async () => '2.1.360', now: () => 1 });
    await t.store.install(AcpId.Claude);
    const calls = t.calls.length;

    expect(await t.store.update?.(AcpId.Claude)).toBe(false);
    expect(t.calls.length).toBe(calls);
  });

  it('deletes everything but the current and the previous copy', async () => {
    let versions = ['0.3.998'];
    let clock = 1;
    const t = setup(undefined, { ...ok, published: async () => versions, now: () => clock });
    await t.store.install(AcpId.Claude);

    await t.store.update?.(AcpId.Claude);
    versions = ['0.3.999'];
    clock += 5 * 60 * 60 * 1000;
    await t.store.update?.(AcpId.Claude);
    versions = ['0.3.1000'];
    clock += 5 * 60 * 60 * 1000;
    await t.store.update?.(AcpId.Claude);

    const left = sdkOf(t.dir);
    expect(left).toHaveLength(2);
    expect(left.some((name) => name.endsWith('+0.3.1000'))).toBe(true);
    expect(left.some((name) => name.endsWith('+0.3.999'))).toBe(true);
  });
});
