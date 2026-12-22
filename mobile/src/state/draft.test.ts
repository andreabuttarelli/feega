import { describe, expect, it } from 'vitest';
import { MAX_DRAFTS, draftOf, parseDrafts, withDraft } from './draft';

describe('drafts', () => {
  it('keeps one draft for each chat', () => {
    const drafts = withDraft(withDraft({}, 'a', 'hello'), 'b', 'world');

    expect(draftOf(drafts, 'a')).toBe('hello');
    expect(draftOf(drafts, 'b')).toBe('world');
    expect(draftOf(drafts, 'c')).toBe('');
  });

  it('forgets a draft that is emptied', () => {
    expect(withDraft({ a: 'x' }, 'a', '  ')).toEqual({});
  });

  it('keeps the newest drafts when there are too many', () => {
    const many = Array.from({ length: MAX_DRAFTS + 5 }, (_, n) => `c${n}`).reduce((drafts, chat) => withDraft(drafts, chat, 'x'), {});

    expect(Object.keys(many)).toHaveLength(MAX_DRAFTS);
    expect(draftOf(many, 'c0')).toBe('');
    expect(draftOf(many, `c${MAX_DRAFTS + 4}`)).toBe('x');
  });

  it('reads saved text, and survives garbage', () => {
    expect(parseDrafts('{"a":"x","b":4}')).toEqual({ a: 'x' });
    expect(parseDrafts('nonsense')).toEqual({});
    expect(parseDrafts(null)).toEqual({});
  });
});
