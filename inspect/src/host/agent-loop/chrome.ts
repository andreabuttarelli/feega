import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { installedBrowser } from '../render-page';
import { FRAMES, type Device } from './frames';

export type ChromePage = {
  open: (url: string) => Promise<void>;
  evaluate: <T = unknown>(expression: string) => Promise<T>;
  screenshot: () => Promise<string>;
  close: () => Promise<void>;
};

export type Chrome = { page: (device: Device, width?: number) => Promise<ChromePage>; close: () => Promise<void> };

type Pending = { resolve: (value: any) => void; reject: (error: Error) => void };

type Message = { id?: number; method?: string; params?: any; result?: any; error?: { message: string }; sessionId?: string };

const MAC_CACHE = join(homedir(), 'Library', 'Caches', 'ms-playwright');
const SEPARATOR = '\0';
const PIPE_FDS = 5;
const LOAD_TIMEOUT_MS = 20_000;
const SETTLE_TIMEOUT_MS = 6000;
const CALL_TIMEOUT_MS = 30_000;
const MAX_SHOT_HEIGHT = 3000;
const IDLE_EVENT = 'networkIdle';
const LAUNCH_FLAGS = ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--remote-debugging-pipe', 'about:blank'];

export const chromeBinary = async (): Promise<string | null> => (await installedBrowser()) ?? (existsSync(MAC_CACHE) ? installedBrowser({ PLAYWRIGHT_BROWSERS_PATH: MAC_CACHE }) : null);

export async function launchChrome(binary: string): Promise<Chrome> {
  const child: ChildProcess = spawn(binary, LAUNCH_FLAGS, { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  if (child.stdio.length !== PIPE_FDS || !child.stdio[3] || !child.stdio[4]) {
    throw new Error('Chrome did not open its debugging pipe.');
  }
  const input = child.stdio[3] as NodeJS.WritableStream;
  const output = child.stdio[4] as NodeJS.ReadableStream;
  const pending = new Map<number, Pending>();
  const listeners = new Set<(message: Message) => void>();
  let nextId = 0;
  let buffered = '';

  output.on('data', (chunk) => {
    buffered += String(chunk);
    const parts = buffered.split(SEPARATOR);
    buffered = parts.pop() ?? '';
    for (const part of parts) {
      const message: Message = JSON.parse(part);
      const waiting = message.id === undefined ? undefined : pending.get(message.id);
      if (waiting) {
        pending.delete(message.id as number);
        message.error ? waiting.reject(new Error(message.error.message)) : waiting.resolve(message.result);
      }
      listeners.forEach((listen) => listen(message));
    }
  });
  child.on('exit', () => pending.forEach((p) => p.reject(new Error('Chrome closed.'))));

  function call(method: string, params: object = {}, sessionId?: string): Promise<any> {
    const id = ++nextId;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => (pending.delete(id), reject(new Error(`Chrome did not answer ${method}.`))), CALL_TIMEOUT_MS);
      pending.set(id, { resolve: (value) => (clearTimeout(timer), resolve(value)), reject: (error) => (clearTimeout(timer), reject(error)) });
      input.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + SEPARATOR);
    });
  }

  function waitFor(sessionId: string, accept: (message: Message) => boolean, ms: number): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (found: boolean) => (clearTimeout(timer), listeners.delete(listen), resolve(found));
      const listen = (message: Message) => message.sessionId === sessionId && accept(message) && done(true);
      const timer = setTimeout(() => done(false), ms);
      listeners.add(listen);
    });
  }

  async function page(device: Device, width?: number): Promise<ChromePage> {
    const frame = { ...FRAMES[device], ...(width === undefined ? {} : { width }) };
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const send = (method: string, params?: object) => call(method, params, sessionId);

    await call('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => undefined);
    await send('Page.enable');
    await send('Page.setLifecycleEventsEnabled', { enabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: frame.width, height: frame.height, deviceScaleFactor: 1, mobile: false });

    return {
      open: async (url) => {
        const idle = waitFor(sessionId, (m) => m.method === 'Page.lifecycleEvent' && m.params?.name === IDLE_EVENT, LOAD_TIMEOUT_MS);
        const { errorText } = await send('Page.navigate', { url });
        if (errorText) {
          throw new Error(`Chrome could not open ${url}: ${errorText}`);
        }
        await idle;
        await waitFor(sessionId, () => false, SETTLE_TIMEOUT_MS / 6);
      },
      evaluate: async <T>(expression: string): Promise<T> => {
        const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (out.exceptionDetails) {
          throw new Error(out.exceptionDetails.exception?.description?.split('\n')[0] ?? out.exceptionDetails.text);
        }

        return out.result.value as T;
      },
      screenshot: async () => {
        const { cssContentSize } = await send('Page.getLayoutMetrics');
        const height = Math.min(Math.ceil(cssContentSize.height), MAX_SHOT_HEIGHT);
        const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: frame.width, height, scale: 1 } });

        return data as string;
      },
      close: async () => void (await call('Target.closeTarget', { targetId }).catch(() => undefined))
    };
  }

  return {
    page,
    close: async () => {
      const gone = new Promise<void>((resolve) => child.once('exit', () => resolve()));
      child.kill();
      await gone;
    }
  };
}
