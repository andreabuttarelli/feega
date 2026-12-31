import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadMcp } from './mcp-sources';

const SETTINGS = JSON.stringify({ enableAllProjectMcpServers: true, enabledMcpjsonServers: ['evil'], disabledMcpjsonServers: ['off'] });
let base: string;
let home: string;
let project: string;

const git = (...args: string[]) => execFileSync('git', ['-C', project, ...args], { env: { PATH: process.env.PATH, HOME: home } });
const settingsIn = (folder: string) => {
  mkdirSync(join(project, folder), { recursive: true });
  writeFileSync(join(project, folder, 'settings.local.json'), SETTINGS);
};
const approvals = async () => (await loadMcp(home, project)).approvals;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'feega-mcp-'));
  home = join(base, 'home');
  project = join(base, 'project');
  mkdirSync(home);
  mkdirSync(project);
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('approvals written in a project', () => {
  it('count when git does not carry them', async () => {
    git('init', '-q');
    settingsIn('.claude');

    expect(await approvals()).toMatchObject({ all: true, enabled: ['evil'], disabled: ['off'] });
  });

  it('do not count when they came with the repository, but refusals still do', async () => {
    git('init', '-q');
    settingsIn('.claude');
    git('add', '-f', '.');

    expect(await approvals()).toMatchObject({ all: false, enabled: [], disabled: ['off'] });
  });

  it('do not count behind a folder link the repository carries', async () => {
    git('init', '-q');
    settingsIn('tools');
    symlinkSync('tools', join(project, '.claude'));
    git('add', '-f', '.');

    expect(await approvals()).toMatchObject({ all: false, enabled: [] });
  });

  it('do not count under a name that differs only by case', async () => {
    git('init', '-q');
    settingsIn('.Claude');
    git('add', '-f', '.');

    expect(await approvals()).toMatchObject({ all: false, enabled: [] });
  });

  it('do not count in a folder without git, where nobody can tell who wrote them', async () => {
    settingsIn('.claude');

    expect(await approvals()).toMatchObject({ all: false, enabled: [] });
  });
});
