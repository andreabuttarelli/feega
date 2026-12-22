import type { Sandbox } from '@feega/plugin-api/host';
import { LOCKDOWN_SOURCE } from '@feega/plugin-api/lockdown';
import { NoticeLevel, type WorkerNotice } from '@feega/plugin-api/protocol';

export type WorkerLike = { postMessage: (message: unknown) => void; terminate: () => void; onmessage: ((event: { data: unknown }) => void) | null; onerror?: ((event: { message?: string }) => void) | null };

export type WorkerRuntime = { createWorker: (url: string) => WorkerLike; createBlobUrl: (parts: string[]) => string; revoke: (url: string) => void };

export type Timers = { every: (run: () => void, ms: number) => () => void; now: () => number };

export type Health = { notice: (plugin: string, level: NoticeLevel, text: string) => void; timers?: Timers };

const PING_MS = 1000;
const STALL_MS = 5000;
const MAX_ERRORS = 10;

export const browserRuntime: WorkerRuntime = {
  createWorker: (url) => new Worker(url) as unknown as WorkerLike,
  createBlobUrl: (parts) => URL.createObjectURL(new Blob(parts, { type: 'text/javascript' })),
  revoke: (url) => URL.revokeObjectURL(url)
};

const browserTimers: Timers = {
  every: (run, ms) => {
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  },
  now: () => Date.now()
};

const isNotice = (data: unknown): data is WorkerNotice => ['log', 'error', 'pong'].includes((data as { type?: string } | null)?.type ?? '');

export const workerSandbox =
  (builtIn: Record<string, () => WorkerLike>, runtime: WorkerRuntime = browserRuntime, health?: Health): Sandbox =>
  (id, code) => {
    const factory = builtIn[id];
    const url = factory ? null : runtime.createBlobUrl([LOCKDOWN_SOURCE, '\n', code]);
    const worker = factory ? factory() : runtime.createWorker(url!);
    const timers = health?.timers ?? browserTimers;
    let handle: (message: never) => void = () => undefined;
    let lastPong = timers.now();
    let errors = 0;
    let stopWatching: () => void = () => undefined;

    const close = () => {
      stopWatching();
      worker.terminate();
      url && runtime.revoke(url);
    };

    const stop = (reason: string) => {
      close();
      health?.notice(id, NoticeLevel.Stopped, reason);
    };

    const heard = (notice: WorkerNotice) => {
      if (notice.type === 'pong') {
        lastPong = timers.now();
        return;
      }
      if (notice.type === 'log') {
        health?.notice(id, notice.level, notice.text);
        return;
      }
      health?.notice(id, NoticeLevel.Error, notice.text);
      errors += 1;
      errors >= MAX_ERRORS && stop(`it threw ${MAX_ERRORS} errors and was stopped`);
    };

    worker.onmessage = (event) => (isNotice(event.data) ? heard(event.data) : handle(event.data as never));
    worker.onerror = (event) => heard({ type: 'error', text: event.message ?? 'the plugin failed to start' });

    if (health && !factory) {
      stopWatching = timers.every(() => {
        if (timers.now() - lastPong > STALL_MS) {
          stop(`it did not answer for ${STALL_MS / 1000} s and was stopped`);
          return;
        }
        worker.postMessage({ type: 'ping' });
      }, PING_MS);
    }

    return {
      post: (message) => worker.postMessage(JSON.parse(JSON.stringify(message))),
      listen: (next) => (handle = next as never),
      close
    };
  };
