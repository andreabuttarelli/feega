import { describe, expect, it } from 'vitest';
import { SNAPSHOT_KEY_TTL_S, keyedPath, snapshotKeyFor, snapshotKeyValid } from './snapshot-key';

const SECRET = 'relay-secret';
const NOW = new Date('2026-11-21T10:00:00Z');
const LATER = new Date(NOW.getTime() + (SNAPSHOT_KEY_TTL_S + 1) * 1000);

describe('the snapshot key', () => {
  it('opens the snapshot of its own session until it expires', () => {
    const key = snapshotKeyFor('abcdefghij', SECRET, NOW);

    expect(snapshotKeyValid('abcdefghij', key, SECRET, NOW)).toBe(true);
    expect(snapshotKeyValid('abcdefghij', key, SECRET, LATER)).toBe(false);
  });

  it('does not open another session, survive another secret, or a tampered expiry', () => {
    const key = snapshotKeyFor('abcdefghij', SECRET, NOW);

    expect(snapshotKeyValid('jihgfedcba', key, SECRET, NOW)).toBe(false);
    expect(snapshotKeyValid('abcdefghij', key, 'other', NOW)).toBe(false);
    expect(snapshotKeyValid('abcdefghij', `9999999999-${key.split('-')[1]}`, SECRET, NOW)).toBe(false);
    expect(snapshotKeyValid('abcdefghij', 'garbage', SECRET, NOW)).toBe(false);
  });

  it('is read from the front of the requested path', () => {
    expect(keyedPath('k/123-abc/styles/0.css')).toEqual({ key: '123-abc', file: 'styles/0.css' });
    expect(keyedPath('v/x/index.html')).toEqual({ key: null, file: 'v/x/index.html' });
    expect(keyedPath('index.html')).toEqual({ key: null, file: 'index.html' });
  });
});
