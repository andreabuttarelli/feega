import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { StartCause, startDev, type Refused, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const LAUNCHER = mkdtempSync(join(tmpdir(), 'feega-launcher-'));

const DEV_FAILS_ON_MISSING_MODULE = `node -e "console.error('Error: Cannot find module \\'left-pad\\'');process.exit(1)"`;

function app(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'feega-consent-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function hooksWith(install: InstallPolicy) {
  const hooks = { log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install, signal: new AbortController().signal } satisfies StartHooks;
  return hooks;
}

const manifest = (scripts: Record<string, string>, dependencies = {}) => JSON.stringify({ name: 'app', scripts, dependencies });
const MISSING = { 'left-pad': 'file:./left-pad' };

describe('installing dependencies is the default', () => {
  it('installs when node_modules is missing, without asking, and says which manager and how long', async () => {
    const root = app({ 'package.json': manifest({ dev: 'node -e "0"' }, MISSING) });
    const hooks = hooksWith(InstallPolicy.Auto);

    await startDev(root, LAUNCHER, hooks);

    expect(hooks.installing).toHaveBeenCalledWith('Installing dependencies with npm (first run only)…');
    expect(hooks.log).toHaveBeenCalledWith('feega: Installing dependencies with npm (first run only)…\n');
  });

  it('does not install when the user opted out, and tells the command to run', async () => {
    const root = app({ 'package.json': manifest({ dev: 'node -e "0"' }, MISSING) });
    const hooks = hooksWith(InstallPolicy.Skip);

    const out = (await startDev(root, LAUNCHER, hooks)) as Refused;

    expect(hooks.installing).not.toHaveBeenCalled();
    expect(out.cause).toBe(StartCause.InstallSkipped);
    expect(out.refused).toContain('Run it yourself: cd ');
    expect(out.refused).toContain('npm install');
  });

  it('reinstalls once when the dev server dies on a missing module, then retries once', async () => {
    const root = app({ 'package.json': manifest({ dev: DEV_FAILS_ON_MISSING_MODULE }), 'node_modules/.keep': '' });
    const hooks = hooksWith(InstallPolicy.Auto);

    const out = (await startDev(root, LAUNCHER, hooks)) as Refused;

    expect(hooks.installing).toHaveBeenCalledTimes(1);
    expect(hooks.log).toHaveBeenCalledWith(expect.stringContaining('Reinstalling dependencies once'));
    expect(hooks.log).toHaveBeenCalledWith(expect.stringContaining('The module "left-pad" is missing'));
    expect(out.cause).toBe(StartCause.MissingModule);
  });

  it('does not reinstall after a missing module when installing is off', async () => {
    const root = app({ 'package.json': manifest({ dev: DEV_FAILS_ON_MISSING_MODULE }), 'node_modules/.keep': '' });
    const hooks = hooksWith(InstallPolicy.Skip);

    const out = (await startDev(root, LAUNCHER, hooks)) as Refused;

    expect(hooks.installing).not.toHaveBeenCalled();
    expect(out.cause).toBe(StartCause.MissingModule);
  });
});

describe('a package.json with no dev script', () => {
  it('refuses with the scripts to pick from', async () => {
    const root = app({ 'package.json': manifest({ build: 'x', 'serve:local': 'y' }) });

    const out = (await startDev(root, LAUNCHER, hooksWith(InstallPolicy.Auto))) as Refused;

    expect(out).toMatchObject({ cause: StartCause.NoScript, scripts: ['build', 'serve:local'], run: ['npm', 'run'] });
  });

  it('starts the script remembered as the dev command', async () => {
    const root = app({ 'package.json': manifest({ 'serve:local': 'node -e "console.log(1)"' }), 'node_modules/.keep': '' });

    const out = (await startDev(root, LAUNCHER, hooksWith(InstallPolicy.Auto), 'npm run serve:local')) as Refused;

    expect(out.cause).not.toBe(StartCause.NoScript);
  });
});
