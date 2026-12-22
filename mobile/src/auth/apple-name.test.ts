import { describe, expect, it } from 'vitest';
import { fullNameOf } from './apple-name';

describe('fullNameOf', () => {
  it('joins the parts Apple sent on the first sign-in', () => {
    expect(fullNameOf({ givenName: 'Ada', familyName: 'Lovelace' })).toBe('Ada Lovelace');
  });

  it('is null on later sign-ins, when Apple sends no name', () => {
    expect(fullNameOf(null)).toBeNull();
    expect(fullNameOf({ givenName: null, familyName: null })).toBeNull();
  });
});
