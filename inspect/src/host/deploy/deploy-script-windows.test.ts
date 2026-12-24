import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DeployTarget } from '../../messages';
import { DEPLOY_FILE, runDeploy } from './deploy-script';

const EXECUTABLE = 0o755;
const made: string[] = [];
const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const saved = { PATH: process.env.PATH, ProgramFiles: process.env.ProgramFiles };

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-win-'));
  made.push(dir);

  return dir;
};

function project() {
  const root = folder();
  mkdirSync(join(root, '.feega'));
  writeFileSync(join(root, DEPLOY_FILE[DeployTarget.Production]), 'echo https://example.test/live\n');

  return root;
}

function fakeSh(dir: string, marker: string) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'sh.exe');
  writeFileSync(file, `#!/bin/sh\necho ${marker}\nexec /bin/sh "$@"\n`);
  chmodSync(file, EXECUTABLE);
}

const onWindows = () => Object.defineProperty(process, 'platform', { value: 'win32' });

beforeEach(() => {
  delete process.env.ProgramFiles;
});

afterEach(() => {
  Object.defineProperty(process, 'platform', platform);
  process.env.PATH = saved.PATH;
  saved.ProgramFiles === undefined ? delete process.env.ProgramFiles : (process.env.ProgramFiles = saved.ProgramFiles);
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('runDeploy on Windows', () => {
  it('runs the script with the sh.exe found on the PATH', async () => {
    const bin = join(folder(), 'bin');
    fakeSh(bin, 'from-path');
    process.env.PATH = [bin, '/bin', '/usr/bin'].join(delimiter);
    onWindows();

    const out = await runDeploy(project(), DeployTarget.Production);

    expect(out).toMatchObject({ ok: true, url: 'https://example.test/live' });
    expect(out.log).toContain('from-path');
  });

  it('finds the sh.exe of Git for Windows when the PATH has none', async () => {
    const files = folder();
    fakeSh(join(files, 'Git', 'usr', 'bin'), 'from-git');
    process.env.ProgramFiles = files;
    process.env.PATH = folder();
    onWindows();

    const out = await runDeploy(project(), DeployTarget.Production);

    expect(out.ok).toBe(true);
    expect(out.log).toContain('from-git');
  });

  it('says why when no shell can be started', async () => {
    process.env.PATH = folder();
    onWindows();

    const out = await runDeploy(project(), DeployTarget.Production);

    expect(out.ok).toBe(false);
    expect(out.url).toBeNull();
    expect(out.log.join(' ')).toMatch(/ENOENT/);
  });
});

describe('runDeploy off Windows', () => {
  it('keeps using sh, whatever sh.exe sits on the PATH', async () => {
    const bin = join(folder(), 'bin');
    fakeSh(bin, 'from-path');
    process.env.PATH = [bin, '/bin', '/usr/bin'].join(delimiter);

    const out = await runDeploy(project(), DeployTarget.Production);

    expect(out.ok).toBe(true);
    expect(out.log).not.toContain('from-path');
  });
});
