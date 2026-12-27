import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildSync } from 'esbuild';
import { expect, it } from 'vitest';
import { darwinSwapPlan } from './swap-plan';

const electronHere = (): string => {
  try {
    return createRequire(import.meta.url)('electron') as string;
  } catch {
    return '';
  }
};

const ELECTRON = process.platform === 'darwin' ? electronHere() : '';

it.skipIf(!existsSync(ELECTRON))('replaces the app again when the last update left the old one behind', () => {
  const root = mkdtempSync(join(tmpdir(), 'feega-swap-'));
  const appAt = (name: string, says: string) => {
    const resources = join(root, name, 'Contents/Resources');
    mkdirSync(resources, { recursive: true });
    copyFileSync(join(dirname(ELECTRON), '../Resources/default_app.asar'), join(resources, 'app.asar'));
    writeFileSync(join(resources, says), says);

    return join(root, name);
  };
  const plan = darwinSwapPlan({ current: appAt('Feega.app', 'two'), fresh: appAt('fresh/Feega.app', 'three'), backup: appAt('old/Feega.app', 'one'), relaunch: false, pid: 0 });
  const io = join(root, 'io.cjs');
  buildSync({ entryPoints: [join(import.meta.dirname, 'darwin-io.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: io });

  execFileSync(ELECTRON, ['-e', `require(${JSON.stringify(io)}).runPlan(${JSON.stringify(plan)}).catch((error) => { console.error(error.message); process.exit(1); })`], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'pipe' });

  expect(existsSync(join(root, 'Feega.app/Contents/Resources/three'))).toBe(true);
  expect(existsSync(join(root, 'old/Feega.app/Contents/Resources/two'))).toBe(true);
});
