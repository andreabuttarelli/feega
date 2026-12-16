import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { launchChromium, playwrightCli } from './playwright-runtime';

async function fakePlaywright(root: string, origin: string, exportsField: object): Promise<void> {
  const dir = join(root, 'node_modules', 'playwright');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'playwright', version: '1.0.0', main: 'index.js', exports: exportsField }));
  await writeFile(join(dir, 'index.js'), `module.exports = { chromium: { launch: async () => ({ origin: '${origin}' }) } };`);
}

const REPO_ROOT = process.cwd();

describe('launchChromium', () => {
  it('ignores a playwright installed in the destination folder', async () => {
    const destination = await mkdtemp(join(tmpdir(), 'feega-destination-'));
    const runtime = await mkdtemp(join(tmpdir(), 'feega-runtime-'));
    await fakePlaywright(destination, 'destination', { '.': './index.js' });
    await fakePlaywright(runtime, 'runtime', { '.': './index.js' });

    process.chdir(destination);

    const browser = await launchChromium(() => undefined, runtime);

    expect(browser).toEqual({ origin: 'runtime' });
  });
});

describe('playwrightCli', () => {
  it('finds the cli of the installed playwright', async () => {
    expect(existsSync(await playwrightCli(REPO_ROOT))).toBe(true);
  });
});
