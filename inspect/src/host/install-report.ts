import { installHint } from '@feega/dev-run/manager-bin';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const TAIL_LINES = 8;
const NOISE = /^(npm warn|warn\b|npm notice|npm error A complete log)/i;
const ANSI = /\u001b\[[0-9;]*m/g;

export function elapsedOf(ms: number): string {
  const seconds = Math.floor(ms / MS_PER_SECOND);
  if (seconds < SECONDS_PER_MINUTE) {
    return `${seconds}s`;
  }

  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}m ${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}s`;
}

export function installingLine(manager: string, elapsedMs?: number): string {
  const line = `Installing dependencies with ${manager} (first run only)…`;

  return elapsedMs === undefined ? line : `${line} ${elapsedOf(elapsedMs)}`;
}

const MANAGERS = ['pnpm', 'yarn', 'bun'];
const NPX = 'npx';

export function managerOfArgv(argv: string[]): string {
  if (argv[0] !== NPX) {
    return argv[0];
  }

  return argv.map((arg) => arg.replace(/@.*$/, '').split('/').at(-1) ?? '').find((name) => MANAGERS.includes(name)) ?? argv[0];
}

const quoted = (dir: string) => (/\s/.test(dir) ? JSON.stringify(dir) : dir);

const byHand = (argv: string[], dir: string) => `Run it yourself: ${dir ? `cd ${quoted(dir)} && ` : ''}${argv.join(' ')}`;

export function failureReport(output: string, argv: string[], dir: string): string {
  const lines = output
    .replace(ANSI, '')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() && !NOISE.test(line.trim()))
    .slice(-TAIL_LINES);

  return `${lines.join('\n')}\n${byHand(argv, dir)}`.trim();
}

export const skippedReport = (argv: string[], dir: string): string => `Dependencies are not installed and installing is turned off (FEEGA_NO_INSTALL or feegaInspect.autoInstall). ${byHand(argv, dir)}`;

const ABSENT_CAUSES: Record<string, string> = {
  npx: 'cannot run because npx was not found',
  npm: 'is not installed'
};

const DEFAULT_CAUSE = 'is not installed and neither corepack nor npx was found';

export function missingReport(argv: string[], why: string, absent: string): string {
  const reason = why ? ` (chosen because ${why})` : '';

  return `${managerOfArgv(argv)} ${ABSENT_CAUSES[absent] ?? DEFAULT_CAUSE}${reason}. Install ${installHint(absent)}, then run the install again.`;
}
