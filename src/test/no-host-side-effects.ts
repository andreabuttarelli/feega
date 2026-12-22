import childProcess from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

const FORBIDDEN: Record<string, string> = {
  security: 'a test must not read the Keychain',
  caffeinate: 'a test must not keep the computer awake'
};

const HOME_PREFIX = 'feega-test-home-';
const COMMAND_ARG = 0;
const PATCHED = ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'exec', 'execSync'] as const;

const home = mkdtempSync(join(tmpdir(), HOME_PREFIX));
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.FEEGA_HOME = join(home, '.feega');

const forbiddenIn = (command: string): string | undefined => {
  const [first = ''] = command.trim().split(/\s+/);

  return FORBIDDEN[basename(first)];
};

for (const name of PATCHED) {
  const real = childProcess[name] as (...args: unknown[]) => unknown;
  const guarded = (...args: unknown[]) => {
    const reason = forbiddenIn(String(args[COMMAND_ARG]));
    if (reason) {
      throw new Error(reason);
    }

    return real.apply(childProcess, args);
  };
  const promisified = (real as unknown as Record<symbol, (...args: unknown[]) => unknown>)[promisify.custom];
  if (promisified) {
    (guarded as unknown as Record<symbol, unknown>)[promisify.custom] = (...args: unknown[]) => {
      const reason = forbiddenIn(String(args[COMMAND_ARG]));

      return reason ? Promise.reject(new Error(reason)) : promisified.apply(childProcess, args);
    };
  }
  (childProcess as unknown as Record<string, unknown>)[name] = guarded;
}

syncBuiltinESMExports();
