import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright';
import { runCommand } from './node-ports';

type Playwright = { chromium: { launch: () => Promise<Browser> } };

type Located = { playwright: Playwright; from: string };

const RUNTIME_DIR = join(homedir(), '.feega', 'import-runtime');
const MISSING_BROWSER = /Executable doesn't exist/;

async function locate(dir: string): Promise<Located | null> {
  try {
    const require = createRequire(join(dir, 'package.json'));
    const loaded = await import(pathToFileURL(require.resolve('playwright')).href);

    return { playwright: loaded.chromium ? loaded : loaded.default, from: dir };
  } catch {
    return null;
  }
}

async function install(say: (line: string) => void): Promise<void> {
  say('installing Playwright into ~/.feega/import-runtime (first time only)');
  await mkdir(RUNTIME_DIR, { recursive: true });
  await writeFile(join(RUNTIME_DIR, 'package.json'), '{ "private": true }\n');
  await runCommand('npm', ['install', '--no-audit', '--no-fund', '--no-progress', 'playwright'], RUNTIME_DIR, () => undefined);
}

async function located(cwd: string, say: (line: string) => void): Promise<Located> {
  const found = (await locate(cwd)) ?? (await locate(RUNTIME_DIR));
  if (found) {
    return found;
  }

  await install(say);
  const fresh = await locate(RUNTIME_DIR);
  if (!fresh) {
    throw new Error('Playwright could not be installed. Run: npm i -D playwright && npx playwright install chromium');
  }

  return fresh;
}

export async function launchChromium(cwd: string, say: (line: string) => void): Promise<Browser> {
  const { playwright, from } = await located(cwd, say);
  try {
    return await playwright.chromium.launch();
  } catch (error) {
    if (!MISSING_BROWSER.test(String(error))) {
      throw error;
    }
  }

  say('downloading Chromium (first time only)');
  await runCommand(process.execPath, [createRequire(join(from, 'package.json')).resolve('playwright/cli'), 'install', 'chromium'], from, () => undefined);

  return playwright.chromium.launch();
}
