import { describe, expect, it } from 'vitest';
import { takeToken, type Bucket } from '../src/bucket';

const BURST = 3;
const PER_SECOND = 2;

function drained(now: number): Bucket {
  let bucket: Bucket | undefined;
  for (let i = 0; i < BURST; i++) {
    bucket = takeToken(bucket, now, BURST, PER_SECOND).bucket;
  }

  return bucket!;
}

describe('takeToken', () => {
  it('allows a burst and then refuses', () => {
    const empty = drained(0);

    expect(takeToken(empty, 0, BURST, PER_SECOND).allowed).toBe(false);
  });

  it('refills at the rate, never past the burst', () => {
    const empty = drained(0);

    expect(takeToken(empty, 500, BURST, PER_SECOND).allowed).toBe(true);
    expect(takeToken(takeToken(empty, 500, BURST, PER_SECOND).bucket, 500, BURST, PER_SECOND).allowed).toBe(false);
    expect(takeToken(empty, 60_000, BURST, PER_SECOND).bucket.tokens).toBe(BURST - 1);
  });
});
