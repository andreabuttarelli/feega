import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access, readFile, readdir, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Viewport } from '../../../packages/share-protocol/src/ask';
import type { Rendered } from './share/host-answers';

type Frame = { width: number; height: number; agent?: string };

type Ran = { code: number; err: string };

export type RenderDeps = {
  appUrl: () => string | null;
  browser: () => Promise<string | null>;
  run: (command: string, args: string[]) => Promise<Ran>;
  read: (file: string) => Promise<Buffer>;
  scratch: () => string;
};

const MOBILE_AGENT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const SETTLE_MS = 6000;
const KILL_AFTER_MS = 40_000;
const SEARCH_DEPTH = 3;
const BROWSER_ENV = 'FEEGA_CHROMIUM';
const BROWSERS_PATH_ENV = 'PLAYWRIGHT_BROWSERS_PATH';
const BROWSER_CACHES: readonly string[] = [join('.cache', 'ms-playwright'), join('Library', 'Caches', 'ms-playwright')];
const BROWSER_BINARIES: readonly string[] = ['chrome-headless-shell', 'headless_shell'];
export const NO_BROWSER = 'Tell the person only: "I could not check how it looks." Do not mention browsers, paths or settings.';
const NO_SERVER = 'Your app is not running.';
const WRONG_ROUTE = 'The route must be a path of the app, like /about.';
const LAST_LINE = /[^\n]+(?=\n*$)/;

const FRAMES: Record<Viewport, Frame> = {
  [Viewport.Desktop]: { width: 1280, height: 800 },
  [Viewport.Mobile]: { width: 390, height: 844, agent: MOBILE_AGENT }
};

export async function browserIn(root: string, list: (dir: string) => Promise<string[]>, depth = SEARCH_DEPTH): Promise<string | null> {
  const names = await list(root);
  const direct = names.find((name) => BROWSER_BINARIES.includes(name));
  if (direct) {
    return join(root, direct);
  }
  if (depth === 0) {
    return null;
  }

  for (const name of names) {
    const found = await browserIn(join(root, name), list, depth - 1);
    if (found) {
      return found;
    }
  }

  return null;
}

const listed = (dir: string): Promise<string[]> => readdir(dir).catch(() => []);

const MAC_BROWSERS: readonly string[] = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'];
const LINUX_BROWSERS: readonly string[] = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'];
const WINDOWS_BROWSERS: readonly string[] = [join('Google', 'Chrome', 'Application', 'chrome.exe'), join('Microsoft', 'Edge', 'Application', 'msedge.exe')];
const WINDOWS_ROOTS: readonly string[] = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'];

function systemBrowsers(env: NodeJS.ProcessEnv, home: string): string[] {
  if (process.platform === 'darwin') {
    return ['/Applications', join(home, 'Applications')].flatMap((apps) => MAC_BROWSERS.map((name) => join(apps, `${name}.app`, 'Contents', 'MacOS', name)));
  }
  if (process.platform === 'win32') {
    return WINDOWS_ROOTS.flatMap((root) => (env[root] ? WINDOWS_BROWSERS.map((path) => join(env[root]!, path)) : []));
  }

  return LINUX_BROWSERS.map((name) => join('/usr/bin', name));
}

const present = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

export async function installedBrowser(env: NodeJS.ProcessEnv = process.env, home = homedir(), system: readonly string[] = systemBrowsers(env, home)): Promise<string | null> {
  if (env[BROWSER_ENV]) {
    return env[BROWSER_ENV] as string;
  }

  if (env[BROWSERS_PATH_ENV]) {
    return browserIn(env[BROWSERS_PATH_ENV], listed);
  }

  const found = await Promise.all(BROWSER_CACHES.map((cache) => browserIn(join(home, cache), listed)));

  const cached = found.find((binary) => binary !== null);
  if (cached) {
    return cached;
  }

  for (const binary of system) {
    if (await present(binary)) {
      return binary;
    }
  }

  return null;
}

export function runBrowser(command: string, args: string[]): Promise<Ran> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), KILL_AFTER_MS);

    child.stderr.on('data', (chunk) => (err += String(chunk)));
    child.on('error', (failure) => (clearTimeout(timer), resolve({ code: 1, err: failure.message })));
    child.on('close', (code) => (clearTimeout(timer), resolve({ code: code ?? 1, err })));
  });
}

const profileOf = (file: string): string => `${file}.profile`;

const flagsOf = (frame: Frame, file: string): string[] => [
  '--headless',
  '--use-mock-keychain',
  '--no-first-run',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  `--window-size=${frame.width},${frame.height}`,
  `--virtual-time-budget=${SETTLE_MS}`,
  `--screenshot=${file}`,
  `--user-data-dir=${profileOf(file)}`,
  ...(frame.agent ? [`--user-agent=${frame.agent}`] : [])
];

function urlOf(base: string, route: string): string | null {
  const url = new URL(route, base);

  return url.origin === new URL(base).origin ? url.href : null;
}

export const realRender = (appUrl: () => string | null): RenderDeps => ({
  appUrl,
  browser: () => installedBrowser(),
  run: runBrowser,
  read: readFile,
  scratch: () => join(tmpdir(), `feega-shot-${randomUUID()}.png`)
});

export function pageRenderer({ appUrl, browser, run, read, scratch }: RenderDeps) {
  return async (route: string, viewport: Viewport): Promise<Rendered> => {
    const base = appUrl();
    if (!base) {
      return { error: NO_SERVER };
    }
    const url = urlOf(base, route);
    if (!url) {
      return { error: WRONG_ROUTE };
    }
    const binary = await browser();
    if (!binary) {
      return { error: NO_BROWSER };
    }

    const file = scratch();
    const ran = await run(binary, [...flagsOf(FRAMES[viewport], file), url]);
    const png = ran.code === 0 ? await read(file).catch(() => null) : null;
    await Promise.all([file, profileOf(file)].map((path) => rm(path, { recursive: true, force: true }).catch(() => undefined)));

    return png ? { png: png.toString('base64') } : { error: `The browser could not render ${route}: ${LAST_LINE.exec(ran.err.trim())?.[0] ?? `exit ${ran.code}`}.` };
  };
}
