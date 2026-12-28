import { describe, expect, it } from 'vitest';
import { looksFor, readLooks } from './read-looks';

describe('looks when storage fails', () => {
  it('reads nothing instead of throwing when the device refuses', async () => {
    expect(await readLooks(() => Promise.reject(new Error('A required entitlement isn\'t present.')))).toBeNull();
  });

  it('reads nothing from text that is not looks', async () => {
    expect(await readLooks(() => Promise.resolve('{oops'))).toEqual({});
  });

  it('computes a face for every project before anything is read', () => {
    const looks = looksFor(null, ['blog', 'landing']);

    expect(Object.keys(looks).sort()).toEqual(['blog', 'landing']);
  });

  it('keeps a stored face over a computed one', () => {
    const stored = looksFor(null, ['blog']);

    expect(looksFor(stored, ['blog', 'api']).blog).toEqual(stored.blog);
  });
});
