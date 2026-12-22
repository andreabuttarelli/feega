import { describe, expect, it } from 'vitest';
import { LinkKind, chipOf, fileOf } from './links';

describe('chipOf', () => {
  it('reads a feega board link', () => {
    expect(chipOf('Roadmap', 'feega:board/abc')).toEqual({ kind: LinkKind.Board, label: 'Roadmap', id: 'abc', item: null });
  });

  it('reads an element link with its item', () => {
    expect(chipOf('Hero', 'feega:element/abc/n1')).toEqual({ kind: LinkKind.Element, label: 'Hero', id: 'abc', item: 'n1' });
  });

  it('reads tables and views', () => {
    expect(chipOf('Leads', 'feega:table/t1')?.kind).toBe(LinkKind.Table);
    expect(chipOf('Funnel', 'feega:view/v1')?.kind).toBe(LinkKind.View);
  });

  it('leaves web links alone and rejects unknown feega kinds', () => {
    expect(chipOf('x', 'https://a.dev')).toBeNull();
    expect(chipOf('x', 'feega:other/1')).toBeNull();
  });
});

describe('fileOf', () => {
  it('reads a path with a line range', () => {
    expect(fileOf('src/a/b.ts:12-20')).toEqual({ path: 'src/a/b.ts', line: 12, endLine: 20 });
    expect(fileOf('src/a/b.ts')).toEqual({ path: 'src/a/b.ts', line: null, endLine: null });
  });

  it('does not take commands or identifiers for files', () => {
    expect(fileOf('npm run dev')).toBeNull();
    expect(fileOf('useState')).toBeNull();
  });
});
