import { constants } from 'node:os';
import { newer } from '../../inspect/src/host/whats-new';
import { INFO_FLAGS } from './args';
import { HostMode, hostModeOf } from './vm';

export const RELAUNCHED_ENV = 'FEEGA_RELAUNCHED';
export const NO_UPDATE_ENV = 'FEEGA_NO_UPDATE';
export const LATEST_TIMEOUT_MS = 1500;

const PACKAGE = 'feega';
const PINNED_SPEC = new RegExp(`(^|[\\s,])${PACKAGE}@\\d`);
const INSTALLED_PATH = /[\\/]node_modules[\\/]/;
const SIGNAL_EXIT_BASE = 128;

export enum Skip {
  Relaunched = 'relaunched',
  OptOut = 'opt-out',
  Ci = 'ci',
  Pinned = 'pinned',
  Sandbox = 'sandbox',
  Checkout = 'checkout',
  Info = 'info',
  UpToDate = 'up-to-date',
  NoLatest = 'no-latest'
}

export enum Action {
  Run = 'run',
  Relaunch = 'relaunch'
}

export type Context = { current: string; env: NodeJS.ProcessEnv; argv: string[]; script: string };

export type Decision = { action: Action.Run; reason: Skip } | { action: Action.Relaunch; latest: string };

export type Command = { command: string; args: string[]; shell: boolean };

export type Exit = { code: number | null; signal: NodeJS.Signals | null } | 'unstartable';

export type Deps = {
  context: Context;
  fetchLatest: () => Promise<string | null>;
  spawn: (command: Command, env: NodeJS.ProcessEnv) => Promise<Exit>;
  readyFile: string;
  isReady: () => boolean;
  say: (line: string) => void;
};

const SKIPS: [Skip, (context: Context) => boolean][] = [
  [Skip.Relaunched, ({ env }) => Boolean(env[RELAUNCHED_ENV])],
  [Skip.OptOut, ({ env }) => Boolean(env[NO_UPDATE_ENV])],
  [Skip.Ci, ({ env }) => Boolean(env.CI)],
  [Skip.Pinned, ({ env }) => PINNED_SPEC.test(env.npm_config_package ?? '')],
  [Skip.Sandbox, ({ env }) => hostModeOf(env).mode === HostMode.Sandbox],
  [Skip.Checkout, ({ script }) => !INSTALLED_PATH.test(script)],
  [Skip.Info, ({ argv }) => argv.some((arg) => INFO_FLAGS.includes(arg))]
];

export const skipOf = (context: Context): Skip | null => SKIPS.find(([, applies]) => applies(context))?.[0] ?? null;

export function decide(context: Context, latest: string | null): Decision {
  const skip = skipOf(context);
  if (skip) {
    return { action: Action.Run, reason: skip };
  }
  if (!latest) {
    return { action: Action.Run, reason: Skip.NoLatest };
  }

  return newer(latest, context.current) ? { action: Action.Relaunch, latest } : { action: Action.Run, reason: Skip.UpToDate };
}

export function relaunchCommand(latest: string, argv: string[], platform: NodeJS.Platform): Command {
  const windows = platform === 'win32';
  const forwarded = windows ? argv.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)) : argv;

  return { command: windows ? 'npx.cmd' : 'npx', args: ['-y', `${PACKAGE}@${latest}`, ...forwarded], shell: windows };
}

const exitCodeOf = (exit: Exclude<Exit, 'unstartable'>): number =>
  exit.code ?? SIGNAL_EXIT_BASE + (exit.signal ? (constants.signals[exit.signal] ?? 0) : 0);

async function latestOrNull(fetchLatest: Deps['fetchLatest']): Promise<string | null> {
  try {
    return await fetchLatest();
  } catch {
    return null;
  }
}

export async function launchLatest(deps: Deps): Promise<number | null> {
  const { context } = deps;
  if (skipOf(context)) {
    return null;
  }

  const decision = decide(context, await latestOrNull(deps.fetchLatest));
  if (decision.action === Action.Run) {
    return null;
  }

  deps.say(`feega: updated to ${decision.latest}`);
  const exit = await deps.spawn(relaunchCommand(decision.latest, context.argv, process.platform), { ...context.env, [RELAUNCHED_ENV]: deps.readyFile });
  if (exit !== 'unstartable' && (deps.isReady() || exit.signal)) {
    return exitCodeOf(exit);
  }

  deps.say(`feega: could not start ${decision.latest}, running ${context.current}`);
  return null;
}
