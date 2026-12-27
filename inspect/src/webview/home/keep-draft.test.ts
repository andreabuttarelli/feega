import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepDraft } from './keep-draft';
import { draftOf, EMPTY_WORK, withDraft, workOf } from './work-memory';

const opened = () => {
  const store = { typed: '', draft: null as string | null };
  const sent: string[] = [];
  const kept = keepDraft({ store: () => store, send: (text) => void sent.push(text) });
  const type = (text: string) => {
    store.typed = text;
    kept.changed();
  };
  const settle = () => vi.advanceTimersByTime(1000);

  return { store, sent, kept, type, settle };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('an unsent message', () => {
  it('is kept while the person types, and forgotten once sent', () => {
    const { sent, kept, type, settle } = opened();
    kept.heard('');

    type('make the');
    type('make the title bigger');
    settle();
    type('');
    settle();

    expect(sent).toEqual(['make the title bigger', '']);
  });

  it('comes back in the composer, and is not wiped while the composer is closed', () => {
    const { store, sent, kept, settle } = opened();

    kept.changed();
    settle();
    kept.heard('make the title bigger');
    kept.changed();
    settle();

    expect(store.draft).toBe('make the title bigger');
    expect(sent).toEqual([]);
  });

  it('never replaces what is already typed, nor comes back a second time', () => {
    const { store, kept, type } = opened();
    type('new words');
    kept.heard('old words');
    type('');
    kept.heard('old words');

    expect(store.draft).toBeNull();
  });

  it('is kept at once when the page goes away', () => {
    const { sent, kept, type } = opened();
    kept.heard('');
    type('last words');
    kept.flush();

    expect(sent).toEqual(['last words']);
  });

  it('lives in the record the desktop app reads, beside the rest of the work', () => {
    const work = { ...EMPTY_WORK, chat: 'c1', wide: true };

    expect(workOf(withDraft(work, 'hello'))).toEqual({ ...work, draft: 'hello' });
    expect(draftOf(workOf(withDraft(undefined, 'hello')), 'c1')).toBe('hello');
  });
});
