import { describe, expect, it } from 'vitest';
import { within } from './patience';

describe('within', () => {
  it('gives the fallback when the store never answers', async () => {
    expect(await within(new Promise<string>(() => undefined), 10, 'nothing')).toBe('nothing');
  });

  it('gives the answer when the store is quick', async () => {
    expect(await within(Promise.resolve('three'), 10, 'nothing')).toBe('three');
  });
});
