import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sharePathAllowed } from './remote-path';

describe('sharePathAllowed', () => {
  it('allows a project file served through /@fs', () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-share-path-')));
    writeFileSync(join(root, 'package.json'), '{}\n');

    expect(sharePathAllowed(`/@fs/${root.replace(/\\/g, '/')}/package.json`, root)).toBe(true);
  });

  it('allows a Windows /@fs path whose drive letter case differs', () => {
    if (process.platform !== 'win32') {
      return;
    }

    const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-share-path-')));
    writeFileSync(join(root, 'package.json'), '{}\n');
    const mixed = root.replace(/^([A-Za-z]):/, (_, drive: string) => `${drive === drive.toUpperCase() ? drive.toLowerCase() : drive.toUpperCase()}:`).toLowerCase();

    expect(sharePathAllowed(`/@fs/${mixed.replace(/\\/g, '/')}/package.json`, root)).toBe(true);
  });
});
