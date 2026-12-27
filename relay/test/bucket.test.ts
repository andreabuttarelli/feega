import { describe, expect, it } from 'vitest';
import { reserveToken, takeToken, type Bucket } from '../src/bucket';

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

describe('reserveToken', () => {
  const DEBT = 2;

  it('makes an empty bucket wait for the refill instead of refusing', () => {
    const reserved = reserveToken(drained(0), 0, BURST, PER_SECOND, DEBT);

    expect(reserved.waitMs).toBe(500);
  });

  it('queues waits up to the debt and refuses beyond it', () => {
    let bucket = drained(0);
    const waits: (number | null)[] = [];
    for (let i = 0; i < DEBT + 1; i++) {
      const reserved = reserveToken(bucket, 0, BURST, PER_SECOND, DEBT);
      bucket = reserved.bucket;
      waits.push(reserved.waitMs);
    }

    expect(waits).toEqual([500, 1000, null]);
  });
});
