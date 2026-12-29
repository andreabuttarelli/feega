import { StartCause } from './start-cause';

export enum Retry {
  Timed = 'timed',
  OnEdit = 'on-edit',
  Halted = 'halted',
  Never = 'never'
}

export enum Tell {
  Now = 'now',
  AfterRetries = 'after-retries',
  Never = 'never'
}

type Rule = { retry: Retry; tell: Tell };

const PASSING: Rule = { retry: Retry.Timed, tell: Tell.AfterRetries };
const BROKEN: Rule = { retry: Retry.OnEdit, tell: Tell.Now };

const RULES: Record<StartCause, Rule> = {
  [StartCause.NoPackage]: { retry: Retry.OnEdit, tell: Tell.Never },
  [StartCause.NoScript]: BROKEN,
  [StartCause.ChooseApp]: BROKEN,
  [StartCause.MissingPackages]: BROKEN,
  [StartCause.Syntax]: BROKEN,
  [StartCause.NeedsEnv]: BROKEN,
  [StartCause.BuildFailed]: BROKEN,
  [StartCause.NotWeb]: BROKEN,
  [StartCause.InstallSkipped]: { retry: Retry.Never, tell: Tell.Now },
  [StartCause.InstallCancelled]: { retry: Retry.Never, tell: Tell.Never },
  [StartCause.AttachDeclined]: { retry: Retry.Never, tell: Tell.Never },
  [StartCause.InstallFailed]: PASSING,
  [StartCause.MissingDeps]: PASSING,
  [StartCause.MissingModule]: PASSING,
  [StartCause.PortInUse]: PASSING,
  [StartCause.Exited]: PASSING,
  [StartCause.ChildExited]: PASSING,
  [StartCause.Timeout]: PASSING,
  [StartCause.Unreachable]: PASSING,
  [StartCause.PageNotLoaded]: PASSING,
  [StartCause.NoBridge]: PASSING
};

const WAITS_MS = [5_000, 10_000, 20_000, 30_000];
const QUIET_TRIES = 2;
const EDIT_SETTLE_MS = 1000;
const STABLE_MS = 60_000;

const REVIVED_BY_EDIT: ReadonlySet<Retry> = new Set([Retry.Timed, Retry.OnEdit]);
const REVIVED_BY_OPENING: ReadonlySet<Retry> = new Set([Retry.Timed, Retry.OnEdit, Retry.Halted]);

export function revival(run: () => unknown) {
  let waiting: Retry | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tries = 0;
  let firedAt = 0;

  const clear = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const fireIn = (ms: number) => {
    clear();
    timer = setTimeout(() => {
      timer = undefined;
      firedAt = Date.now();
      run();
    }, ms);
  };

  const backOff = () => {
    if (firedAt && Date.now() - firedAt > STABLE_MS) {
      tries = 0;
      firedAt = 0;
    }
    if (timer !== undefined) {
      return;
    }
    fireIn(WAITS_MS[Math.min(tries, WAITS_MS.length - 1)]);
    tries++;
  };

  const starting = () => {
    clear();
    waiting = null;
  };

  return {
    starting,
    failed(cause: StartCause = StartCause.Exited): boolean {
      const { retry, tell } = RULES[cause];
      waiting = retry;
      if (retry === Retry.Timed) {
        backOff();
      }

      return tell === Tell.Now || (tell === Tell.AfterRetries && tries > QUIET_TRIES);
    },
    halted(): void {
      starting();
      waiting = Retry.Halted;
    },
    reset(): void {
      starting();
      tries = 0;
    },
    edited(): void {
      if (waiting && REVIVED_BY_EDIT.has(waiting)) {
        fireIn(EDIT_SETTLE_MS);
      }
    },
    opened(): void {
      if (waiting && REVIVED_BY_OPENING.has(waiting)) {
        fireIn(0);
      }
    },
    failing: (): boolean => waiting !== null && waiting !== Retry.Halted
  };
}
