import { describe, expect, it } from 'vitest';
import { draftOfHash, withDraft } from './hand-draft';

describe('a message handed to the engine page', () => {
  it('rides in the address fragment, which no server sees', () => {
    const url = withDraft('/app/cloud', 'make my page faster');

    expect(url.startsWith('/app/cloud#')).toBe(true);
    expect(draftOfHash(url.slice(url.indexOf('#')))).toBe('make my page faster');
  });

  it('keeps every character, not only the safe ones', () => {
    const text = 'a&b=c #1 \u00e8 "q"';

    expect(draftOfHash(withDraft('/x', text).replace('/x', ''))).toBe(text);
  });

  it('adds nothing when there is no message', () => {
    expect(withDraft('/app/cloud', undefined)).toBe('/app/cloud');
    expect(withDraft('/app/cloud', '')).toBe('/app/cloud');
  });

  it('keeps a fragment the address already has', () => {
    const url = withDraft('/s/abc#k=1', 'hi');

    expect(url.startsWith('/s/abc#k=1&')).toBe(true);
    expect(draftOfHash(url.slice(url.indexOf('#')))).toBe('hi');
  });

  it('reads nothing from a page opened without one', () => {
    expect(draftOfHash('')).toBeNull();
    expect(draftOfHash('#k=1')).toBeNull();
  });
});
