import { describe, expect, it } from 'vitest';
import { DELTA_MAX_BYTES, DELTA_MAX_FILES, DeltaRefusal, deltaOf, type Delta, type DeltaSource, type TreeEntry } from './delta';

const file = (path: string, sha: string, mode = '100644'): TreeEntry => ({ path, mode, type: 'blob', sha });

function github(trees: Record<string, TreeEntry[]>, blobs: Record<string, string>, truncated: string[] = []): DeltaSource & { asked: string[] } {
  const asked: string[] = [];

  return {
    asked,
    tree: async (sha) => (trees[sha] ? { entries: trees[sha], truncated: truncated.includes(sha) } : null),
    blob: async (sha) => {
      asked.push(sha);

      return sha in blobs ? Buffer.from(blobs[sha]) : null;
    }
  };
}

describe('what changed between two commits, without the archives', () => {
  it('reads only the files that differ, and says what the old ones were', async () => {
    const source = github(
      { old: [file('a.txt', 'a1'), file('same.txt', 's'), file('gone.txt', 'g1'), file('dir', 'd', '040000')], next: [file('a.txt', 'a2'), file('same.txt', 's'), file('new.txt', 'n1'), file('run.sh', 'r1', '100755')] },
      { a2: 'two', n1: 'new', r1: '#!/bin/sh' }
    );

    const delta = (await deltaOf(source, 'old', 'next')) as Delta;

    expect(delta.before).toEqual({ 'a.txt': 'a1', 'gone.txt': 'g1' });
    expect(delta.files.map((one) => [one.path, one.exec, Buffer.from(one.content, 'base64').toString()])).toEqual([
      ['a.txt', false, 'two'],
      ['new.txt', false, 'new'],
      ['run.sh', true, '#!/bin/sh']
    ]);
    expect(source.asked.sort()).toEqual(['a2', 'n1', 'r1']);
  });

  it('ignores links and submodules, which the archive path would not carry as files', async () => {
    const delta = await deltaOf(github({ old: [], next: [file('link', 'l', '120000'), file('mod', 'm', '160000')] }, {}), 'old', 'next');

    expect(delta).toEqual({ before: {}, files: [] });
  });

  it('hands back to the full archive for a tree GitHub cut short', async () => {
    const source = github({ old: [], next: [] }, {}, ['next']);

    expect(await deltaOf(source, 'old', 'next')).toBe(DeltaRefusal.TooLarge);
  });

  it('hands back to the full archive for more files than a quick update should carry', async () => {
    const many = Array.from({ length: DELTA_MAX_FILES + 1 }, (_, at) => file(`f${at}`, `s${at}`));
    const source = github({ old: [], next: many }, Object.fromEntries(many.map((entry) => [entry.sha, 'x'])));

    expect(await deltaOf(source, 'old', 'next')).toBe(DeltaRefusal.TooLarge);
  });

  it('hands back to the full archive when the files add up to too much', async () => {
    const source = github({ old: [], next: [file('big', 'b')] }, { b: 'x'.repeat(DELTA_MAX_BYTES + 1) });

    expect(await deltaOf(source, 'old', 'next')).toBe(DeltaRefusal.TooLarge);
  });

  it('says unavailable when GitHub does not know a commit or a file', async () => {
    expect(await deltaOf(github({ next: [] }, {}), 'old', 'next')).toBe(DeltaRefusal.Unavailable);
    expect(await deltaOf(github({ old: [], next: [file('a', 'a1')] }, {}), 'old', 'next')).toBe(DeltaRefusal.Unavailable);
  });
});
