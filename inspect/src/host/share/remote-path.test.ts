import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Platform, sharePathAllowed } from './remote-path';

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

  describe.each([Platform.Windows, Platform.Unix])('on %s comparison', (platform) => {
    const served = (name: string, root: string) => `/@fs/${root.replace(/\\/g, '/')}/${name}`;
    const rootDir = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-share-path-')));

    it.each(['.ENV', '.Env.Local', 'CERT.PEM', '.GIT/config'])('refuses %s', (name) => {
      const root = rootDir();
      mkdirSync(join(root, '.git'));

      expect(sharePathAllowed(served(name, root), root, platform)).toBe(false);
    });

    it('refuses a sibling folder sharing the root prefix', () => {
      const root = rootDir();
      const sibling = `${root}-other`;
      mkdirSync(sibling);
      writeFileSync(join(sibling, 'page.html'), '');

      expect(sharePathAllowed(served('page.html', sibling), root, platform)).toBe(false);
    });
  });

  describe('case of the root in the request', () => {
    const shouted = () => {
      const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-share-path-')));
      writeFileSync(join(root, 'package.json'), '{}\n');

      return { root, request: `/@fs/${root.toUpperCase()}/package.json` };
    };

    it('is ignored on Windows comparison', () => {
      const { root, request } = shouted();

      expect(sharePathAllowed(request, root, Platform.Windows)).toBe(true);
    });

    it('is enforced on Unix comparison', () => {
      const { root, request } = shouted();

      expect(sharePathAllowed(request, root, Platform.Unix)).toBe(false);
    });
  });
});
