import { describe, expect, it } from 'vitest';
import { Revision, normalWords, revisionOf } from './revision';

const sentOf = (before: string, all: string) => ({ before: normalWords(before), all: normalWords(all) });

describe('a turn the engine rewrites after it was sent', () => {
  it('ignores punctuation and case', () => {
    expect(revisionOf(sentOf('', 'make the button bigger'), 'Make the button bigger.')).toEqual({ kind: Revision.Unchanged });
  });

  it('ignores words added after the turn', () => {
    expect(revisionOf(sentOf('', 'make it bigger'), 'make it bigger and bolder')).toEqual({ kind: Revision.Unchanged });
  });

  it('gives the corrected turn when its last word was completed', () => {
    expect(revisionOf(sentOf('', 'round the ango'), 'Round the angoli.')).toEqual({ kind: Revision.Corrected, turn: 'Round the angoli.' });
  });

  it('gives the corrected turn when the word count changed', () => {
    expect(revisionOf(sentOf('', 'adheada a footer and a sidebar'), 'Add a header, a footer, and a sidebar.')).toEqual({ kind: Revision.Corrected, turn: 'Add a header, a footer, and a sidebar.' });
  });

  it('gives only the corrected words of this turn, not the earlier ones', () => {
    expect(revisionOf(sentOf('first thing', 'first thing second tin'), 'First thing. Second thing.')).toEqual({ kind: Revision.Corrected, turn: 'Second thing.' });
  });

  it('leaves a rewrite of an earlier turn alone', () => {
    expect(revisionOf(sentOf('first thing', 'first thing second thing'), 'A first thing. Second thing.')).toEqual({ kind: Revision.Earlier });
  });

  it('keeps the apostrophe inside a word', () => {
    expect(normalWords("Metti un'immagine, a destra.")).toEqual(['metti', "un'immagine", 'a', 'destra']);
  });
});
