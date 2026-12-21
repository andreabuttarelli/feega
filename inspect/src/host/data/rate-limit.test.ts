import { describe, expect, it } from 'vitest';
import { rateLimit } from './rate-limit';

describe('the write rate limit', () => {
  it('allows 30 writes a minute for a view and refuses the next', () => {
    const at = 0;
    const limit = rateLimit(() => at);
    const results = Array.from({ length: 31 }, () => limit.take('rev'));

    expect(results.filter(Boolean)).toHaveLength(30);
    expect(results.at(-1)).toBe(false);
  });

  it('counts each view on its own and frees a slot a minute later', () => {
    let at = 0;
    const limit = rateLimit(() => at, 2);
    limit.take('a');
    limit.take('a');

    expect(limit.take('a')).toBe(false);
    expect(limit.take('b')).toBe(true);
    at = 60_000;
    expect(limit.take('a')).toBe(true);
  });
});
