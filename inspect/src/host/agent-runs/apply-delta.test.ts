import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyDelta } from './apply-delta';

const made: string[] = [];

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-delta-'));
  made.push(dir);

  return dir;
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('writing an approved run into a project', () => {
  it('adds, changes and deletes files where the run changed them', async () => {
    const project = folder();
    writeFileSync(join(project, 'old.txt'), 'old');
    writeFileSync(join(project, 'page.txt'), 'before');

    const out = await applyDelta(project, [
      { path: 'new/deep.txt', before: null, after: Buffer.from('added') },
      { path: 'page.txt', before: Buffer.from('before'), after: Buffer.from('after') },
      { path: 'old.txt', before: Buffer.from('old'), after: null }
    ]);

    expect(out).toEqual({ ok: true });
    expect(readFileSync(join(project, 'new/deep.txt'), 'utf8')).toBe('added');
    expect(readFileSync(join(project, 'page.txt'), 'utf8')).toBe('after');
    expect(existsSync(join(project, 'old.txt'))).toBe(false);
  });

  it('says why it could not write', async () => {
    const project = folder();
    writeFileSync(join(project, 'file'), 'x');

    const out = await applyDelta(project, [{ path: 'file/inside.txt', before: null, after: Buffer.from('y') }]);

    expect(out.ok).toBe(false);
  });
});
