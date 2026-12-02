import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { StartCause, startDev, type Refused, type StartHooks } from './dev-server';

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

function hooksAnswering(answer: boolean) {
  const hooks = { log: vi.fn(), installing: vi.fn(), spawned: vi.fn(), declined: vi.fn(), confirmInstall: vi.fn(async () => answer), signal: new AbortController().signal } satisfies StartHooks;
  return hooks;
}

const manifest = (scripts: Record<string, string>) => JSON.stringify({ name: 'app', scripts });

describe('installing dependencies needs consent', () => {
  it('asks before installing when node_modules is missing, and does not install on a no', async () => {
    const root = app({ 'package.json': manifest({ dev: 'node -e "0"' }) });
    const hooks = hooksAnswering(false);

    const out = (await startDev(root, LAUNCHER, hooks)) as Refused;

    expect(hooks.confirmInstall).toHaveBeenCalledTimes(1);
    expect(hooks.installing).not.toHaveBeenCalled();
    expect(out.cause).toBe(StartCause.InstallCancelled);
  });

  it('offers the install once when the dev server dies on a missing module, then retries once', async () => {
    const root = app({ 'package.json': manifest({ dev: DEV_FAILS_ON_MISSING_MODULE }), 'node_modules/.keep': '' });
    const hooks = hooksAnswering(true);

    const out = (await startDev(root, LAUNCHER, hooks)) as Refused;

    expect(hooks.confirmInstall).toHaveBeenCalledTimes(1);
    expect(hooks.installing).toHaveBeenCalledTimes(1);
    expect(out.cause).toBe(StartCause.MissingModule);
  });

  it('does not install after a missing module when the user says no', async () => {
    const root = app({ 'package.json': manifest({ dev: DEV_FAILS_ON_MISSING_MODULE }), 'node_modules/.keep': '' });
    const hooks = hooksAnswering(false);

    const out = (await startDev(root, LAUNCHER, hooks)) as Refused;

    expect(hooks.installing).not.toHaveBeenCalled();
    expect(out.cause).toBe(StartCause.MissingModule);
  });
});

describe('a package.json with no dev script', () => {
  it('refuses with the scripts to pick from', async () => {
    const root = app({ 'package.json': manifest({ build: 'x', 'serve:local': 'y' }) });

    const out = (await startDev(root, LAUNCHER, hooksAnswering(true))) as Refused;

    expect(out).toMatchObject({ cause: StartCause.NoScript, scripts: ['build', 'serve:local'], run: ['npm', 'run'] });
  });

  it('starts the script remembered as the dev command', async () => {
    const root = app({ 'package.json': manifest({ 'serve:local': 'node -e "console.log(1)"' }), 'node_modules/.keep': '' });

    const out = (await startDev(root, LAUNCHER, hooksAnswering(true), 'npm run serve:local')) as Refused;

    expect(out.cause).not.toBe(StartCause.NoScript);
  });
});
