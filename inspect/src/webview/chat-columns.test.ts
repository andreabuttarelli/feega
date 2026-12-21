import { describe, expect, it } from 'vitest';
import { MAX_COLUMNS, closeColumn, openColumn } from './chat-columns';

describe('chat columns', () => {
  it('opens a column for an agent', () => {
    expect(openColumn([], 'ui-polisher')).toEqual({ slugs: ['ui-polisher'], focus: 'ui-polisher' });
  });

  it('focuses the column that is already open instead of duplicating it', () => {
    expect(openColumn(['ui-polisher', 'copy-editor'], 'ui-polisher')).toEqual({ slugs: ['ui-polisher', 'copy-editor'], focus: 'ui-polisher' });
  });

  it('keeps at most the cap, dropping the oldest', () => {
    const next = openColumn(['a', 'b', 'c'], 'd');

    expect(MAX_COLUMNS).toBe(3);
    expect(next.slugs).toEqual(['b', 'c', 'd']);
  });

  it('closes one column', () => {
    expect(closeColumn(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('drops the oldest columns that no longer fit', () => {
    expect(openColumn(['a', 'b'], 'c', 2).slugs).toEqual(['b', 'c']);
  });
});
