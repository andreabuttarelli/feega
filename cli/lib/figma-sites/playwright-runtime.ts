import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright';
import { runCommand } from './node-ports';

type Playwright = { chromium: { launch: () => Promise<Browser> } };

type Located = { playwright: Playwright };

const PLAYWRIGHT_VERSION = '1.60.0';
const RUNTIME_DIR = join(homedir(), '.feega', 'import-runtime');
const MISSING_BROWSER = /Executable doesn't exist/;

async function locate(dir: string): Promise<Located | null> {
  try {
    const require = createRequire(join(dir, 'package.json'));
    const loaded = await import(pathToFileURL(require.resolve('playwright')).href);

    return { playwright: loaded.chromium ? loaded : loaded.default };
  } catch {
    return null;
  }
}

async function install(runtimeDir: string, say: (line: string) => void): Promise<void> {
  say('installing Playwright into ~/.feega/import-runtime (first time only)');
  await mkdir(runtimeDir, { recursive: true });
  await writeFile(join(runtimeDir, 'package.json'), '{ "private": true }\n');
  await runCommand('npm', ['install', '--no-audit', '--no-fund', '--no-progress', `playwright@${PLAYWRIGHT_VERSION}`], runtimeDir, () => undefined);
}

async function located(runtimeDir: string, say: (line: string) => void): Promise<Located> {
  const found = await locate(runtimeDir);
  if (found) {
    return found;
  }

  await install(runtimeDir, say);
  const fresh = await locate(runtimeDir);
  if (!fresh) {
    throw new Error('Playwright could not be installed in ~/.feega/import-runtime');
  }

  return fresh;
}

export async function playwrightCli(runtimeDir: string): Promise<string> {
  const packageDir = join(runtimeDir, 'node_modules', 'playwright');
  const manifest = JSON.parse(await readFile(join(packageDir, 'package.json'), 'utf8'));

  return join(packageDir, manifest.bin.playwright);
}

export async function launchChromium(say: (line: string) => void, runtimeDir: string = RUNTIME_DIR): Promise<Browser> {
  const { playwright } = await located(runtimeDir, say);
  try {
    return await playwright.chromium.launch();
  } catch (error) {
    if (!MISSING_BROWSER.test(String(error))) {
      throw error;
    }
  }

  say('downloading Chromium (first time only)');
  await runCommand(process.execPath, [await playwrightCli(runtimeDir), 'install', 'chromium'], runtimeDir, () => undefined);

  return playwright.chromium.launch();
}
