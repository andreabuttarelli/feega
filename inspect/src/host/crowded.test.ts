import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { chosenApp } from './app-root';
import { isCrowded } from './crowded';
import { factsOf } from './dev-server';
import { diskTree } from './disk-tree';
import { scanProject } from './project-scan';

afterEach(() => void vi.unstubAllEnvs());

it('never looks below a home folder, a personal folder or the disk root', async () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  vi.stubEnv('HOME', home);
  vi.stubEnv('USERPROFILE', home);
  mkdirSync(join(home, 'Documents/app'), { recursive: true });
  writeFileSync(join(home, 'Documents/app/package.json'), JSON.stringify({ scripts: { dev: 'vite' } }));
  writeFileSync(join(home, 'Documents/app/page.html'), '');

  for (const dir of [home, join(home, 'Documents')]) {
    expect(await chosenApp(dir, dir, diskTree)).toBeNull();
    expect((await factsOf(dir)).files).toEqual([]);
    expect((await scanProject(dir)).sources).toEqual([]);
  }

  expect(isCrowded('/')).toBe(true);
  expect(isCrowded(join(home, 'Documents/app'))).toBe(false);
  expect(await chosenApp(join(home, 'Documents/app'), join(home, 'Documents/app'), diskTree)).toBe(join(home, 'Documents/app'));
});
