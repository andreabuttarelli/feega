import type { Refused, Running } from './dev-server';
import { StartCause } from './start-cause';

const FIRST_RETRY_MS = 2000;
const LAST_RETRY_MS = 30_000;
const SERVER_ERROR = 500;
const NOT_FOUND = 404;

export type ArrivalDeps = {
  start: () => Promise<Running | Refused>;
  statusOf: (url: string) => Promise<number | null>;
  arrived: (app: Running) => Promise<void>;
  making: () => void;
};

export const answersPage = (status: number | null): boolean => status !== null && status < SERVER_ERROR && status !== NOT_FOUND;

const NO_ANSWER = 'the new app does not answer with a page yet.';
const NOT_INSTALLED = 'the packages of the app are not installed yet.';

const whyOf = ({ cause, refused }: Refused) => (cause === StartCause.InstallSkipped ? NOT_INSTALLED : refused);

export function appArrival({ start, statusOf, arrived, making }: ArrivalDeps) {
  let candidate: Running | null = null;
  let looking: Promise<string | null> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryMs = FIRST_RETRY_MS;
  let over = false;

  const later = () => {
    timer && clearTimeout(timer);
    timer = over ? null : setTimeout(() => void look(), retryMs);
    timer?.unref?.();
    retryMs = Math.min(retryMs * 2, LAST_RETRY_MS);
  };

  async function pass(): Promise<string | null> {
    if (!candidate) {
      const found = await start().catch((error: Error): Refused => ({ refused: error.message }));
      if ('refused' in found) {
        found.cause === StartCause.NoPackage || making();
        later();

        return whyOf(found);
      }
      candidate = found;
      found.exited(() => void (candidate === found && (candidate = null)));
    }
    const app = candidate;
    const status = await statusOf(app.upstream);
    if (over) {
      app.stop();

      return null;
    }
    if (candidate !== app || !answersPage(status)) {
      making();
      later();

      return NO_ANSWER;
    }
    over = true;
    await arrived(app);

    return null;
  }

  async function look(): Promise<string | null> {
    if (over) {
      return null;
    }
    looking ??= pass().finally(() => (looking = null));

    return looking;
  }

  async function again(): Promise<string | null> {
    await looking;
    if (!over) {
      candidate?.stop();
      candidate = null;
    }

    return look();
  }

  return {
    again,
    heard: () => {
      retryMs = FIRST_RETRY_MS;
      void (looking ?? Promise.resolve()).then(look);
    },
    stop: () => {
      over = true;
      timer && clearTimeout(timer);
      candidate?.stop();
      candidate = null;
    }
  };
}
