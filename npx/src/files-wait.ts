import { existsSync } from 'node:fs';
import { AccountState, ServerState, ToHost, ToView, type ViewMessage } from '../../inspect/src/messages';
import type { HomeAi } from '../../inspect/src/host/ai/home-ai';

export const FILES_MARK_ENV = 'FEEGA_FILES_MARK';
export const GETTING_FILES = 'getting your files';
export const FILES_NEVER_ARRIVED = 'Your project files did not arrive. Try opening the project again.';

const DEFAULT_POLL_MS = 200;
const DEFAULT_TIMEOUT_MS = 5 * 60_000;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export enum WaitEnd {
  Ready = 'ready',
  Timeout = 'timeout'
}

export type WaitOpts = {
  pollMs?: number;
  timeoutMs?: number;
  exists?: (path: string) => boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export async function waitFiles(mark: string, opts: WaitOpts = {}): Promise<WaitEnd> {
  const pollMs = opts.pollMs ?? DEFAULT_POLL_MS;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const exists = opts.exists ?? existsSync;
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? pause;
  const deadline = now() + timeoutMs;

  while (now() < deadline) {
    if (exists(mark)) {
      return WaitEnd.Ready;
    }

    await sleep(pollMs);
  }

  return exists(mark) ? WaitEnd.Ready : WaitEnd.Timeout;
}

export function withStage(inner: HomeAi, post: (message: ViewMessage) => unknown): HomeAi {
  let stopped = false;

  return {
    handles: (message) => inner.handles(message),
    hear: async (message) => {
      if (!stopped && message.kind === ToHost.AiList) {
        void post({ kind: ToView.Account, state: AccountState.SignedIn });
        void post({ kind: ToView.Server, state: ServerState.Detecting, reason: GETTING_FILES });
      }
      await inner.hear(message);
    },
    stop: async () => {
      stopped = true;
      await inner.stop();
    }
  };
}
