import { describe, expect, it } from 'vitest';
import { linkRef, proseRefs, codeRef } from './file-ref';

describe('file link targets', () => {
  it('reads an absolute file url with a line range', () => {
    expect(linkRef('file:///Users/a/app/src/routes/+page.svelte#L155-L178')).toEqual({ path: '/Users/a/app/src/routes/+page.svelte', line: 155, endLine: 178 });
  });

  it('reads a Windows drive file url', () => {
    expect(linkRef('file:///D:/tmp/app/src/a.ts')).toEqual({ path: 'D:/tmp/app/src/a.ts' });
  });

  it.each([
    ['file:///D:/tmp/app/src/a.ts#L3', { path: 'D:/tmp/app/src/a.ts', line: 3 }],
    ['file:///d%3A/tmp/app/a.ts', { path: 'd:/tmp/app/a.ts' }],
    ['file:///C:\\Users\\a\\x.ts', { path: 'C:\\Users\\a\\x.ts' }],
    ['file://localhost/D:/tmp/a.ts', { path: 'D:/tmp/a.ts' }]
  ])('reads %s', (target, ref) => {
    expect(linkRef(target)).toEqual(ref);
  });

  it('keeps reading a unix path whose folder name has a colon', () => {
    expect(linkRef('file:///Users/a/x:y/b.ts')).toEqual({ path: '/Users/a/x:y/b.ts' });
  });

  it('reads a relative path with a line', () => {
    expect(linkRef('src/lib/x.ts:42')).toEqual({ path: 'src/lib/x.ts', line: 42 });
  });

  it('reads a single line anchor', () => {
    expect(linkRef('./src/x.ts#L7')).toEqual({ path: 'src/x.ts', line: 7 });
  });

  it('decodes percent escapes in a file url', () => {
    expect(linkRef('file:///a/my%20app/x.ts')?.path).toBe('/a/my app/x.ts');
  });

  it('refuses parent segments', () => {
    expect(linkRef('../secrets/x.ts')).toBeNull();
    expect(linkRef('file:///a/app/../x.ts')).toBeNull();
  });

  it('leaves web and other schemes alone', () => {
    expect(linkRef('https://feega.app/a/b.ts')).toBeNull();
    expect(linkRef('mailto:a@b.co')).toBeNull();
    expect(linkRef('javascript:alert(1)')).toBeNull();
  });

  it('refuses a target that is not path shaped', () => {
    expect(linkRef('#top')).toBeNull();
    expect(linkRef('docs')).toBeNull();
  });
});

describe('inline code', () => {
  it('reads a path with a line', () => {
    expect(codeRef('src/lib/x.ts:42')).toEqual({ path: 'src/lib/x.ts', line: 42 });
  });

  it('reads a bare file name with a known extension', () => {
    expect(codeRef('package.json')).toEqual({ path: 'package.json' });
  });

  it('ignores commands and identifiers', () => {
    expect(codeRef('npm i')).toBeNull();
    expect(codeRef('console.log')).toBeNull();
    expect(codeRef('a/b')).toBeNull();
  });
});

describe('paths in prose', () => {
  const paths = (text: string) => proseRefs(text).map((found) => found.ref.path);

  it('finds a path with a slash and a source extension', () => {
    expect(paths('edit src/lib/components/ThemeToggle.svelte now')).toEqual(['src/lib/components/ThemeToggle.svelte']);
  });

  it('keeps the line', () => {
    expect(proseRefs('see src/a.ts:12 here')[0].ref).toEqual({ path: 'src/a.ts', line: 12 });
  });

  it('drops trailing punctuation', () => {
    expect(paths('in src/a.ts.')).toEqual(['src/a.ts']);
    expect(paths('(src/a.ts), then src/b.tsx!')).toEqual(['src/a.ts', 'src/b.tsx']);
  });

  it('takes sveltekit route names', () => {
    expect(paths('open src/routes/[slug]/+page.svelte')).toEqual(['src/routes/[slug]/+page.svelte']);
  });

  it('never matches inside a url', () => {
    expect(paths('see https://example.com/src/a.ts and http://x.io/a/b.ts')).toEqual([]);
  });

  it('ignores a word without a slash', () => {
    expect(paths('open a.ts or README.md')).toEqual([]);
  });

  it('ignores an unknown extension', () => {
    expect(paths('see docs/a.xyz')).toEqual([]);
  });

  it('does not cut an extension that is a prefix of a longer one', () => {
    expect(paths('src/a.tsx')).toEqual(['src/a.tsx']);
    expect(paths('src/a.tsxy')).toEqual([]);
  });
});
