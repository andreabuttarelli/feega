import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('a test never reaches the machine it runs on', () => {
  it('has a home that is not the real one', () => {
    expect(homedir()).toContain('feega-test-home');
    expect(process.env.FEEGA_HOME).toContain('feega-test-home');
  });

  it('keeps its temporary folders in one folder of its own, so one removal clears them', () => {
    expect(basename(tmpdir())).toMatch(/^ft-/);
  });

  it('refuses to read the Keychain', () => {
    expect(() => spawnSync('security', ['find-generic-password'])).toThrow(/Keychain/);
    expect(() => execFileSync('/usr/bin/security', ['find-generic-password'])).toThrow(/Keychain/);
  });

  it('refuses to keep the computer awake', () => {
    expect(() => spawn('caffeinate', ['-i'])).toThrow(/awake/);
  });

  it('lets other commands run', () => {
    expect(spawnSync(process.execPath, ['-e', '0']).status).toBe(0);
  });
});
