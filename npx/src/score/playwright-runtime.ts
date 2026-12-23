import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright';

type Playwright = { chromium: { launch: () => Promise<Browser> } };

type Located = { playwright: Playwright };

const PLAYWRIGHT_VERSION = '1.60.0';
const RUNTIME_DIR = join(homedir(), '.feega', 'import-runtime');
const TAIL_LINES = 3;
const NO_TRACKING = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', ELECTRON_RUN_AS_NODE: '1' };
const MISSING_BROWSER = /Executable doesn't exist/;

function runCommand(command: string, args: string[], cwd: string, onLine: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...NO_TRACKING } });
    const tail: string[] = [];
    const take = (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split('\n').map((text) => text.trim()).filter(Boolean)) {
        tail.push(line);
        onLine(line);
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} failed: ${tail.slice(-TAIL_LINES).join(' | ')}`))));
  });
}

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

async function playwrightCli(runtimeDir: string): Promise<string> {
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
