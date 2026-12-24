import { describe, expect, it } from 'vitest';
import { MAX_BASE64_CHARS, MAX_FILES, Problem, isSafePath, parseSnapshot } from './wire';

const BASE = 'a'.repeat(40);
const file = (path: string) => ({ path, mode: '100644', base64: 'aGk=' });
const body = (files: unknown[]) => ({ project: 'p1', place: 'laptop-1', base: BASE, files });

describe('reading a snapshot a computer sent', () => {
  it('accepts edits and deletions', () => {
    expect(parseSnapshot(body([file('a.txt'), { path: 'b.txt', deleted: true }]))).toEqual(body([file('a.txt'), { path: 'b.txt', deleted: true }]));
  });

  it('refuses what is not a snapshot', () => {
    expect(parseSnapshot(null)).toBe(Problem.Shape);
    expect(parseSnapshot({ ...body([]), base: 'main' })).toBe(Problem.Shape);
    expect(parseSnapshot({ ...body([]), project: '' })).toBe(Problem.Shape);
    expect(parseSnapshot(body([{ path: 'a.txt', mode: '120000', base64: 'aGk=' }]))).toBe(Problem.Shape);
    expect(parseSnapshot(body(['a.txt']))).toBe(Problem.Shape);
  });

  it('refuses paths that leave the project or belong to the machine', () => {
    for (const path of ['../x', 'a/../../x', '/etc/passwd', '.git/config', 'a/.git/hooks/pre-commit', 'node_modules/x/index.js', '.feega/chats/c.jsonl', 'a\\b']) {
      expect(isSafePath(path)).toBe(false);
      expect(parseSnapshot(body([file(path)]))).toBe(Problem.Path);
    }

    expect(isSafePath('.feega/boards/home/board.json')).toBe(true);
    expect(isSafePath('società/il mio file.txt')).toBe(true);
  });

  it('refuses too many files and too many bytes', () => {
    expect(parseSnapshot(body(Array.from({ length: MAX_FILES + 1 }, (_, i) => file(`f${i}`))))).toBe(Problem.TooMany);
    expect(parseSnapshot(body([{ path: 'big.bin', mode: '100644', base64: 'A'.repeat(MAX_BASE64_CHARS + 1) }]))).toBe(Problem.TooBig);
  });
});
