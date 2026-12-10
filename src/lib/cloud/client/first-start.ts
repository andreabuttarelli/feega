import { tailOf } from './dev-exit';

type Start = {
  exit: Promise<number>;
  logText: () => string;
  windowMs: number;
  pollMs: number;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

const STARTUP_FAILURES = [/failed to load config from \S+/i];

export function startupFailureIn(log: string): string | null {
  for (const pattern of STARTUP_FAILURES) {
    const found = pattern.exec(log)?.[0];
    if (found) {
      return found;
    }
  }

  return null;
}

const EXITED = Symbol('exited');

export async function firstStart({ exit, logText, windowMs, pollMs, now, sleep }: Start): Promise<void> {
  const exited = exit.then((code) => ({ [EXITED]: code }));
  const until = now() + windowMs;

  while (now() < until) {
    const outcome = await Promise.race([exited, sleep(pollMs)]);
    if (outcome && EXITED in outcome) {
      throw new Error(`Feega exited with code ${outcome[EXITED]} right after starting\n${tailOf(logText())}`);
    }

    const failure = startupFailureIn(logText());
    if (failure) {
      throw new Error(failure);
    }
  }
}

const DEV_SERVER_STARTED = /feega: (started the dev server|attached to a dev server)/;

export async function devServerUp({ exit, logText, windowMs, pollMs, now, sleep }: Start): Promise<void> {
  const exited = exit.then((code) => ({ [EXITED]: code }));
  const until = now() + windowMs;

  while (now() < until) {
    if (DEV_SERVER_STARTED.test(logText())) {
      return;
    }

    const outcome = await Promise.race([exited, sleep(pollMs)]);
    if (outcome && EXITED in outcome) {
      throw new Error(`Feega exited with code ${outcome[EXITED]} before the dev server started\n${tailOf(logText())}`);
    }
  }

  throw new Error(`The dev server did not start\n${tailOf(logText())}`);
}
