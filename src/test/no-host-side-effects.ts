import childProcess from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll } from 'vitest';

const FORBIDDEN: Record<string, string> = {
  security: 'a test must not read the Keychain',
  caffeinate: 'a test must not keep the computer awake'
};

const HOME_PREFIX = 'feega-test-home-';
const TMP_PREFIX = 'ft-';
const OWNED_PREFIXES = [HOME_PREFIX, TMP_PREFIX];
const COMMAND_ARG = 0;
const PATCHED = ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'exec', 'execSync'] as const;

const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;
const systemTmp = tmpdir();

for (const name of readdirSync(systemTmp)) {
  if (!OWNED_PREFIXES.some((prefix) => name.startsWith(prefix))) {
    continue;
  }
  const path = join(systemTmp, name);
  try {
    if (Date.now() - statSync(path).mtimeMs > ORPHAN_AGE_MS) {
      rmSync(path, { recursive: true, force: true });
    }
  } catch {
    continue;
  }
}

const home = mkdtempSync(join(systemTmp, HOME_PREFIX));
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.FEEGA_HOME = join(home, '.feega');
const testTmp = mkdtempSync(join(systemTmp, TMP_PREFIX));
process.env.TMPDIR = testTmp;

afterAll(() => {
  process.env.TMPDIR = systemTmp;
  rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  rmSync(testTmp, { recursive: true, force: true, maxRetries: 3 });
});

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
