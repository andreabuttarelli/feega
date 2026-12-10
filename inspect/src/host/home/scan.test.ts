import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeScanFs, scanProjects } from './scan';
import { SCAN } from './scan-table';

let home = '';

const MANIFEST = JSON.stringify({ scripts: { dev: 'vite' }, devDependencies: { vite: '^5' } });
const project = (...parts: string[]) => {
  const dir = join(home, ...parts);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), MANIFEST);

  return dir;
};
const touched = (dir: string, secondsAgo: number) => {
  const at = new Date(Date.now() - secondsAgo * 1000);
  utimesSync(dir, at, at);
};
const scan = (rules = SCAN, now = () => Date.now()) => scanProjects(home, nodeScanFs, now, rules);
const dirsOf = async (rules = SCAN) => (await scan(rules)).map((found) => found.dir);

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'feega-scan-'));
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('the home scan', () => {
  it('finds projects in the common dev folders', async () => {
    const a = project('code', 'app-a');
    const b = project('Projects', 'app-b');

    expect((await dirsOf()).sort()).toEqual([a, b].sort());
  });

  it('names the framework of each project', async () => {
    project('code', 'app-a');

    expect((await scan())[0].framework).toBe('vite');
  });

  it('goes three levels down and no further', async () => {
    const deep = project('code', 'one', 'two', 'three');
    project('code', 'x', 'y', 'z', 'w');

    expect(await dirsOf()).toEqual([deep]);
  });

  it('skips node_modules, .git, Library and hidden folders', async () => {
    const kept = project('code', 'kept');
    project('code', 'node_modules', 'dep');
    project('code', '.git', 'hooks');
    project('code', '.hidden', 'app');
    project('Documents', 'Library', 'app');

    expect(await dirsOf()).toEqual([kept]);
  });

  it('does not look inside a project it found', async () => {
    const outer = project('code', 'outer');
    project('code', 'outer', 'examples', 'inner');

    expect(await dirsOf()).toEqual([outer]);
  });

  it('ignores folders that do not run as a web app', async () => {
    mkdirSync(join(home, 'code', 'lib'), { recursive: true });
    writeFileSync(join(home, 'code', 'lib', 'package.json'), JSON.stringify({ name: 'lib' }));

    expect(await dirsOf()).toEqual([]);
  });

  it('lists each project once when scanned folders overlap', async () => {
    project('Documents', 'GitHub', 'app');

    expect(await dirsOf()).toHaveLength(1);
  });

  it('puts the most recently touched first', async () => {
    const old = project('code', 'old');
    const fresh = project('code', 'fresh');
    touched(old, 86_400);
    touched(fresh, 60);

    expect(await dirsOf()).toEqual([fresh, old]);
  });

  it('stops at the result cap', async () => {
    for (let i = 0; i < 8; i++) {
      project('code', `app-${i}`);
    }

    expect(await dirsOf({ ...SCAN, maxResults: 3 })).toHaveLength(3);
  });

  it('stops when the time budget is spent', async () => {
    for (let i = 0; i < 8; i++) {
      project('code', `app-${i}`);
    }
    let tick = 0;
    const clock = () => (tick += SCAN.budgetMs);

    expect(await scan(SCAN, clock)).toEqual([]);
  });

  it('survives folders that are not there', async () => {
    expect(await scan()).toEqual([]);
  });
});
