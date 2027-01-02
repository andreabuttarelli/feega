import { describe, expect, it } from 'vitest';
import type { Present } from '../../../packages/share-protocol/src/frame';
import { peerCounter } from './presence';

const visitor = (userId: string, name: string): Present => ({ userId, name, role: 'viewer' });

describe('peerCounter', () => {
  it('sums direct, phone and share connections and drops back to zero', () => {
    const counts: number[] = [];
    const counter = peerCounter((count) => counts.push(count));

    counter.direct(1);
    counter.phone([visitor('u1', 'Phone')]);
    counter.share([visitor('u2', 'Alice'), visitor('u3', 'Bob')]);
    counter.phone([]);
    counter.share([]);
    counter.direct(0);

    expect(counts).toEqual([1, 2, 4, 3, 1, 0]);
  });

  it('skips duplicate consecutive totals', () => {
    const counts: number[] = [];
    const counter = peerCounter((count) => counts.push(count));

    counter.direct(0);
    counter.phone([]);
    counter.phone([visitor('u1', 'Phone')]);
    counter.phone([visitor('u1', 'Phone')]);
    counter.direct(1);
    counter.direct(0);

    expect(counts).toEqual([0, 1, 2, 1]);
  });

  it('clamps negative direct counts to zero', () => {
    const counts: number[] = [];
    const counter = peerCounter((count) => counts.push(count));

    counter.direct(-2);

    expect(counts).toEqual([0]);
  });
});
