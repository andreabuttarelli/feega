import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { removeStaleTemps } from './stale-temps';

const HOUR_MS = 3_600_000;
const made: string[] = [];

function project() {
  const root = mkdtempSync(join(tmpdir(), 'feega-stale-'));
  made.push(root);
  mkdirSync(join(root, 'src/deep'), { recursive: true });
  mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });

  return root;
}

function leave(root: string, file: string, ageMs: number) {
  writeFileSync(join(root, file), 'cut');
  const at = new Date(Date.now() - ageMs);
  utimesSync(join(root, file), at, at);
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('removeStaleTemps', () => {
  it('removes a temporary file of a killed write once it is older than an hour', async () => {
    const root = project();
    leave(root, 'src/.a.css.1.2.feega-tmp', 2 * HOUR_MS);
    leave(root, 'src/deep/.b.css.1.3.feega-tmp', 2 * HOUR_MS);

    await removeStaleTemps(root);

    expect(existsSync(join(root, 'src/.a.css.1.2.feega-tmp'))).toBe(false);
    expect(existsSync(join(root, 'src/deep/.b.css.1.3.feega-tmp'))).toBe(false);
  });

  it('keeps a recent one, since a write may be running, and every other file', async () => {
    const root = project();
    leave(root, 'src/.a.css.1.2.feega-tmp', HOUR_MS / 2);
    leave(root, 'src/a.css', 5 * HOUR_MS);
    leave(root, 'node_modules/pkg/.x.feega-tmp', 5 * HOUR_MS);

    await removeStaleTemps(root);

    expect(existsSync(join(root, 'src/.a.css.1.2.feega-tmp'))).toBe(true);
    expect(existsSync(join(root, 'src/a.css'))).toBe(true);
    expect(existsSync(join(root, 'node_modules/pkg/.x.feega-tmp'))).toBe(true);
  });
});
