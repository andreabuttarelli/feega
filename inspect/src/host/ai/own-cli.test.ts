import { chmodSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { badKey, findOwnCli, usableOwn } from './own-cli';

const SPEC = { binary: 'claude', env: 'CLAUDE_CODE_EXECUTABLE', minimum: '2.1.327', bundled: '2.1.354' };

const folderWith = (script: string): { dir: string; real: string } => {
  const dir = mkdtempSync(join(tmpdir(), 'own-cli-'));
  mkdirSync(join(dir, 'versions'));
  const real = join(dir, 'versions', '1');
  writeFileSync(real, `#!/bin/sh\n${script}\n`);
  chmodSync(real, 0o755);
  symlinkSync(real, join(dir, 'claude'));

  return { dir, real };
};

describe('finding the user\'s own CLI', () => {
  it('resolves the real path and reads the version it prints', () => {
    const { dir, real } = folderWith('echo "2.1.354 (Claude Code)"');

    expect(findOwnCli(SPEC, [dir])?.version).toBe('2.1.354');
    expect(findOwnCli(SPEC, [dir])?.path.endsWith(real.replace(/^.*\/(?=versions)/, ''))).toBe(true);
  });

  it('finds nothing when the binary is missing, broken, or prints no version', () => {
    expect(findOwnCli(SPEC, [mkdtempSync(join(tmpdir(), 'own-cli-'))])).toBeNull();
    expect(findOwnCli(SPEC, [folderWith('exit 1').dir])).toBeNull();
    expect(findOwnCli(SPEC, [folderWith('echo hello').dir])).toBeNull();
  });
});

describe('when the own CLI is usable', () => {
  const cli = { path: '/bin/claude', version: '2.1.354' };

  it('wins a tie with the private copy', () => {
    expect(usableOwn({ ...cli, version: SPEC.bundled }, SPEC, [])).not.toBeNull();
  });

  it('loses to a newer private copy, even when it passes the minimum', () => {
    expect(usableOwn({ ...cli, version: '2.1.352' }, SPEC, [])).toBeNull();
  });

  it('accepts one at or above the minimum', () => {
    expect(usableOwn(cli, SPEC, [])).toEqual(cli);
  });

  it('refuses one below the minimum, a missing one, and one known to be bad', () => {
    expect(usableOwn({ ...cli, version: '2.1.100' }, SPEC, [])).toBeNull();
    expect(usableOwn(null, SPEC, [])).toBeNull();
    expect(usableOwn(cli, SPEC, [badKey(cli)])).toBeNull();
  });
});
